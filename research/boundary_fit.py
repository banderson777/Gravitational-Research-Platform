"""Reopen the last three Rhea encounters, every remaining flyby and capture."""
import csv
from types import SimpleNamespace
from coupled_returns import nb,np,norm,unit,mesh,merge,ss,options,setup,Batch,excess
from return_fit import FreeArrival,target
from leveraged import screen,D,R

def history(seed):
    with (nb.ROOT/'research/coupled-arcs.csv').open() as file:
        rows=[r for r in csv.reader(file) if r[0]==seed]
    x=np.array([[float(v) for v in r[3:13]] for r in rows])
    d=dict(t=x[:,0],y=x[:,1:7],dv=x[:,7:10]/1000,events=[r[2] for r in rows])
    i=np.flatnonzero(np.array(d['events'])=='Rhea')[-3]
    return d,i

def fit(ref,folder,name):
    mode,_,case=name.rpartition('+')
    seed,goal=case.split('@')
    d,i=history(seed)
    span={k:v[i:].copy() for k,v in d.items()}
    assert span['t'][0]>=ref.batch.m.t0+6*1800
    restart=mode in ('iterate','relax','sparse')
    if mode.startswith('refine') or restart:
        prior=seed+'@original'
        if restart:prior=('refineWide' if mode=='relax' else 'open')+'+'+case
        with np.load(folder/('boundary-'+prior+'.npz')) as last:
            span={k:last[k] for k in span}
        span['events']=span['events'].tolist()
    grid,keep=mesh(ref.batch,span)
    t,y,j,b=grid
    if restart:
        with np.load(folder/('orbit-'+prior+'.npz')) as capture:
            if 'y' in capture:y[-1]=capture['y']
    elif goal!='original':y[-1]=target(t[-1],goal)
    a=FreeArrival(ref.batch,dict(arrivalVelocity=span['y'][0,3:]-span['dv'][0]),grid,dict(y=y[[0,-1]]))
    a.hours,a.fixed,a.lock_end=6.,False,False
    a.step_seconds=30.
    a.safety[1:-1]=9.
    a.coast=np.ones(len(t),bool)
    a.coast[keep]=False
    a.coast[:j[3]:8]=False
    a.coast[j[-8]::4]=False
    a.north=unit(np.cross(a.axis,a.y[j,3:]-a.base[:,3:]))
    a.dz=ss.csr_matrix((a.north.ravel(),((j[:,None]*3+np.arange(3)).ravel(),np.repeat(np.arange(len(j)),3))),shape=(3*len(a.y),len(j)))
    prefix=905+1000*sum(norm(d['dv'][:i],axis=1))
    freeze=132
    if mode:
        a.coast[::6]=False
        a.step_seconds=22.
        freeze=95
    if mode in ['tight','refine']:
        a.max_offset=6.
        freeze=160
    if mode=='refineWide':
        a.step_seconds=32.
        freeze=115
    if restart:
        a.step_seconds=15.
        a.max_offset=3.
        freeze=200
        if mode=='sparse':
            a.coast[:]=True
            a.coast[keep[norm(span['dv'],axis=1)>.0001]]=False
            a.coast[j]=False
            for l,h in zip(j,j[1:]):
                a.coast[l:h:max(1,(h-l)//4)]=False
    for it in range(freeze+50):
        out=a.batch(a.t,a.y,.24)
        dv,gap=a.stats(out)
        if it%45==0:print(name,it,round(prefix+1000*sum(norm(dv,axis=1)),3),max(gap),flush=True)
        if it<freeze:
            for q,k in enumerate(j[1:-1],1):
                h=min(out[k-1:k+1,48+a.b[q]-601])-a.radii[q]
                need=a.H[q]-a.low[q]+108.-h
                a.safety[q]=max(9.,.65*a.safety[q]+.35*need)
        a.freeze=it>=freeze
        a.penalty=min(10.,.85*1.07**max(0,it-freeze))
        if restart:
            a.solve(out,max(1.e-8,2.e-7*.98**it),max(1.e-6,.00002*.979**it),True)
        else:
            a.solve(out,max(2e-8,6.e-7*.97**it),max(1e-6,.00006*.969**it,.003*.65**it if goal!='original' else 0),True)
    tail=merge(a)
    events=np.full(len(tail['t']),'Trim',dtype='U12')
    events[tail['j']]=[e for e in span['events'] if e!='Trim']
    tail['events']=events
    minimum=tail['out'][:,48:].min(axis=0)-np.array(list(nb.RADII.values()))
    post=screen(ref,tail['t'][-1],tail['y'][-1])
    print('RESULT',name,prefix+1000*sum(norm(tail['dv'],axis=1)),excess(tail,-1),1000*norm(tail['dv'][-1]),minimum[:5],post)
    np.savez(folder/('boundary-'+name+'.npz'),**tail,**post)

if __name__=='__main__':
    args=options()
    ref=SimpleNamespace(batch=Batch(args.library,setup(args)))
    for name in args.names:
        try:fit(ref,args.folder,name)
        except (ValueError,RuntimeError,np.linalg.LinAlgError) as exc:print('Rejected',name,exc)
