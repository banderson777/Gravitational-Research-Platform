"""Reduce stationkeeping by solving for all two-hour corrections in one system."""
import json
from scipy import sparse as ss
from scipy.sparse.linalg import spsolve
from maintenance import step,source,options,np,norm,setup,nb,R

def plan(batch,folder,key):
    d=source(folder,key)
    et=d['t'][-1]
    ref=json.loads((folder/('month-'+key+'-forecast.json')).read_text())[0]
    if ref['hours']<720:
        ref=json.loads((folder/('month-'+key+'.json')).read_text())[2]
    y0=np.array(ref['state'])
    assert ref['hours']==720
    maneuvers={u['hour']:np.array([u[k] for k in ('dx_ms','dy_ms','dz_ms')])/1000 for u in ref['burns']}
    ts=et+np.arange(361)*7200.
    ys=[y0]
    for h,now in enumerate(ts[:-1]):
        y=ys[-1].copy()
        for n in range(2):
            for k in range(12):
                y=step(batch,np.array([now+n*3600+k*300]),y[None,:],300.,5.)[0,:6]
            y[3:]+=maneuvers.get(h*2+n+1,0.)
        ys.append(y)
    y=np.array(ys)
    anchor=y.copy()
    coast=7200.
    n=len(ts)-1
    scale=np.array([1.,1.,1.,1500.,1500.,1500.])
    w=np.array([10.,10.,10.,1.,1.,1.])
    I=ss.eye(n*6,format='csr')
    reg=np.tile([1.,1.,1.,1.,1.,1.],n+1)[3:]
    # Fix initial position, allow a revised insertion velocity.
    for it in range(68):
        out=step(batch,ts[:-1],y[:-1],coast,5. if it<22 else 2.5)
        gap=(y[1:]-out[:,:6])*scale
        if it%5==0:print(key,it,round(max(norm(gap[:,:3],axis=1)),6),round(sum(norm(gap[:,3:],axis=1))/1.5,4),flush=True)
        phi=out[:,6:42].reshape(-1,6,6).transpose(0,2,1)
        blocks=phi*scale[None,:,None]/scale[None,None,:]
        left=ss.bsr_matrix((blocks,np.arange(n),np.arange(n+1)),shape=I.shape).tocsr()
        J=ss.hstack([-left,ss.csr_matrix((6*n,6))],format='csr')+ss.hstack([ss.csr_matrix((6*n,6)),I],format='csr')
        J=ss.diags(np.tile(w,n))@J[:,3:]
        penalty=max(.002,.1*.84**it)
        A=J.T@J+ss.diags(reg*penalty**2)
        b=-J.T@(gap*w).ravel()-penalty**2*((y-anchor)*scale).ravel()[3:]
        delta=np.r_[np.zeros(3),spsolve(A.tocsc(),b)].reshape(-1,6)
        y+=delta/scale*min(1.,.9/max(.0001,norm(delta[:,:3],axis=1).max()))
    out=step(batch,ts[:-1],y[:-1],coast,2.5)
    err=y[1:]-out[:,:6]
    print(key,'RESULT',max(norm(err[:,:3],axis=1)),sum(norm(err[:,3:],axis=1))*1000,min(out[:,49])-R)
    np.savez(folder/('plan-'+key+'.npz'),t=ts,y=y,err=err)

if __name__=='__main__':
    args=options()
    batch=setup(args)
    for name in args.names:plan(batch,args.folder,name)
