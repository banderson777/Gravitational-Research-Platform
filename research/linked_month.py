"""Connect the warm starts and free all intervening encounters together."""
from integrated_fit import *
from end_to_end import read_fit,append,extend

def combine(folder,name):
    outer,_,inner=name.partition('@')
    q=read_fit(folder,outer)
    d=reference()
    m=np.flatnonzero(np.array(d['events'])=='Tethys')[-4] if inner else len(d['t'])-1
    t,y,j,b=append(q,d,m)
    k=np.searchsorted(d['t'],q['t'][-1])
    dv=np.vstack([q['dv'],d['dv'][k+1:m+1]])
    if inner:
        u=read_fit(folder,inner)
        assert t[-1]==u['t'][0] and norm(y[-1,:3]-u['y'][0,:3])<1e-7
        assert norm(y[-1,3:]-dv[-1]-u['y'][0,3:]+u['dv'][0])<1e-9
        j=np.r_[j[:-1],len(t)-1+u['j']]
        b=np.r_[b[:-1],u['b']]
        t=np.r_[t[:-1],u['t']]
        y=np.vstack([y[:-1],u['y']])
        dv=np.vstack([dv[:-1],u['dv']])
    return dict(t=t,y=y,j=j,b=b,dv=dv,ts=q['ts'],ys=q['ys'],kick=q['kick'])

def linked(batch,folder,name):
    q=combine(folder,name)
    g,orig=extend(batch,tuple(q[k] for k in ('t','y','j','b')),True)
    a=prepare(batch,g,q['y'][0,3:]-q['dv'][0])
    a.coast[:]=True
    a.coast[orig]=False
    a.step_seconds=2.
    a.max_offset=.45
    # Short, damped final fit. Penalize artificial coast nodes, then
    # remove them and price the remaining trajectory at higher resolution.
    a.safety[1:-1]=np.where(a.b[1:-1]==606,10.,1.)
    for it in range(42):
        out=a.batch(a.t,a.y,.23)
        a.freeze=it>=18
        a.penalty=min(8.,1.2*1.09**max(0,it-18))
        if it%10==0:
            v,miss=a.stats(out)
            print(name,it,len(g[0]),sum(norm(v,axis=1))*1000,max(miss),flush=True)
        a.solve(out,1.e-7,1.1e-6,True)
    res=merge(a)
    save(folder,'joint-'+name,dict(t=q['ts'],y=q['ys'],dv=q['kick']),a,res)

if __name__=='__main__':
    args=options()
    batch=setup(args)
    for name in args.names:linked(batch,args.folder,name)
