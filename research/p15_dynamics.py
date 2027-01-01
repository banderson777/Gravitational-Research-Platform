"""P15 finite thrust and local N-body sensitivities for closed-loop trials."""
import csv
from pathlib import Path
from integrated_fit import nb,ROOT,setup,options
from weak_returns import step
from resonance import setup as orbit_model
import numpy as np
from numpy.linalg import norm

G=9.80665
WET=6610.
VE=326*G
RCS=220*G
FILE=ROOT/'research'

def trajectory():
    with (FILE/'linked-month-arcs.csv').open() as f:
        rows=[r for r in csv.reader(f) if r[0]=='P15']
    data=np.array([[float(v) for v in r[3:13]] for r in rows])
    return data[:,0],data[:,1:7].copy(),data[:,7:],np.array([r[2] for r in rows])

def coast(batch,t,y,dt,res=.16):
    z=step(batch,t,y,dt,res)
    return z[:,:6],z[:,6:42].reshape(-1,6,6).transpose(0,2,1),z[:,48:]

def powered(batch,t,pre,cmd,mass,thrust,n):
    # Midpoint thrust substeps with exact log mass decrement, separated
    # by N-body coasts. Represent the end state back at the impulse epoch.
    dv=norm(cmd,axis=1)
    c=np.where(dv>.3,VE,RCS)
    force=np.where(dv>.3,thrust,22.)
    flow=force/c
    duration=mass*(-np.expm1(-dv/c))/flow
    start=t-.5*duration
    y=step(batch,t,pre,-duration/2,.18)[:,:6]
    h=duration/n
    low=np.full((len(y),10),np.inf)
    for k in range(n+1):
        now=start+np.maximum(0,k-.5)*h
        z=step(batch,now,y,h*(.5 if k in (0,n) else 1.),.16)
        low=np.minimum(low,z[:,48:])
        y=z[:,:6].copy()
        if k<n:
            gain=-c*np.log1p(-h*flow/(mass-k*h*flow))
            y[:,3:]+=cmd*(gain/dv/1000)[:,None]
    final=step(batch,t+.5*duration,y,-.5*duration,.16)[:,:6]
    return final,duration,low

def mass_profile(v):
    large=norm(v,axis=1)>.3
    return WET*np.exp(-np.r_[0,np.cumsum(norm(v,axis=1)/np.where(large,VE,RCS))[:-1]])

def finite(batch,t,y,v,thrust,parts):
    pre=y.copy()
    pre[:,3:]-=v/1000
    masses=mass_profile(v)
    use=np.flatnonzero(norm(v,axis=1)>.00001)
    z,d,low=powered(batch,t[use],pre[use],v[use],masses[use],thrust,parts)
    result=np.zeros((len(y),7))
    result[use,:6]=(z-y[use])*1000
    result[use,6]=d
    # Accelerated feedback evaluates precompensation near the scheduled vector.
    big=np.flatnonzero(norm(v,axis=1)>.3)
    corr=v[big].copy()
    for _ in range(4):
        fin,_,_=powered(batch,t[big],pre[big],corr,masses[big],thrust,parts)
        corr-=1000*(fin[:,3:]-y[big,3:])
    fin,d2,low2=powered(batch,t[big],pre[big],corr,masses[big],thrust,parts)
    adjusted=result.copy()
    adjusted[big,:6]=(fin-y[big])*1000
    adjusted[big,6]=d2
    cmds=v.copy()
    cmds[big]=corr
    print('Thrust',thrust,parts,'Saturn, insertion',np.round(result[[0,-1]],3),
          'adjusted',np.round(adjusted[[0,-1]],3),'max velocity error',norm(adjusted[:,3:6],axis=1).max(),flush=True)
    return result,adjusted,cmds,low.min(axis=0),low2.min(axis=0)

