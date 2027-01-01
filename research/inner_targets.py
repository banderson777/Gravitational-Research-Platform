"""Screen eccentric powered approaches before the joint N-body fits."""
from inner_fit import nb,original,init,options,np,norm,json
from saturn_capture import screen,R,unit

def coast(t,x,pole,hours=48):
    """Vectorized Enceladus-centered inertial approximation, with differential Saturn tides."""
    mu=nb.GM[602]
    def field(z,b):
        r=z[:3]
        b=b[:,None]
        s=r+b
        return np.vstack((z[3:],-mu*r/norm(r,axis=0)**3-nb.GM[699]*(s/norm(s,axis=0)**3-b/norm(b)**3)))
    path=np.array([nb.state(602,t+dt,699)[:3] for dt in range(0,3600*hours+1,30)])
    idx=np.arange(len(x))
    z=x.T
    visits=np.zeros(len(x),int)
    was=np.zeros(len(x),bool)
    for a,b,c in zip(path[::2],path[1::2],path[2::2]):
        k=field(z,a)
        l=field(z+30*k,b)
        m=field(z+30*l,b)
        z=z+10*(k+2*l+2*m+field(z+60*m,c))
        r=norm(z[:3],axis=0)
        now=(pole@z[:3])<-r*np.sin(np.radians(75))
        visits[idx]+=now&~was[idx]
        was[idx]=now
        ok=(r>R+12)&(r<R+1240)
        z,idx=z[:,ok],idx[ok]
    return idx[visits[idx]>=2]

def aim(ref,base,target):
    start,end=base['t'][-2:]
    y=base['y'][-2].copy()
    v=y[3:]-base['dv'][-2]
    def integrate(step):
        return ref.batch(np.array([start,end]),np.array([y,y]),step)[0]
    for _ in range(16):
        out=integrate(.12)
        miss=target[:3]-out[:3]
        if norm(miss)<1e-5:break
        y[3:]+=np.linalg.solve(out[6:42].reshape(6,6).T[:3,3:],miss)
    else:return
    fine=integrate(.045)
    if fine[49]<R+10 or norm(fine[:3]-target[:3])>.001:return
    dv=np.vstack([y[3:]-v,target[3:]-fine[3:6]])
    return dict(states=[y.tolist(),target.tolist()],dv=dv.tolist(),cost=1000*sum(norm(dv,axis=1)))

def scan(ref):
    base=original()
    t=base['t'][-1]
    moon=nb.state(602,t,699)
    r,v=(base['y'][-1]-moon).reshape(2,3)
    x,u=unit(r),unit(v)
    z=unit(np.cross(u,x))
    alt,apo,angle=np.meshgrid([25,40,60,85,110,145,180],np.arange(50,1201,25),
                              np.r_[np.arange(-15,16,3),np.arange(165,196,3)])
    good=apo>alt
    alt,apo,angle=alt[good],apo[good],angle[good]
    a=np.radians(angle[:,None])
    pos=(R+alt[:,None])*(np.cos(a)*x+np.sin(a)*z)
    vel=np.sqrt(nb.GM[602]*(2/(R+alt)-2/(2*R+alt+apo)))[:,None]*u
    grid=np.column_stack([pos,vel])
    ids=coast(t,grid,ref.batch.m.zs)
    print('grid',len(grid),'shortlist',len(ids))
    data=dict(samples=len(grid),shortlist=len(ids))
    for key,mask in [('ecc',apo>350),('low',apo<=350)]:
        ranked=[]
        for i in ids[mask[ids]]:
            shot=aim(ref,base,grid[i]+moon)
            if shot:ranked.append(dict(**shot,index=int(i)))
        for row in sorted(ranked,key=lambda r:r['cost']):
            i=row['index']
            q=screen(ref,t,np.array(row['states'][-1]))
            if q['hours']==48 and q['south']>=2 and q['low']>12:
                data[key]=dict(**row,**q,peri=int(alt[i]),apo=int(apo[i]),angle=int(angle[i]))
                print(key,data[key])
                break
    return data

if __name__=='__main__':
    args=options()
    (args.folder/'targets.json').write_text(json.dumps(scan(init(args)),allow_nan=False))
