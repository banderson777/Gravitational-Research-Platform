"""Connect a resonant tour to a temporary capture without a burn at the polar pass."""
import json
from resonance import np,nb,norm,setup,read,frame,R,P,options
from ballistic_link import energy
from inner_targets import coast

def step(batch,t,y,dt,res=1.5):
    x=np.ascontiguousarray(np.column_stack([t-batch.m.t0,np.broadcast_to(dt,len(y)),y]))
    out=np.empty((len(x),58))
    if batch.shoot(batch.table,len(batch.table),batch.m.h,*batch.coeffs,res,len(x),x,out):
        raise ValueError('Propagation failed')
    return out

def polar_state(batch,t,y,end):
    for now in np.arange(t,end,3600.):
        y=step(batch,np.array([now]),y[None,:],min(3600.,end-now),.6)[0,:6]
    return y

def tail(folder,name):
    if name!='reference':
        with np.load(folder/('res-'+name+'.npz')) as data:return dict(data)
    d=read('F21b')
    i=d['events'].index('Enceladus')
    j=np.flatnonzero(np.isin(d['events'][i:],['Enceladus','Insertion']))
    return dict(t=d['t'][i:],y=d['y'][i:],dv=d['dv'][i:],j=j,counts=[7,8,9,10,12,15,18])

def inbound(batch,t):
    seeds=json.loads((nb.ROOT/'research/ballistic.json').read_text())['seeds']
    moon,axes=frame(t)
    states=np.array([(np.array(s['state']).reshape(2,3)@axes).ravel() for s in seeds])
    trial=coast(t,states,batch.m.zs)
    targets=states[trial]+moon
    if not len(targets):return
    y=targets.copy()
    for hour in range(1,37):
        et=t-hour*3600
        out=step(batch,np.full(len(y),et+3600),y,-3600,.9)
        good=out[:,49]>R+10
        trial,targets,y=trial[good],targets[good],out[good,:6]
        if not len(y):break
        moon=nb.state(602,et,699)
        hill=norm(moon[:3])*(nb.GM[602]/(3*nb.GM[699]))**(1/3)
        for k,(r,v) in enumerate((y-moon).reshape(-1,2,3)):
            if hour>=2 and norm(r)>max(950.,hill) and r@v<0 and energy(y[k]-moon)>0:
                yield et,y[k],targets[k],seeds[trial[k]]['id']

def connect(batch,d,entry):
    # Shoot from a saved node to the incoming state. Pay the entire trim
    # and terminal match. All subsequent motion to the pole is unpowered.
    et,state,target,code=entry
    k=np.searchsorted(d['t'],et-14*3600)-1
    if k<=d['j'][-2]:return
    start=d['t'][k]
    if et-start>54*3600:return
    trial=d['y'][k].copy()
    for it in range(12):
        out=step(batch,np.array([start]),trial[None,:],et-start,.4)[0]
        err=state[:3]-out[:3]
        if norm(err)<.00005:break
        fix=np.linalg.solve(out[6:42].reshape(6,6).T[:3,3:],err)
        if norm(fix)>1:return
        trial[3:]+=fix
    else:return
    fine=step(batch,np.array([start]),trial[None,:],et-start,.16)[0]
    if norm(fine[:3]-state[:3])>.0008 or fine[49]<950:return
    dv1=trial[3:]-d['y'][k,3:]+d['dv'][k]
    dv2=state[3:]-fine[3:6]
    return 1000*(sum(norm(d['dv'][:k],axis=1))+norm(dv1)+norm(dv2)),k,trial,dv1,dv2

def fit(batch,folder,name):
    d=tail(folder,name)
    t=d['t'][-1]
    solutions=[]
    for shift in [-28,-23,-18,-14,-10,-6,-2,0,4,8,12,16,18,21,24,28,32]:
        end=t+shift*3600.
        for entry in inbound(batch,end):
            try:q=connect(batch,d,entry)
            except (ValueError,np.linalg.LinAlgError):continue
            if q:solutions.append((q,entry,end))
    print(name,len(solutions),'links')
    for (cost,k,y,dv1,dv2),(et,state,target,code),end in sorted(solutions,key=lambda r:r[0][0]):
        arc=batch.m.arc(et,state,end,cap=180,tol=8e-13)
        # Use the propagated arrival rather than resetting to the design state.
        if energy(arc.y[:,-1]-nb.state(602,end,699))>=0:continue
        if norm(arc.y[:3,-1]-target[:3])>1:continue
        from saturn_capture import screen
        from types import SimpleNamespace
        post=screen(SimpleNamespace(batch=batch),end,arc.y[:,-1])
        if post['hours']<48 or post['south']<2:continue
        print('RESULT',name,cost,code,(end-et)/3600,norm(dv2)*1000)
        final=dict(t=np.r_[d['t'][:k+1],et,end],y=np.vstack([d['y'][:k],y,state,polar_state(batch,et,state,end)]),
                   dv=np.vstack([d['dv'][:k],dv1,dv2,np.zeros(3)]),counts=d['counts'],
                   j=np.r_[d['j'][:-1],k+2],links=len(solutions),seed=code)
        np.savez(folder/('weak-'+name+'.npz'),**final)
        return

if __name__=='__main__':
    args=options()
    batch=setup(args)
    for name in args.names:fit(batch,args.folder,name)
