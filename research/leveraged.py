"""Seven exterior resonant returns. Kilometers, TDB seconds, Saturn-centered ECLIPJ2000."""
import numpy as np
from numpy.linalg import norm
from rhea_fit import baseline,options,nb,Linked,D
from saturn_tour import Batch,unit
from saturn_capture import screen,R
from saturn_options import sparse_fit
from types import SimpleNamespace

P=1.370218*D
# Period counts per leg. The spacecraft completes one fewer revolution.
LADDERS={
 'compact':[6,6,6,7,7,8,9],
 'gentle':[6,6,7,7,8,9,10],
 'steady':[6,7,8,9,10,11,12],
 'deep':[7,8,9,11,13,16,20],
 'late':[7,7,8,8,9,10,12],
 'wide':[7,8,9,10,12,15,18],
 'slow':[7,7,7,8,8,9,10],
 'short':[6,6,6,6,7,7,8]
}

def setup(args):
    base=baseline('inner-best.csv')
    t=base['t'][-1]
    hashes=nb.load(args.kernels)
    m=nb.Gravity(args.kernels,hashes,t-20*D,t+150*D,1800)
    return base,SimpleNamespace(batch=Batch(args.library,m))

def frame(t):
    moon=nb.state(602,t,699)
    x=unit(moon[:3])
    z=unit(np.cross(x,moon[3:]))
    return moon,np.array([x,np.cross(z,x),z])

def polar(t,sign,tilt,apo=45):
    moon,(x,y,z)=frame(t)
    tangent=np.cos(tilt)*y+sign*np.sin(tilt)*x
    radial=-z
    s=np.sqrt(nb.GM[602]*(2/(R+25)-2/(2*R+25+apo)))
    return moon+np.r_[radial*(R+25),s*tangent]

def grid(ref,base,ladder,sign,tilt,apo):
    # Retarget from the penultimate trim, keeping its incoming state.
    start=base['t'][-3]
    t=base['t'][-1]
    times,states,marks=[],[],[0]
    for i in [-3,-2]:
        l,r=base['t'][i:i+2] if i==-3 else (base['t'][-2],t)
        ds=np.linspace(l,r,7,endpoint=False)
        sol=ref.batch.m.arc(l,base['y'][i],r,tol=8e-13)
        times.extend(ds)
        states.extend(sol.sol(ds-l).T)
    edges=t+P*np.r_[0,np.cumsum(ladder)]
    encounters=[]
    for i,et in enumerate(edges[:-1]):
        moon,(x,y,z)=frame(et)
        # Aim on the side that can turn the incident velocity toward the moon plane.
        angle=.4*(1-i/7)
        radial=unit(-sign*(x-sign*.18*y)+.48*(z-angle*y))
        encounters.append(moon[:3]+(R+165)*radial)
    target=polar(edges[-1],sign,tilt,apo)
    encounters.append(target[:3])
    mu=nb.GM[699]
    for i,k in enumerate(ladder):
        l,r=edges[i:i+2]
        moon,(x,y,z)=frame(l)
        axis=(mu*((r-l)/(k-1)/(2*np.pi))**2)**(1/3)
        vt=np.sqrt(mu*(2/norm(moon[:3])-1/axis))
        v=unit(vt*y+sign*.09*x+.24*(1-i/7)*z)*vt
        seed=np.r_[moon[:3],v]
        dt=r-l
        close=np.array([800.,3000.,10000.,30000.])
        ds=np.sort(np.r_[np.linspace(0,dt,8*(k-1)+1),close,dt-close])
        arc=np.array([nb.sp.prop2b(mu,seed,s) for s in ds])
        a,b=encounters[i]-arc[0,:3],encounters[i+1]-arc[-1,:3]
        arc[:,:3]+=a+(ds/dt)[:,None]*(b-a)
        arc[:,3:]+=(b-a)/dt
        marks.append(len(times))
        times.extend(l+ds[:-1])
        states.extend(arc[:-1])
    marks.append(len(times))
    times.append(edges[-1])
    states.append(target)
    return np.array(times),np.array(states),np.array(marks),np.full(len(marks),602)

def solve(ref,base,folder,name):
    tag,side,deg,apo=name.split('-')
    ladder=LADDERS[tag]
    sign=1 if side=='out' else -1
    mesh=grid(ref,base,ladder,sign,np.radians(int(deg)),int(apo))
    seed=mesh[1][[0,-1]]
    incoming=base['y'][-3,3:]-base['dv'][-3]
    a=Linked(ref.batch,dict(arrivalVelocity=incoming),mesh,dict(y=seed))
    a.hours,a.fixed,a.lock_end=2.,False,True
    a.safety[1:-1]=45.
    path=folder/('leverage-'+name+'-fit.npz')
    for it in range(195):
        moving=it<188
        out=a.batch(a.t,a.y,.29 if moving else .10)
        dv,miss=a.stats(out)
        if it%40==0:print(name,it,round(1000*sum(norm(dv,axis=1)),1),max(miss),min(out[:,49])-R,flush=True)
        if not moving and max(miss)<1e-4:
            np.savez(path,Z=a.Z,y=a.y,t=a.t,H=a.H,j=a.j,out=out,dv=dv)
            break
        eps=max(1.e-6,.001*.91**max(0,it-60),.08*.78**it)
        a.freeze=it>=137
        a.solve(out,max(2.e-8,4.e-6*.943**it),eps,moving)
    else:raise ValueError('Position fit')
    d=sparse_fit(a,path,5)
    clearance=d['out'][:,48:].min(axis=0)-np.array(list(nb.RADII.values()))
    idx=d['j'][-2]
    fly=min(d['out'][:idx,49])-R
    test=screen(ref,d['t'][-1],d['y'][-1])
    print('RESULT',name,round(sum(norm(d['dv'],axis=1))*1000,2),norm(d['dv'][-1])*1000,clearance[:4],fly,test,flush=True)
    np.savez(folder/('leverage-'+name+'.npz'),**d,minimum=clearance,ladder=ladder,**test)

if __name__=='__main__':
    args=options()
    base,ref=setup(args)
    for name in args.names:
        try:solve(ref,base,args.folder,name)
        except (ValueError,RuntimeError,np.linalg.LinAlgError) as exc:print('Rejected',name,exc)
