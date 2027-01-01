"""Additional paid Enceladus returns. Start at the incoming sparse tour state."""
import argparse
import json
from pathlib import Path
import subprocess
import numpy as np
from numpy.linalg import norm
import saturn_options as so
import saturn_capture as sc
from saturn_tour import Tour, init, nb, PERIOD, D

def extend(ref,d,plan,k,folder):
    # k Enceladus periods, k-1 Saturn revolutions. Tangential departure
    # from the moon's orbital radius seeds a lower relative-speed encounter.
    t=d['t'][-1]
    P=PERIOD['Enceladus']
    u=np.cbrt(2*np.pi*nb.GM[699]/(P*D))*(np.sqrt(2-((k-1)/k)**(2/3))-1)
    step=dict(moon='Enceladus',to='Enceladus',alpha=0,exit=0,u=plan['excess'],
              height=25,turn=1,out=u,t=0,cycles=k-1,days=k*P,ratio=f'{k}:{k-1}')
    v=d['y'][-1,3:]-d['dv'][-1]
    leg=dict(steps=[step],alt=25,excess=u)
    a=Tour(leg,t,ref.batch,dict(entry=dict(arrivalVelocity=v)))
    delta=d['y'][-1,:3]-a.base[0,:3]
    a.H[0]=norm(delta)
    a.axis[0]=delta/a.H[0]
    a.definitions()
    a.hours,a.fixed=2,False
    key='arrival'+str(plan['n'])+('b' if plan['steps'][0]['height']==1550 else '')+'r'+str(k)
    fitted=folder/(key+'-fit.npz')
    so.fit(a,fitted)
    e=so.sparse_fit(a,fitted,6)
    if not np.allclose(e['y'][0,:3],d['y'][-1,:3],rtol=0,atol=1.e-7):
        raise ValueError('Disconnected return')
    s={name:np.concatenate([d[name][:-1],e[name]]) for name in ['y','dv','t']}
    for name in ['out','gap','vel']:s[name]=np.concatenate([d[name],e[name]])
    s['j']=np.r_[d['j'],len(s['t'])-1]
    print('Return',k,'cost',norm(e['dv'][:-1],axis=1).sum()*1000,'altitude',min(e['out'][:,49])-sc.R)
    np.savez(folder/(key+'-sparse.npz'),**s)
    sc.report(a,s,dict(steps=plan['steps']+[step]),key,folder,[8,16])

if __name__=='__main__':
    p=argparse.ArgumentParser()
    for arg in ['folder','kernels','library']:p.add_argument('--'+arg,required=True,type=Path)
    p.add_argument('n')
    p.add_argument('ratios',nargs='+',type=int)
    args=p.parse_args()
    args.input,args.grid=None,1800
    ref=init(args)
    plan=json.loads(subprocess.check_output(['node',str(nb.ROOT/'research/arrival-seeds.cjs'),args.n]))[0]
    d=dict(np.load(args.folder/('arrival'+args.n+('b' if plan['steps'][0]['height']==1550 else '')+'-sparse.npz')))
    for k in args.ratios:
        try:extend(ref,d,plan,k,args.folder)
        except (RuntimeError,ValueError) as exc:print('Rejected',k,exc)
