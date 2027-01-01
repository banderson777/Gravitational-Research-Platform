"""Geometry and variational dynamics for four independent P15 reference orbits."""
from p15_dynamics import np, norm, setup, orbit_model, step, nb, options
from itertools import combinations

PAIRS=list(combinations(range(4),2))

def clear(a,b,centers,z):
    # Finite line segments. Suppress links through the dense ring annulus.
    delta=b-a
    d=np.sum(delta**2,axis=-1)
    ok=np.ones(d.shape,bool)
    for i,radius in enumerate(nb.RADII.values()):
        vec=centers[:,None,i]-a
        fraction=np.clip(np.sum(vec*delta,axis=-1)/d,0.,1.)
        ok&=norm(vec-fraction[:,:,None]*delta,axis=-1)>radius
    den=delta@z
    frac=-(a@z)/np.where(abs(den)>1.e-12,den,1.e-12)
    r=norm(a+frac[:,:,None]*delta,axis=-1)
    return ok&~((frac>0)&(frac<1)&(r>66000)&(r<140000))

def generate(args):
    batch=setup(args)
    orb=orbit_model(args)
    with np.load(args.folder/'p15-links.npz') as g:
        t=g['t']
        initial=g['initial'][:4]
    with np.load(args.folder/'p15-month.npz') as g:arrival=g['t'][0]
    # Preserve the earlier relay path at decision gates. Insert autonomous
    # observation epochs during long coasts. No observations of truth states.
    ref=np.empty((len(t),4,6))
    ref[0]=initial
    for k,dt in enumerate(np.diff(t)):
        b=orb if t[k]>=arrival else batch
        ref[k+1]=step(b,np.full(4,t[k]),ref[k],dt,.35)[:,:6]
    count=np.ceil(np.diff(t)/21600).astype(int)
    times=np.r_[np.concatenate([t[k]+np.arange(n)*dt/n for k,(n,dt) in enumerate(zip(count,np.diff(t)))]),t[-1]]
    gates=np.r_[0,np.cumsum(count)]
    y=np.zeros((len(times),4,6))
    y[gates]=ref
    phi=np.empty((len(times)-1,4,6,6))
    discrepancy=0.
    for j in range(count.max()):
        ids=gates[:-1][count>j]+j
        for b,keys in [(batch,ids[times[ids]<arrival]),(orb,ids[times[ids]>=arrival])]:
            if not len(keys):continue
            dt=times[keys+1]-times[keys]
            result=step(b,np.repeat(times[keys],4),y[keys].reshape(-1,6),np.repeat(dt,4),.35)
            phi[keys]=result[:,6:42].reshape(-1,4,6,6).swapaxes(2,3)
            new=result[:,:6].reshape(-1,4,6)
            join=np.isin(keys+1,gates)
            if np.any(join):
                discrepancy=max(discrepancy,norm((new[join]-y[keys[join]+1])[:,:,:3],axis=2).max())
            y[keys[~join]+1]=new[~join]
    centers=np.stack([nb.sp.spkpos(str(i),times,nb.FRAME,'NONE','699')[0]
                      if i!=699 else np.zeros((len(times),3)) for i in nb.RADII],axis=1)
    sun=nb.sp.spkpos('10',times,nb.FRAME,'NONE','699')[0]
    a,b=np.array(PAIRS).T
    active=clear(y[:,a,:3],y[:,b,:3],centers,batch.m.zs)
    delta=y[:,a]-y[:,b]
    length=norm(delta[:,:,:3],axis=2)
    u=delta[:,:,:3]/length[:,:,None]
    turn=(delta[:,:,3:]-u*(u*delta[:,:,3:]).sum(axis=2)[:,:,None])/length[:,:,None]
    # Sun exclusion, apparent diameter >= four pixels, center occultation,
    # shadow and ring crossing. Treat the target's own disk separately.
    view=np.zeros((len(times),4,6),bool)
    ray=centers[:,None,:6]-y[:,:,None,:3]
    dist=norm(ray,axis=3)
    ray/=dist[:,:,:,None]
    for i,radius in enumerate(list(nb.RADII.values())[:6]):
        target=centers[:,i]
        light=sun-target
        light/=norm(light,axis=1)[:,None]
        end=target[:,None]-ray[:,:,i]*(radius+1.)
        daylight=clear(target[:,None]+light[:,None]*(radius+1.),sun[:,None],centers,batch.m.zs)
        view[:,:,i]=(clear(y[:,:,:3],end,centers,batch.m.zs)&daylight&
                     (radius/dist[:,:,i]>=12e-6)&
                     ((ray[:,:,i]*light[:,None]).sum(axis=2)<np.cos(np.deg2rad(20))))
    print('Epochs',len(times),'join km',discrepancy,'links',active.mean(),
          'camera targets',view.sum(axis=2).mean(),flush=True)
    assert discrepancy<.1 and np.isfinite(phi).all()
    np.savez(args.folder/'relay-geometry.npz',t=times,gates=gates,phi=phi,active=active,
             u=u,turn=turn,view=view,ray=ray,dist=dist,join=discrepancy)
if __name__=='__main__':generate(options())
