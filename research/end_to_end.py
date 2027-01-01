"""Block warm starts and unrestricted linked fits for the whole Saturn tour."""
from integrated_fit import *

def read_fit(folder,name):
    with np.load(folder/('chain-'+name+'.npz')) as src:
        return dict(src)

def append(q,d,stop):
    k=np.searchsorted(d['t'],q['t'][-1])
    assert d['t'][k]==q['t'][-1] and norm(q['y'][-1]-d['y'][k])<1.e-8
    marks=[i for i in range(k+1,stop+1) if d['events'][i]!='Trim']
    b=[nb.MOONS.get(d['events'][i],602) for i in marks]
    t=np.r_[q['t'],d['t'][k+1:stop+1]]
    y=np.vstack([q['y'],d['y'][k+1:stop+1]])
    return (t,y,np.r_[q['j'],np.array(marks,dtype=int)-k+len(q['t'])-1],np.r_[q['b'],np.array(b,dtype=int)])

def extend(batch,g,compact=False):
    t,y,j,b=g
    idx=np.searchsorted(j,np.arange(len(t)-1),side='right')-1
    length=np.array([.16,.18,.25,.45,2.5])[b[idx]-602]
    length[idx==0]=4.
    if compact:
        # Keep the most sensitive near-moon departure pieces short.
        length=np.array([.37,.5,.65,1.4,3.])[b[idx]-602]
        length[idx==0]=20.
    pieces=np.maximum(1,np.ceil(np.diff(t)/(D*length)).astype(int))
    orig=np.r_[0,pieces.cumsum()]
    ids=np.repeat(np.arange(len(t)-1),pieces)
    ts=np.r_[t[ids]+(np.arange(len(ids))-orig[ids])*np.diff(t)[ids]/pieces[ids],t[-1]]
    ys=np.empty((len(ts),6))
    ys[orig]=y
    for k in range(1,max(pieces)):
        m=orig[:-1][pieces>k]+k
        ys[m]=step(batch,ts[m-1],ys[m-1],ts[m]-ts[m-1],.18)[:,:6]
    return (ts,ys,orig[j],b),orig

def refine(batch,folder,name):
    mode,seed=name.split('+',1)
    d=reference()
    q=read_fit(folder,seed)
    sat=dict(t=float(q['ts']),y=q['ys'],dv=q['kick'])
    if mode not in ('aimb','fullb'):raise ValueError('Expected aimb or fullb')
    first=mode=='aimb'
    stop=d['events'].index('Rhea') if first else len(d['t'])-1
    grid=append(q,d,stop)
    if not first:grid,orig=extend(batch,grid)
    a=prepare(batch,grid,q['y'][0,3:]-q['dv'][0])
    if first:
        a.floor[-1]=100.
        a.low[-1]=100.+a.radii[-1]
    else:
        a.coast[:]=True
        a.coast[orig]=False
        a.coast[:a.j[4]]=False
        a.coast[::9]=False
    a.safety[1:-1]=np.where(a.b[1:-1]==606,32.,5.)
    a.step_seconds=12.
    result=solve(a,120 if first else 95,40,3.)
    save(folder,name,sat,a,result)

if __name__=='__main__':
    args=options()
    batch=setup(args)
    for name in args.names:
        try:refine(batch,args.folder,name)
        except (ValueError,RuntimeError,np.linalg.LinAlgError) as exc:print('Rejected',name,exc)
