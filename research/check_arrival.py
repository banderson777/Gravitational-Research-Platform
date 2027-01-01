"""Recheck Saturn capture and adjust the raise epoch against the fitted tour."""
from saturn_arrival import approach, nb, init, norm, unit
import argparse
import json
import numpy as np
from pathlib import Path
import subprocess

def validate(ref,ts,d,r):
    # Finer step, identical controls. Replay to apoapsis, then compare the
    # inbound and outbound arcs at the same matching epoch used in the fit.
    def arc(start,y,end):
        return ref.batch(np.array([start,end]),np.array([y,y]),.07)[0]
    incoming=np.array(ref.ref['cruise']['saturnState'])
    incoming[3:]-=unit(incoming[3:])*r['capture']/1000
    t=d['t'][0]
    a=r['apo']
    mid=a+.55*(t-a)
    x=arc(ts,incoming,a)
    y=np.array(r['apoState'])
    u=x[:6]-y
    y[3:]+=r['raiseVector']
    left=arc(a,y,mid)
    z=np.r_[d['y'][0,:3],r['arrivalVelocity']]
    right=arc(t,z,mid)
    v=right[:6]-left[:6]
    r['positionKm']=max(norm(u[:3]),norm(v[:3]))
    r['velocityMS']=max(norm(u[3:]),norm(v[3:]))*1000
    minimum=np.minimum.reduce([x[48:],left[48:],right[48:]])-np.array(list(nb.RADII.values()))
    r['clearance']=minimum.tolist()
    r['safe']=bool(minimum[5]>=1499.999 and minimum[-1]>2399 and min(minimum)>0
                   and r['positionKm']<10 and r['velocityMS']<.001)
    r['first']=1000*norm(d['y'][0,3:]-z[3:])
    r['total']=r['capture']+r['raiseBurn']+r['first']
    r['firstUTC']=nb.utc(t)
    r['apoUTC']=nb.utc(a)
    return r

def main():
    p=argparse.ArgumentParser()
    for k in ['folder','library','kernels']:p.add_argument('--'+k,type=Path,required=True)
    p.add_argument('indices',nargs='+')
    args=p.parse_args()
    args.input,args.grid=None,1800
    ref=init(args)
    ts=nb.sp.str2et(ref.ref['epochs'][2][:-1])
    plans=json.loads(subprocess.check_output(['node',str(nb.ROOT/'research/arrival-seeds.cjs'),*args.indices]))
    for plan in plans:
        name='arrival'+str(plan['n'])+('b' if plan['steps'][0]['height']==1550 else '')
        d=dict(np.load(args.folder/(name+'-sparse.npz')))
        rows=[]
        for lead in [1,-2,0,3,6]:
            try:
                r=validate(ref,ts,d,approach(ref,ts,plan,lead,.12))
                rows.append(r)
                print(name,lead,r['safe'],r['total'],r['positionKm'],r['velocityMS'])
            except ValueError as exc:print(name,lead,exc)
        (args.folder/(name+'-check.json')).write_text(json.dumps(dict(plan=plan,rows=rows),allow_nan=False))

if __name__=='__main__':
    main()
