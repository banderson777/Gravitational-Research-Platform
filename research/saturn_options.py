"""Saturn sequence and sparse-maneuver trade study. Units km and seconds."""
import argparse
import json
import subprocess
from pathlib import Path
import numpy as np
from numpy.linalg import norm
import saturn_tour as st
from saturn_tour import nb

def prepare(args):
    args.input,args.grid = None,1800
    ref = st.init(args)
    ts = nb.sp.str2et(ref.ref['epochs'][2][:-1])
    plan = json.loads(subprocess.check_output(['node',str(st.ROOT/'research/saturn-options.cjs'),args.case]))
    a = st.Tour(plan,ts,ref.batch,ref.ref)
    assert np.allclose(ref.y[0],a.y[0],rtol=0,atol=1e-6)
    a.hours,a.fixed = 6,False
    return a,plan

def fit(a,path):
    for it in range(150):
        moving = it<145
        out = a.batch(a.t,a.y,.26 if moving else .10)
        dv,miss = a.stats(out)
        if it%20==0 or not moving:
            print(it,norm(dv,axis=1).sum()*1000,miss.max(),flush=True)
        if not moving and miss.max()<1e-4:
            np.savez(path,Z=a.Z,y=a.y,t=a.t,H=a.H,j=a.j,out=out,dv=dv)
            return
        eps = max(1.e-6,.001*.90**max(0,it-45),.1*.75**it)
        damp = max(4.5e-7,4.e-6*.81**it,8.e-7*.95**max(0,it-32))*min(1.,np.sqrt(eps/.001))
        a.freeze = it>=52
        a.solve(out,damp,eps,moving)
    raise RuntimeError('No converged tour')

def sparse_fit(a,path,keep):
    d = np.load(path)
    a.y,a.t,a.Z,a.H = (d[k] for k in ('y','t','Z','H'))
    assert np.array_equal(a.j,d['j'])
    # Keep the encounter plus the strongest interior controls in each leg.
    a.coast = np.ones(len(a.y),dtype=bool)
    a.coast[a.j] = False
    v = norm(d['dv'],axis=1)
    for i,h in zip(a.j,a.j[1:]):
        k = np.argsort(-v[i+1:h])[:keep]+i+1
        a.coast[k] = False
    a.freeze = True
    for it in range(35):
        out = a.batch(a.t,a.y,.2)
        dv,miss = a.stats(out)
        if it%10==0:
            print(it,'sum/coast/gap',norm(dv,axis=1).sum()*1000,norm(dv[a.coast],axis=1).sum()*1000,miss.max())
        a.penalty = min(10.,.04*1.23**it)
        a.solve(out,2.e-8,1.e-6,True)
    return merge(a)

def merge(a):
    # Remove coast nodes physically. Split ill-conditioned arcs until the
    # endpoint position can be recovered by a single departure correction.
    for trial in range(10):
        ids = np.flatnonzero(~a.coast)
        t,y = a.t[ids],a.y[ids]
        for it in range(7):
            out = a.batch(t,y,.09)
            defect = y[1:,:3]-out[:,:3]
            err = norm(defect,axis=1)
            if err.max()<.0002:break
            if it==6:break
            phi = out[:,6:42].reshape(-1,6,6).transpose(0,2,1)
            fix = st.mv(np.linalg.inv(phi[:,:3,3:]),defect)
            ok = (err>1.e-6)&(norm(fix,axis=1)<.05)
            y[:-1,3:][ok] += fix[ok]
        dv = y[:,3:]-np.vstack([a.arrival,out[:,3:6]])
        fine = a.batch(t,y,.045)
        gap = norm(y[1:,:3]-fine[:,:3],axis=1)*1000
        vel = norm(out[:,3:6]-fine[:,3:6],axis=1)*1000
        bad = (gap>=.9)|(vel>=.0009)|(err>=.0004)
        print(trial,'burns/cost/gap/split',len(ids)-1,norm(dv,axis=1).sum()*1000,gap.max(),bad.sum())
        if not bad.any():
            return dict(t=t,y=y,j=np.searchsorted(ids,a.j),dv=dv,gap=gap,vel=vel,out=fine)
        if (np.diff(ids)[bad]<2).any():raise ValueError('Unresolved join')
        a.coast[((ids[:-1]+ids[1:])//2)[bad]] = False
    raise ValueError('Cannot merge')

def main():
    p = argparse.ArgumentParser()
    for name in ['kernels','library','folder']:
        p.add_argument('--'+name,type=Path,required=True)
    p.add_argument('case')
    p.add_argument('--keep',type=int,choices=[3,4],default=4)
    args = p.parse_args()
    a,plan = prepare(args)
    path = args.folder/('tour-'+args.case+'.npz')
    if args.case=='reference':path = args.folder/'tour-full.npz'
    if not path.exists():
        fit(a,path)
    name = args.case+str(args.keep)
    saved = args.folder/(name+'.npz')
    if not saved.exists():
        np.savez(saved,**sparse_fit(a,path,args.keep))

if __name__=='__main__':
    main()
