"""Replace blocks of Rhea returns without changing the rest of the mission."""
import csv
import json
import subprocess
import numpy as np
from numpy.linalg import norm
from joint_fit import Linked
from joint_cruise import options
from saturn_tour import nb,init,orbit,D
from saturn_options import fit,sparse_fit

def baseline(trace='joint-12s.csv'):
    with (nb.ROOT/'research'/trace).open() as f:
        rows=list(csv.reader(f))[1:]
    x=np.array([[float(v) for v in r[3:13]] for r in rows])
    return dict(t=x[:,0],y=x[:,1:7],dv=x[:,7:10]/1000,events=[r[2] for r in rows])

def solve(ref,folder,base,part,choice,name,prefix='rhea'):
    marks=np.flatnonzero(np.array(base['events'])==part.get('moon','Rhea'))
    i,h=marks[[part['start'],part['end']]]
    steps=choice['steps']
    start,end=base['t'][[i,h]]
    total=sum(s['days'] for s in steps)
    t=0.
    for s in steps:
        s['days']*=(end-start)/(D*total)
        s['t']=t
        t+=s['days']
    incoming=base['y'][i,3:]-base['dv'][i]
    target=base['y'][h]
    grid=orbit(dict(steps=steps,excess=steps[-1]['u'],alt=120),start,(base['y'][i],target))
    grid[0][-1]=end
    d=dict(y=base['y'][[i,h]])
    a=Linked(ref.batch,dict(arrivalVelocity=incoming),grid,d)
    a.hours,a.fixed,a.lock_end=2.,False,True
    a.safety[1:-1]=28.
    path=folder/(prefix+'-'+name+'-fit.npz')
    fit(a,path)
    out=sparse_fit(a,path,4)
    minimum=out['out'][:,48:].min(axis=0)-np.array(list(nb.RADII.values()))
    safe=(min(minimum)>0 and min(minimum[2:5])>=100 and minimum[5]>=1500 and minimum[9]>=90000)
    cost=1000*norm(out['dv'],axis=1).sum()
    original=1000*norm(base['dv'][i:h+1],axis=1).sum()
    print('RESULT',name,round(cost,2),round(original-cost,2),minimum[nb.MOONS[part.get('moon','Rhea')]-601],safe,flush=True)
    np.savez(folder/(prefix+'-'+name+'.npz'),**out,seq=[s['ratio'] for s in steps],i=i,h=h,safe=safe,minimum=minimum)

if __name__=='__main__':
    args=options()
    ref=init(args)
    base=baseline()
    seeds=json.loads(subprocess.check_output(['node',str(nb.ROOT/'research/rhea-seeds.cjs')]))
    for name in args.names:
        section=seeds[name[:-1]]
        try:solve(ref,args.folder,base,section,section['paths'][int(name[-1])],name)
        except (RuntimeError,ValueError,np.linalg.LinAlgError) as exc:print('Rejected',name,exc)
