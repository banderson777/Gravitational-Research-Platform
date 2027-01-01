"""Reoptimize the whole return chain up to an exterior ballistic match."""
from weak_returns import polar_state,tail,np,norm,nb,R,step,setup,options,energy
from resonance import mesh,FreeArrival,unit,ss

def fit(batch,folder,name):
    with np.load(folder/'weak-reference.npz') as data:weak=dict(data)
    d=tail(folder,'reference')
    tight=name.startswith('t')
    h=int(name.removeprefix('t'))
    epoch=weak['t'][-1]-3600*h
    # Sample the same verified incoming ballistic track at several epochs.
    state=batch.m.arc(weak['t'][-2],weak['y'][-2],epoch,tol=8e-13,cap=180).y[:,-1] if h!=30 else weak['y'][-2]
    x=state-nb.state(602,epoch,699)
    print(h,norm(x[:3]),energy(x),x[:3]@x[3:])
    if norm(x[:3])<960 or energy(x)<=0 or x[:3]@x[3:]>=0:return
    events=np.full(len(d['t']),'Trim',dtype='U12')
    events[d['j']]='Enceladus'
    (ts,ys,j,b),_=mesh(batch,dict(d,events=events))
    cut=np.searchsorted(ts,epoch-4000.)
    t,y=np.r_[ts[:cut],epoch],np.vstack([ys[:cut],state])
    j[-1]=cut
    a=FreeArrival(batch,dict(arrivalVelocity=y[0,3:]-d['dv'][0]),(t,y,j,b),dict(y=y[[0,-1]]))
    a.lock_end,a.fixed,a.hours=True,False,2.
    a.safety[1:-1]=18.
    a.step_seconds=22.
    a.north=unit(np.cross(a.axis,y[j,3:]-a.base[:,3:]))
    a.dz=ss.csr_matrix((a.north.ravel(),((j[:,None]*3+np.arange(3)).ravel(),np.repeat(np.arange(len(j)),3))),shape=(3*len(y),len(j)))
    for it in range(215):
        out=batch(a.t,a.y,.24)
        dv,gap=a.stats(out)
        if it%60==0:print(h,it,sum(norm(dv,axis=1))*1000,max(gap))
        a.freeze=it>=145
        if it>=40:
            a.step_seconds=10.
            for q,k in enumerate(j[1:-1],1):
                safety=a.H[q]-a.low[q]+112.-(min(out[k-1:k+1,49])-R)
                a.safety[q]=np.clip(.6*a.safety[q]+.4*safety,12.,.48*a.h0[q])
        if tight and it>=25:
            a.step_seconds=5.
            a.max_offset=6.
            a.safety[1:-1]=np.maximum(a.safety[1:-1],45.)
        a.solve(out,max(2e-8,1e-6*.972**it),max(1e-6,.00014*.975**it,.025*.73**it),True)
    from saturn_options import merge
    a.coast=np.zeros(len(t),bool)
    sol=merge(a)
    end=weak['t'][-1]
    arrival=polar_state(batch,epoch,state,end)
    final=dict(t=np.r_[sol['t'],end],y=np.vstack([sol['y'],arrival]),
               dv=np.vstack([sol['dv'],np.zeros(3)]),counts=d['counts'],
               j=np.r_[j[:-1],len(t)],seed=weak['seed'])
    print('RESULT',h,1000*sum(norm(sol['dv'],axis=1)),min(sol['out'][:j[-2]+1,49])-R)
    np.savez(folder/('weak-'+name+'.npz'),**final)

if __name__=='__main__':
    args=options()
    batch=setup(args)
    for name in args.names:fit(batch,args.folder,name)
