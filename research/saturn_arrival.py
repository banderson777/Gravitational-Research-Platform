"""Saturn capture, high apoapsis transfer and resonant Titan tour."""
import argparse
import json
import subprocess
from pathlib import Path
import numpy as np
from numpy.linalg import norm
from scipy.optimize import brentq
import saturn_options as so
from saturn_tour import nb, Tour, init, unit, D

def approach(ref,ts,plan,lead,step=.18,target=None):
    # Keep the incoming 3D cruise state and optimize only paid impulses.
    batch = ref.batch
    y = np.array(ref.ref['cruise']['saturnState'])
    tangent = unit(y[3:])
    if target is None:
        end,_,aim,_ = nb.encounter(plan,ts,0)
    else:
        end,aim = target
    apo = ts+(.5*plan['period']+lead)*D
    def arc(t,x,stop):
        return batch(np.array([t,stop]),np.array([x,x]),step)[0]
    def outbound(b):
        return arc(ts,y-np.r_[np.zeros(3),b*tangent],apo)
    def radial(b):
        z = outbound(b)
        return unit(z[:3])@z[3:6]
    a = np.cbrt(nb.GM[699]*((apo-ts)/np.pi)**2)
    # Bracket center only. The reference capture is about 137 m/s below
    # a monopole estimate at this periapsis. Solve for zero radial speed.
    b0 = norm(y[3:])-np.sqrt(nb.GM[699]*(2/norm(y[:3])-1/a))-.137
    b = brentq(radial,b0-.006,b0+.006,xtol=1e-13)
    left = outbound(b)
    # Match the apoapsis to the moving Titan target at an interior point.
    mid = apo+.55*(end-apo)
    normal = unit(np.cross(*nb.state(606,end,699).reshape(2,3)))
    radial = unit(left[:3])
    distance = norm(left[:3])
    peri = 1112069.
    va = np.sqrt(nb.GM[699]*2*peri/(distance*(distance+peri)))
    start = np.r_[left[:3],va*unit(np.cross(normal,radial))]
    right = aim.copy()
    for it in range(50):
        pre = arc(apo,start,mid)
        post = arc(end,right,mid)
        gap = post[:6]-pre[:6]
        if norm(gap[:3])<.005 and norm(gap[3:])<1e-8:break
        phi = np.column_stack([z[6:42].reshape(6,6).T[:,3:] for z in (pre,-post)])
        delta = np.linalg.solve(phi,gap)
        delta *= min(1.,.12/max(norm(delta),1e-10))
        start[3:] += delta[:3]
        right[3:] += delta[3:]
    else:raise ValueError('Matching failed %.2f km'%norm(gap[:3]))
    return dict(capture=b*1000,raiseBurn=1000*norm(start[3:]-left[3:6]),
        arrivalVelocity=right[3:].tolist(),apo=apo,radius=norm(left[:3]),
        apoState=left[:6].tolist(),raiseVector=(start[3:]-left[3:6]).tolist(),
        lead=lead,miss=norm(gap[:3]),velocity=norm(gap[3:])*1000,outMin=left[48:].tolist(),
        inMin=np.minimum(post[48:],pre[48:]).tolist())

def main():
    p = argparse.ArgumentParser()
    for k in ['folder','kernels','library']:
        p.add_argument('--'+k,type=Path,required=True)
    p.add_argument('indices',nargs='*')
    p.add_argument('--fit',action='store_true')
    args=p.parse_args()
    args.input,args.grid = None,1800
    ref=init(args)
    ts=nb.sp.str2et(ref.ref['epochs'][2][:-1])
    plans=json.loads(subprocess.check_output(['node',str(nb.ROOT/'research/arrival-seeds.cjs'),*args.indices]))
    for plan in plans:
        n=plan['n']
        if args.fit:
            from saturn_capture import report
            key='arrival'+str(n)+('b' if plan['steps'][0]['height']==1550 else '')
            folder=args.folder
            shot=folder/(key+'-fit.npz')
            path=folder/(key+'-sparse.npz')
            entry=folder/(key+'-entry.json')
            if not entry.exists():
                r=approach(ref,ts,plan,1,.12)
                entry.write_text(json.dumps(r))
            r=json.loads(entry.read_text())
            a=Tour(plan,ts,ref.batch,dict(ref.ref,entry=r))
            a.hours,a.fixed=6,False
            if not shot.exists():so.fit(a,shot)
            if not path.exists():np.savez(path,**so.sparse_fit(a,shot,4))
            report(a,np.load(path),plan,key,folder,[8,14,20,26])
            continue
        for lead in [0,-1,1]:
            try:
                r=approach(ref,ts,plan,lead)
                t,i,aim,kick=nb.encounter(plan,ts,0)
                mismatch=1000*norm(r['arrivalVelocity']-aim[3:]-kick[3:])
                print(n,lead,'capture/raise/mismatch',*(round(x,2) for x in [r['capture'],r['raiseBurn'],mismatch]),r['miss'])
            except ValueError as e:print(n,lead,e)
if __name__=='__main__':
    main()
