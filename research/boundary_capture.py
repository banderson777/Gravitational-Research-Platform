"""Optimize the capture impulse at a solved encounter and screen the resulting orbit."""
from boundary_fit import np,nb,norm,unit,R,screen,SimpleNamespace,options,Batch,setup
from inner_targets import coast

def search(ref,d,name,folder):
    week=name.startswith('week-')
    end=d['t'][-1]
    y=d['y'][-1]
    moon=nb.state(602,end,699)
    r,v=(y-moon).reshape(2,3)
    u=v-d['dv'][-1]
    axis=unit(r)
    tangent=unit(u-(u@axis)*axis)
    normal=np.cross(axis,tangent)
    # Vary apoapsis and pole direction at zero radial speed. Add near-periapsis
    # alternatives with finite radial velocity at the same insertion point.
    apo,az,flight=np.meshgrid(np.arange(100,1201,50),np.arange(-21,22,3),[-8,-4,0,4,8])
    if week:
        apo,az,flight=np.meshgrid([25,35,50,75,100,150,225,300,425,550,700,850,1000],
                                  np.arange(-28,29,2),np.arange(-8,9,2))
    speed=np.sqrt(nb.GM[602]*(2/norm(r)-2/(norm(r)+R+apo.ravel())))
    a,f=np.radians(az.reshape(-1,1)),np.radians(flight.reshape(-1,1))
    vel=speed[:,None]*(np.cos(f)*(np.cos(a)*tangent+np.sin(a)*normal)+np.sin(f)*axis)
    x=np.column_stack([np.tile(r,(len(vel),1)),vel])
    ids=coast(end,x,ref.batch.m.zs)
    if week and len(ids):
        ids=ids[coast(end,x[ids],ref.batch.m.zs,168)]
    cost=norm(vel-u,axis=1)
    best=ids[np.argsort(cost[ids])]
    picked=[]
    for k in best[:6]:
        cand=x[k]+moon
        test=screen(ref,end,cand)
        if test['hours']<48 or test['south']<2:continue
        picked.append(dict(y=cand,dv=vel[k]-u,samples=len(x),retained=len(ids),**test))
        break
    print('RESULT',name,len(ids),round(1000*norm(d['dv'][-1]),2),round(1000*norm(picked[0]['dv']),2) if picked else None,flush=True)
    np.savez(folder/('orbit-'+name+'.npz'),**(picked[0] if picked else dict(samples=len(x),retained=len(ids))))

if __name__=='__main__':
    args=options()
    ref=SimpleNamespace(batch=Batch(args.library,setup(args)))
    for name in args.names:
        with np.load(args.folder/('boundary-'+name.removeprefix('week-')+'.npz')) as data:
            search(ref,dict(data),name,args.folder)
