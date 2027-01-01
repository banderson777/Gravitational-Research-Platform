"""Check temporary capture against moving moons and price the approach."""
from ballistic import np,norm,json,nb,baseline,frame,H,R,options,init
from saturn_capture import screen

def energy(x):
    return 1e6*(.5*norm(x[...,3:],axis=-1)**2-nb.GM[602]/norm(x[...,:3],axis=-1))

def approach(ref,t,y):
    # Backtrack to an unbound, approaching state outside the Hill radius.
    def contact(s,z):
        return norm(z[:3]-nb.state(602,t+s,699)[:3])-R-10
    contact.terminal=True
    sol=ref.batch.m.arc(t,y,t-36*H,cap=180,events=contact,tol=8e-13)
    dt=-np.arange(1,1+int(-sol.t[-1]/60))*60.
    if len(dt)==0:return
    states=sol.sol(dt).T
    x=states-np.array([nb.state(602,t+d,699) for d in dt])
    r=norm(x[:,:3],axis=1)
    e=energy(x)
    hill=frame(t)[2]*(nb.GM[602]/(3*nb.GM[699]))**(1/3)
    ids=np.flatnonzero((r>hill)&(e>0)&((x[:,:3]*x[:,3:]).sum(axis=1)<0))
    if len(ids):
        # Keep the first eligible epoch, then sample every two hours.
        for i in ids[::120]:
            yield t+dt[i],states[i],e[i],r[i],min(r[:i+1])-R

def connect(ref,base,t,target):
    for k in [-3,-2,-4]:
        start=base['t'][k]
        if t-start<900:continue
        y=base['y'][k].copy()
        v=y[3:]-base['dv'][k]
        def arc(h):
            return ref.batch(np.array([start,t]),np.array([y,y]),h)[0]
        try:
            for _ in range(15):
                o=arc(.11)
                err=target[:3]-o[:3]
                if norm(err)<1e-5:break
                dy=np.linalg.solve(o[6:42].reshape(6,6).T[:3,3:],err)
                if norm(dy)>2:break
                y[3:]+=dy
            else:continue
            if norm(err)>=1e-5:continue
            fine=arc(.045)
        except (ValueError,np.linalg.LinAlgError):continue
        gap=1000*norm(fine[:3]-target[:3])
        vel=1000*norm(fine[3:6]-o[3:6])
        minimum=fine[48:]-np.array(list(nb.RADII.values()))
        if gap>=1 or vel>=.001 or min(minimum)<=0 or minimum[1]<10 or min(minimum[2:5])<100 or minimum[5]<1500 or minimum[9]<90000:continue
        dv1=1000*(y[3:]-v)
        dv2=1000*(target[3:]-fine[3:6])
        removed=1000*sum(norm(base['dv'][k:],axis=1))
        yield dict(k=k,trim=norm(dv1),match=norm(dv2),removed=removed,change=norm(dv1)+norm(dv2)-removed,
                   gap=gap,vel=vel,start=start,y=y.tolist(),dv1=dv1.tolist(),dv2=dv2.tolist())

def run(ref,base,data,delays):
    end=base['t'][-1]
    before=base['y'][-1]-np.r_[np.zeros(3),base['dv'][-1]]
    x=before-nb.state(602,end,699)
    direct=dict(**screen(ref,end,before),speed=1000*norm(x[3:]),escape=1000*np.sqrt(2*nb.GM[602]/norm(x[:3])),energy=energy(x))
    print('Without insertion',direct)
    trials=[]
    for delay in delays:
        t=end+delay*H
        moon,b,a=frame(t)
        for seed in data['seeds']:
            y=moon+(np.array(seed['state']).reshape(2,3)@b.T).ravel()
            test=screen(ref,t,y)
            result=dict(**test,delay=delay,id=seed['id'],energy=energy(y-moon),epoch=t,state=y.tolist())
            trials.append(result)
            if test['hours']<48 or test['south']<2:continue
            shots=[]
            for et,inbound,e,r,low in approach(ref,t,y):
                for link in connect(ref,base,et,inbound):
                    shots.append(dict(**link,entry=et,target=inbound.tolist(),incoming=e,radius=r,inboundLow=low))
            print(delay,seed['id'],test['south'],len(shots),min([s['change'] for s in shots],default=None))
            if shots:
                result.update(**min(shots,key=lambda s:s['change']),links=len(shots))
        print('delay',delay,'complete')
    return dict(**data,direct=direct,trials=trials)

if __name__=='__main__':
    args=options()
    ref=init(args)
    data=json.loads((args.folder/'polar.json').read_text())
    if args.names[0]=='refine':
        data['seeds']=[s for s in data['seeds'] if s['id'] in (35105,26585)]
        delays=[i/2 for i in range(41,96) if i%8]
    else:delays=list(map(int,args.names))
    out=run(ref,baseline(),data,delays)
    (args.folder/('capture-'+args.names[0]+'.json')).write_text(json.dumps(out,allow_nan=False))