def segments(batch,t,y,labels,delay):
    # A decision gate after a major maneuver, then checkpoints on long coasts.
    # End at the next reference state, recording numerical closure separately.
    dt=np.diff(t)
    times=[]
    source=[]
    for i,d in enumerate(dt):
        waits=[0.]
        if delay[i] and delay[i]<.75*d:waits.append(delay[i])
        # Limit long uncontrolled intervals, including the Saturn escape-sensitive leg.
        begin=waits[-1]
        count=int(np.ceil((d-begin)/(4*86400.)))
        waits.extend(begin+(d-begin)*k/count for k in range(1,count))
        times.extend(t[i]+np.array(waits))
        source.extend([i]*len(waits))
    ts=np.r_[times,t[-1]]
    idx=np.r_[source,len(t)-1]
    starts=np.r_[True,np.diff(idx)!=0]
    gates=np.flatnonzero(starts)
    # Precompute all subarc starts in batches.
    ys=np.zeros((len(ts),6))
    ys[gates]=y
    count=np.diff(gates)
    for k in range(1,count.max()):
        j=gates[:-1][count>k]+k
        ys[j]=step(batch,ts[j-1],ys[j-1],ts[j]-ts[j-1],.2)[:,:6]
    return ts,ys,idx,starts

def matrix(batch,t,y,res):
    # Two subintervals supply a midpoint corridor check as well as endpoint feedback.
    dt=np.diff(t)
    mid,first,min1=coast(batch,t[:-1],y[:-1],.5*dt,res)
    end,second,min2=coast(batch,t[:-1]+dt*.5,mid,.5*dt,res)
    return first,second@first,np.minimum(min1,min2),end,mid

def station(batch,folder):
    # See month_fit.py and maintenance.py for generation of these waypoints.
    with np.load(folder/'plan-reference.npz') as p:
        t,y=p['t'],p['y']
    v=np.zeros((361,3))
    with (FILE/'resonance-burns.csv').open() as f:
        for r in csv.DictReader(f):
            if r['id']=='R01-plan':
                v[int(r['hour'])//2]=[float(r[k]) for k in ['dx_ms','dy_ms','dz_ms']]
    # Follow the exact nominal feedback history, matching the saved initial state.
    y[0]=trajectory()[1][-1]
    heights=[]
    visits=[]
    moon=lambda et:nb.state(602,et,699)[:3]
    for k in range(360):
        s=y[k]
        alt=[]
        polar=False
        for j in range(24):
            now=t[k]+j*300
            x=s[:3]-moon(now)
            polar|=(x@batch.m.zs/norm(x)<-np.sin(np.deg2rad(75)))
            z=step(batch,np.array([now]),s[None,:],300.,5.)[0]
            alt.extend([norm(x),z[49]])
            s=z[:6].copy()
        heights.append([min(alt)-252.1,max(alt)-252.1])
        visits.append(polar)
        y[k+1]=s
        y[k+1,3:]+=v[k+1]/1000
    print('month',np.min(heights),np.max(heights),flush=True)
    return t,y,v,np.array(heights),np.array(visits)

def generate(args):
    t,y,v,labels=trajectory()
    batch=setup(args)
    for force in [445,890,1290]:
        raw,adjusted,cmd,low,low2=finite(batch,t,y,v,force,48)
        np.savez(args.folder/f'p15-burn-{force}.npz',raw=raw,adjusted=adjusted,cmd=cmd,low=low,low2=low2)
    for force in [890]:
        result=finite(batch,t,y,v,force,96)
        np.savez(args.folder/f'p15-fine-{force}.npz',raw=result[0],adjusted=result[1],cmd=result[2])
    delay=np.where(norm(v,axis=1)>.3,1800.,0.)
    delay[0]=4800.
    ts,ys,idx,starts=segments(batch,t,y,labels,delay)
    mid,phi,low,end,center=matrix(batch,ts,ys,.16)
    delta=(end-ys[1:])*1000
    delta[starts[1:],3:]+=v[1:]
    print('gates',len(ts),'drift',norm(delta[:,:3],axis=1).max(),norm(delta[:,3:],axis=1).max(),flush=True)
    def distances(epochs,states):
        return np.array([[norm(s[:3]-nb.state(body,et,699)[:3]) if body!=699 else norm(s[:3])
                         for body in nb.RADII] for et,s in zip(epochs,states)])
    nodes=distances(ts,ys)
    centers=distances((ts[1:]+ts[:-1])/2,center)
    np.savez(args.folder/'p15-coast.npz',mid=mid,phi=phi,low=low,t=ts,idx=idx,starts=starts,
             nodes=nodes,centers=centers,drift=delta)
    orb=orbit_model(args)
    tm,ym,vm,heights,polar=station(orb,args.folder)
    mid,phi,low,end,center=matrix(orb,tm,ym,2.5)
    np.savez(args.folder/'p15-month.npz',mid=mid,phi=phi,t=tm,heights=heights,polar=polar,v=vm)

if __name__=='__main__':generate(options())
