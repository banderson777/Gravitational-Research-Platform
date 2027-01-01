"""Observation geometry and nonlinear partial-thrust response for P15."""
from p15_dynamics import (np, norm, trajectory, segments, station, setup, orbit_model,
                          step, mass_profile, VE, nb, options)

def geometry(args):
    t,y,dv,names=trajectory()
    batch=setup(args)
    waits=np.where(norm(dv,axis=1)>.3,1800.,0.)
    waits[0]=4800.
    ts,ys,_,_=segments(batch,t,y,names,waits)
    orb=orbit_model(args)
    tm,ym,*_=station(orb,args.folder)
    epochs=np.r_[ts[:-1],tm[:-1]]
    positions=np.vstack([ys[:-1,:3],ym[:-1,:3]])
    radii=np.array(list(nb.RADII.values()))
    bodies=np.array([[nb.state(i,et,699)[:3] if i!=699 else np.zeros(3)
                      for i in nb.RADII] for et in epochs])
    sun=np.array([nb.state(10,et,699)[:3] for et in epochs])
    vec=bodies-positions[:,None]
    distance=norm(vec,axis=2)
    unit=vec/distance[:,:,None]
    with np.load(args.folder/'p15-coast.npz') as q:
        assert np.max(abs(q['nodes']-distance[:len(ts)]))<.01
    # Restrict to the six large inner satellites. Reject occulted centers,
    # eclipse, extreme phase and pointings within 20 degrees of the Sun.
    visible=np.zeros((len(epochs),6),bool)
    for i in range(6):
        ray=unit[:,i]
        light=sun-bodies[:,i]
        light/=norm(light,axis=1)[:,None]
        along=np.einsum('ijk,ik->ij',vec,ray)
        blocked=((along>0)&(along<distance[:,i,None])&
                 (distance**2-along**2<radii**2))
        blocked[:,i]=False
        off=bodies-bodies[:,i,None]
        proj=np.einsum('ijk,ik->ij',off,light)
        eclipse=(proj>0)&((off**2).sum(axis=2)-proj**2<radii**2)
        visible[:,i]=(~blocked.any(axis=1)&~eclipse.any(axis=1)&
                      ((ray*light).sum(axis=1)<np.cos(np.deg2rad(20))))
    np.savez(args.folder/'flight-geometry.npz',t=epochs,unit=unit[:,:6],
             distance=distance[:,:6],visible=visible,alt=distance[:,1]-252.1)
    for force in (1290,445):response(args,orb,t[-1],y[-1],dv,force)

def response(args,b,et,y,dv,force):
    # An active engine loses part of its thrust after a fraction of
    # the burn. Remaining thrust continues through standby activation.
    from itertools import product
    grid=np.array(list(product((.2,.5,.8),(.25,.5,.75),(0,5,30,90,999))))
    onset,loss,delay=grid.T
    mass0=mass_profile(dv)[-1]
    with np.load(args.folder/f'p15-burn-{force}.npz') as saved:
        cmd=saved['cmd'][-1]
    duration=mass0*VE*(-np.expm1(-norm(cmd)/VE))/force
    start=np.full(len(grid),et-duration/2)
    pre=y.copy()
    pre[3:]-=dv[-1]/1000
    initial=step(b,np.full(len(grid),et),np.tile(pre,(len(grid),1)),start-et,.16)[:,:6]
    # Extend the restored burn until total propellant throughput is nominal.
    # With no spare, finish at reduced thrust. Both profiles use constant Isp.
    factor=1-loss/(2 if force==1290 else 1)
    remaining=duration*(1-onset)
    reduced=np.minimum(np.where(delay==999,np.inf,delay),remaining/factor)
    extension=reduced*(1-factor)
    def run(parts):
        now=start.copy()
        mass=np.full(len(grid),mass0)
        z=initial.copy()
        phases=[(duration*onset,1.),(reduced,factor),(remaining-reduced*factor,1.)]
        for span,level in phases:
            dt=np.maximum(span,0.)/parts
            dm=dt*level*force/VE
            ix=dt>0
            for j in range(parts):
                z[ix]=step(b,now[ix],z[ix],dt[ix]/2,.16)[:,:6]
                inc=-VE*np.log1p(-dm/mass)
                z[:,3:]+=inc[:,None]*cmd/(1000*norm(cmd))
                mass-=dm
                z[ix]=step(b,now[ix]+dt[ix]/2,z[ix],dt[ix]/2,.16)[:,:6]
                now+=dt
        assert np.max(abs(mass-mass0*np.exp(-norm(cmd)/VE)))<1e-7
        final=step(b,now,z,et-now,.16)[:,:6]
        return (final-final[::5].repeat(5,axis=0))*1000
    diff=run(128)
    error=norm((diff-run(64))[:,:3],axis=1)
    print('Burn seconds',duration,'max step difference m',max(error))
    np.savez(args.folder/f'flight-burn-{force}.npz',grid=grid,diff=diff,duration=duration,
             extension=extension,error=error)
if __name__=='__main__':geometry(options())
