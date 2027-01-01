"""Precompute the P15 crosslink design geometry. All lengths here in km."""
from p15_dynamics import (np, norm, trajectory, segments, station, setup, orbit_model,
                          step, nb, options)

# Interleave shells to give small subsets out-of-plane baselines.
# Radius (km), inclination, ascending node and argument of latitude (degrees).
ORBIT=np.array([[1660000,35,0,20],[2450000,65,103,136],[1970000,55,222,273],
                [2810000,40,316,328],[2260000,77,40,190],[1780000,58,145,30],
                [2630000,42,249,73],[2100000,60,335,199]],float)

def initial(z):
    x=np.cross(z,[0.,0.,1.])
    x/=norm(x)
    y=np.cross(z,x)
    r,i,node,u=ORBIT.T
    i,node,u=np.deg2rad([i,node,u])[:,:,None]
    h=x*np.cos(node)+y*np.sin(node)
    j=np.cross(z,h)*np.cos(i)+z*np.sin(i)
    return np.hstack([(h*np.cos(u)+j*np.sin(u))*r[:,None],
                      (-h*np.sin(u)+j*np.cos(u))*np.sqrt(nb.GM[699]/r[:,None])])

def generate(args):
    t,y,v,names=trajectory()
    batch=setup(args)
    delay=np.where(norm(v,axis=1)>.3,1800.,0.)
    delay[0]=4800.
    ts,ys,_,_=segments(batch,t,y,names,delay)
    orb=orbit_model(args)
    tm,ym,vm,*_=station(orb,args.folder)
    with np.load(args.folder/'p15-coast.npz') as g:
        _,indices,starts=g['t'],g['idx'],g['starts']
    ys[starts,3:]-=v[indices[starts]]/1000
    ym[:,3:]-=vm/1000
    ym[0]=ys[-1]
    epochs=np.r_[ts[:-1],tm[:-1]]
    craft=np.vstack([ys[:-1],ym[:-1]])
    z=batch.m.zs
    relay=np.empty((len(epochs),len(ORBIT),6))
    relay[0]=initial(z)
    clearance=np.full((len(ORBIT),10),np.inf)
    for k,dt in enumerate(np.diff(epochs)):
        res=step(orb if epochs[k]>=tm[0] else batch,np.full(len(ORBIT),epochs[k]),relay[k],dt,.35)
        relay[k+1]=res[:,:6]
        clearance=np.minimum(clearance,res[:,48:]-np.array(list(nb.RADII.values())))
    assert clearance.min()>0 and min(clearance[:,-1])>100000
    delta=craft[:,None]-relay
    length=norm(delta[:,:,:3],axis=2)
    los=delta[:,:,:3]/length[:,:,None]
    rate=np.sum(los*delta[:,:,3:],axis=2)
    turn=(delta[:,:,3:]-rate[:,:,None]*los)/length[:,:,None]
    visible=np.ones(length.shape,bool)
    for body,radius in nb.RADII.items():
        center=np.array([nb.state(body,t,699)[:3] for t in epochs]) if body!=699 else np.zeros((len(epochs),3))
        to_body=center[:,None]-relay[:,:,:3]
        along=np.clip(np.sum(to_body*los,axis=2),0,length)
        visible&=norm(to_body-along[:,:,None]*los,axis=2)>radius
    # Conservative occultation by the dense ring annulus.
    a=relay[:,:,:3]@z
    b=craft[:,:3]@z
    f=a/(a-b[:,None])
    crossing=norm(relay[:,:,:3]+f[:,:,None]*delta[:,:,:3],axis=2)
    visible&=~((f>0)&(f<1)&(crossing>=66000)&(crossing<=140000))
    print('Visibility',np.bincount(visible.sum(axis=1)),'max distance km',length.max(),
          'sampled minimum clearance km',clearance.min())
    np.savez(args.folder/'p15-links.npz',t=epochs,los=los,turn=turn,length=length,
             visible=visible,initial=relay[0],clearance=clearance,orbit=ORBIT)
if __name__=='__main__':generate(options())
