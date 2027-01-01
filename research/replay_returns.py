"""Adaptive DOP853 replay from the first changed encounter."""
import csv
from leveraged import np,norm,options,setup,nb,screen,R
from rhea_report import ROOT

def verify(ref,key):
    if key.startswith('F'):
        with (ROOT/'boundary-arcs.csv').open() as f:rows=[row for row in csv.reader(f) if row[0]==key]
        start=[i for i,row in enumerate(rows) if row[2]=='Rhea'][-3]
    elif key.startswith('J'):
        with (ROOT/'coupled-arcs.csv').open() as f:rows=[row for row in csv.reader(f) if row[0]==key]
        start=next(i for i,row in enumerate(rows) if row[2]=='Dione')
    else:
        with (ROOT/('returns-'+key+'.csv')).open() as f:rows=list(csv.reader(f))[1:]
        start=max(i for i,row in enumerate(rows) if row[2]=='Tethys')
    data=np.array([[float(s) for s in row[3:13]] for row in rows[start:]])
    t,y,dv=data[:,0],data[:,1:7],data[:,7:]/1000
    visits=[i for i,row in enumerate(rows[start:]) if row[2]=='Enceladus']
    assert len(visits)==7
    gaps=[]
    crossings=[]
    # Count entrances into a fixed reference sphere independently of the scheduled nodes.
    inside=False
    for i in range(len(t)-1):
        arc=ref.batch.m.arc(t[i],y[i],t[i+1],tol=8e-13,cap=1800)
        actual=arc.y[:,-1]+np.r_[np.zeros(3),dv[i+1]]
        err=actual-y[i+1]
        gaps.append([norm(err[:3])*1000,norm(err[3:])*1000])
        times=np.linspace(0,t[i+1]-t[i],int((t[i+1]-t[i])/300)+2)
        xyz=arc.sol(times)[:3].T
        r=norm(xyz-np.array([nb.state(602,t[i]+s,699)[:3] for s in times]),axis=1)
        for n in range(len(r)):
            if r[n]<950 and not inside:crossings.append([t[i]+times[n],r[n]])
            inside=r[n]<950
            if inside:crossings[-1][1]=min(crossings[-1][1],r[n])
        # Sample close passes every two seconds around each encounter.
        for k in visits:
            l=max(t[i],t[k]-3600.)
            h=min(t[i+1],t[k]+3600.)
            if h<=l:continue
            ts=np.linspace(l,h,int((h-l)/2)+2)
            p=arc.sol(ts-t[i])[:3].T
            rmin=min(norm(p-np.array([nb.state(602,s,699)[:3] for s in ts]),axis=1))
            if rmin<R+100:raise ValueError('Low pass')
    test=screen(ref,t[-1],actual)
    if key.startswith('F'):
        def stop(dt,z):
            h=norm(z[:3]-nb.state(602,t[-1]+dt,699)[:3])-R
            return min(h-10,1250-h)
        stop.terminal=True
        extended=ref.batch.m.arc(t[-1],actual,t[-1]+7*86400,tol=8e-13,cap=180,events=stop)
        test['week_hours']=extended.t[-1]/3600
    print(key,rows[0][0],'largest local differences m and m/s',np.max(gaps,axis=0),
          '950 km entries',len(crossings),'sampled altitudes',np.round(np.array(crossings)[:,1]-R,1),test,flush=True)
    assert np.max(gaps,axis=0)[0]<1 and np.max(gaps,axis=0)[1]<.001
    assert len(crossings)==8 and test['hours']==48 and test['south']>=2

if __name__=='__main__':
    args=options()
    if any(key.startswith(('J','F')) for key in args.names):
        from coupled_returns import setup as extended,Batch
        from types import SimpleNamespace
        ref=SimpleNamespace(batch=Batch(args.library,extended(args)))
    else:base,ref=setup(args)
    for key in args.names:verify(ref,key)
