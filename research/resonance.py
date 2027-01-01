"""Refit Enceladus resonances and alternative capture states from the F21b approach."""
import csv
from boundary_fit import np,norm,unit,options,nb,ss,FreeArrival,mesh,merge,R,Batch,D
from leveraged import P,frame
from functools import lru_cache

@lru_cache(None)
def read(key):
    with (nb.ROOT/'research/boundary-arcs.csv').open() as f:
        rows=[r for r in csv.reader(f) if r[0]==key]
    x=np.array([[float(v) for v in r[3:13]] for r in rows])
    return dict(t=x[:,0],y=x[:,1:7],dv=x[:,7:10]/1000,events=[r[2] for r in rows])

def setup(args):
    end=read('F21b')['t'][-1]
    return Batch(args.library,nb.Gravity(args.kernels,nb.load(args.kernels),end-140*D,end+130*D,1800))

SEEDS={'base':[7,8,9,10,12,15,18],'early':[7,8,9,10,12,15,16],
       'late':[7,8,9,10,12,15,20],'stretch':[7,8,9,10,12,15,24],
       'even':[7,8,9,10,12,14,17],'long':[7,8,9,10,12,16,21],
       'extra':[7,8,9,10,12,15,18,23],'double':[7,8,9,10,12,15,18,21,25],
       'gentle':[7,8,9,10,11,13,16],'steep':[7,8,9,10,13,17,22]}

def offset(key):
    d=read(key)
    t=d['t'][-1]
    moon,axes=frame(t)
    return (d['y'][-1]-moon).reshape(2,3)@axes.T

def seed(batch,d,counts,key):
    # Preserve fitted legs common to both sequences. Replace each subsequent
    # leg with an exterior k:(k-1) Kepler arc before moving-body correction.
    start=d['events'].index('Enceladus')
    span={k:v[start:] for k,v in d.items()}
    (t,y,j,b),_=mesh(batch,span)
    same=0
    for a,c in zip(counts,SEEDS['base']):
        if a!=c:break
        same+=1
    if same==len(counts):return t,y,j,b
    same=min(same,6)
    ts=list(t[:j[same]])
    ys=list(y[:j[same]])
    marks=list(j[:same])
    epoch=t[j[same]]
    mu=nb.GM[699]
    for n,k in enumerate(counts[same:],same):
        marks.append(len(ts))
        q=min(n,6)
        old,axes=frame(t[j[q]])
        moon,xyz=frame(epoch)
        radial=(y[j[q],:3]-old[:3])@axes.T@xyz
        if n==same:radial=y[j[q],:3]-moon[:3]
        # Use whole moon periods here. The fit recovers the phase drift
        # caused by zonal gravity and the moving moons.
        dur=k*P
        a=(mu*(dur/(2*np.pi*(k-1)))**2)**(1/3)
        local=axes@(y[j[q],3:]-old[3:])
        v=unit(moon[3:]+local@xyz)*np.sqrt(mu*(2/norm(moon[:3])-1/a))
        close=np.array([810.,3200.,10000.,30000.])
        dt=np.sort(np.r_[np.linspace(0,dur,8*(k-1)+1),close,dur-close])
        arc=np.array([nb.sp.prop2b(mu,np.r_[moon[:3],v],s) for s in dt])
        end,rot=frame(epoch+dur)
        if n==len(counts)-1:
            destination=offset(key)[0]@rot
        else:
            m=min(n+1,6)
            old,axes=frame(t[j[m]])
            destination=(y[j[m],:3]-old[:3])@axes.T@rot
        shift=end[:3]+destination-arc[-1,:3]
        arc[:,:3]+=radial+dt[:,None]/dur*(shift-radial)
        arc[:,3:]+=(shift-radial)/dur
        ts.extend(epoch+dt[:-1])
        ys.extend(arc[:-1])
        epoch+=dur
    marks.append(len(ts))
    return np.r_[ts,epoch],np.vstack([ys,np.zeros(6)]),np.array(marks),np.full(len(marks),602)

def fit(batch,folder,name):
    polish=name.startswith('refit-')
    tag,key=name.removeprefix('refit-').split('@')
    d=read('F21b')
    tight=tag.startswith('fine-')
    counts=SEEDS[tag.removeprefix('fine-')]
    i=d['events'].index('Enceladus')
    if polish:
        with np.load(folder/('res-'+name[6:]+'.npz')) as src:
            t,y,j=src['t'],src['y'],src['j']
        b=np.full(len(j),602)
    else:
        t,y,j,b=seed(batch,d,counts,key)
        moon,axes=frame(t[-1])
        y[-1]=moon+(offset(key)@axes).ravel()
    entry=d['y'][i,3:]-d['dv'][i]
    a=FreeArrival(batch,dict(arrivalVelocity=entry),(t,y,j,b),dict(y=y[[0,-1]]))
    a.hours,a.fixed,a.lock_end=8.,False,False
    a.step_seconds=90.
    a.return_bound=28800.
    a.safety[1:-1]=30.
    if tag=='fine-double' and polish:a.h0[-2]=min(a.h0[-2],580.)
    a.north=unit(np.cross(a.axis,y[j,3:]-a.base[:,3:]))
    a.dz=ss.csr_matrix((a.north.ravel(),((j[:,None]*3+np.arange(3)).ravel(),np.repeat(np.arange(len(j)),3))),shape=(3*len(y),len(j)))
    freeze=135 if polish else 225
    for it in range(freeze+65):
        out=batch(a.t,a.y,.245)
        dv,miss=a.stats(out)
        if it%75==0:print(name,it,round(sum(norm(dv,axis=1))*1000,1),round(max(miss),3),flush=True)
        a.freeze=it>=freeze
        if (polish or it>60) and not a.freeze:
            a.step_seconds=38.
            for q,h in enumerate(j[1:-1],1):
                safety=a.H[q]-a.low[q]+110.-(min(out[h-1:h+1,49])-R)
                a.safety[q]=np.clip(.7*a.safety[q]+.3*safety,10.,.45*a.h0[q])
        eps=max(2.e-6,.0005*.978**it,.06*.79**it)
        if tight and it>=45:
            a.max_offset=4.
            a.step_seconds=20.
            eps=max(1.e-6,.00014*.975**(it-45))
        if polish:
            a.step_seconds=12.
            eps=max(1e-6,.00008*.971**it)
            a.solve(out,max(1.5e-8,2e-7*.98**it),eps,True)
        else:a.solve(out,max(2e-8,2e-6*.967**it),eps,True)
    a.coast=np.zeros(len(a.t),bool)
    tail=merge(a)
    v=norm(tail['dv'],axis=1)*1000
    print('RESULT',name,round(sum(v),3),round(v[-1],3),round(min(tail['out'][:j[-2]+1,49])-R,2))
    np.savez(folder/('res-'+name+'.npz'),**tail,counts=counts)

if __name__=='__main__':
    args=options()
    batch=setup(args)
    for name in args.names:
        try:fit(batch,args.folder,name)
        except (ValueError,RuntimeError,np.linalg.LinAlgError) as exc:print('Rejected',name,exc)
