"""Refine the seven flybys, allowing the encounter plane to turn."""
from leveraged import np,norm,options,setup,nb,Linked,grid,sparse_fit,screen,R,frame,unit,LADDERS
from scipy import sparse as ss

ORIGINAL=['compact-in-10-45','short-in-10-45','gentle-in-20-45','steady-in-20-45',
 'late-in-30-45','slow-in-20-45','deep-in-35-45','wide-in-30-45','steady-out-20-45','gentle-out-20-45']

def target(t,tag):
    moon,(x,y,z)=frame(t)
    tilt,lat,h,apo,roll=map(float,tag.split('_'))
    u=np.cos(np.radians(tilt))*y-np.sin(np.radians(tilt))*x
    a=np.cross(u,z)
    b,w=np.radians([lat,roll])
    radial=(-z*np.cos(b)+u*np.sin(b))*np.cos(w)+a*np.sin(w)
    tangent=u*np.cos(b)+z*np.sin(b)
    v=np.sqrt(nb.GM[602]*(2/(R+h)-2/(2*R+h+apo)))
    return moon+np.r_[(R+h)*radial,v*tangent]

class FreeArrival(Linked):
    """Hold the inertial moon-relative target fixed as the arrival date changes."""
    def definitions(self):
        moon=self.ephem(self.t)
        if not hasattr(self,'offset'):self.offset=self.target-moon[-1]
        self.target=moon[-1]+self.offset
        return super().definitions()

def refine(ref,base,folder,name):
    repeat=name.startswith('repeat-')
    fine=name.startswith('fine-') or repeat
    free=name.startswith(('free-','fine-'))
    joint=name.startswith('joint-') or repeat
    tag,goal=name.removeprefix('repeat-').removeprefix('fine-').removeprefix('free-').removeprefix('joint-').split('@')
    old=next(k for k in ORIGINAL if k.startswith(tag+'-'))
    ladder=LADDERS[old.split('-')[0]]
    source='return-'+tag+'@40_15_25_25_0' if free or joint else 'leverage-'+old
    if fine:source='return-free-'+name[5:]
    if repeat:source='return-joint-'+name[7:]
    seed=np.load(folder/(source+'-fit.npz'))
    t,y,j=seed['t'],seed['y'],seed['j']
    if not fine:y[-1]=target(t[-1],goal)
    cut=-3
    if repeat:cut=base['events'].index('Tethys',len(base['events'])-6)
    elif joint:
        from joint_fit import mesh
        cut=base['events'].index('Tethys',len(base['events'])-6)
        span={key:value[cut:-2] for key,value in base.items()}
        (ts,ys,_,_),_=mesh(ref.batch,span)
        t,y=np.r_[ts[:-1],t],np.vstack([ys[:-1],y])
        j=np.r_[0,j[1:]+len(ts)-1]
    model=FreeArrival if free else Linked
    bodies=np.full(len(j),602)
    if joint:bodies[0]=603
    a=model(ref.batch,dict(arrivalVelocity=base['y'][cut,3:]-base['dv'][cut]),
             (t,y,j,bodies),dict(y=y[[0,-1]]))
    a.hours,a.fixed,a.lock_end=2.,False,True
    a.step_seconds=48.
    a.safety[1:-1]=42.
    # Vary the displacement transverse to the radial offset and local velocity.
    a.north=unit(np.cross(a.axis,y[j,3:]-a.base[:,3:]))
    a.dz=ss.csr_matrix((a.north.ravel(),((j[:,None]*3+np.arange(3)).ravel(),np.repeat(np.arange(len(j)),3))),shape=(3*len(y),len(j)))
    if free:
        a.hours,a.return_bound,a.lock_end=9.,32400.,False
        a.safety[1:-1]=65.
        a.step_seconds=75.
    if joint:
        a.step_seconds=18.
        a.safety[1:-1]=60.
    if fine:
        a.max_offset=4.
        a.step_seconds=20.
        a.safety[1:-1]=48.
    path=folder/('return-'+name+'-fit.npz')
    freeze=380 if fine else 320 if free else 245 if joint else 165
    for it in range(freeze+53):
        moving=it<freeze+45
        out=a.batch(a.t,a.y,.25 if moving else .1)
        dv,miss=a.stats(out)
        if it%50==0:print(name,it,round(sum(norm(dv,axis=1))*1000,1),max(miss),min(out[:j[-2],49])-R,flush=True)
        if not moving and max(miss)<1e-4:
            np.savez(path,Z=a.Z,y=a.y,t=a.t,H=a.H,j=a.j,out=out,dv=dv)
            break
        eps=max(2.e-6,.00018*.968**it,.015*.74**it)
        a.freeze=it>=freeze
        if free:
            eps=max(2.e-6,.00025*.982**it,.002*.8**it)
            if it>200:a.step_seconds=25.
        if fine:eps=max(2.e-6,.00012*.986**it)
        if joint and not repeat:eps=max(3.e-6,.00021*.981**it,.004*.78**it)
        a.solve(out,max(2.e-8,6.e-7*.97**it),eps,moving)
    else:raise ValueError('Continuity')
    d=sparse_fit(a,path,6)
    minimum=d['out'][:,48:].min(axis=0)-np.array(list(nb.RADII.values()))
    test=screen(ref,d['t'][-1],d['y'][-1])
    print('RESULT',name,sum(norm(d['dv'],axis=1))*1000,norm(d['dv'][-1])*1000,min(d['out'][:d['j'][-2],49])-R,test)
    np.savez(folder/('return-'+name+'.npz'),**d,cut=cut,minimum=minimum,ladder=ladder,**test)

if __name__=='__main__':
    args=options()
    base,ref=setup(args)
    for name in args.names:
        try:refine(ref,base,args.folder,name)
        except (ValueError,RuntimeError,np.linalg.LinAlgError) as exc:print('Rejected',name,exc)
