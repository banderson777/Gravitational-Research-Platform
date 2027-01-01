"""Paired P15 navigation, actuation, outage and recovery stress tests."""
import json
import numpy as np
from numpy.linalg import norm
from p15_dynamics import FILE,ROOT,options,trajectory,VE,RCS,nb
SEED=20381028
# thrust N, nav sigma m and mm/s, recovery latency s (0 disables retry),
# miss probability per nonzero command, main burn precompensation.
# Force, navigation noise, retry delay, miss probability, compensate, filter.
CASES={
 'reference':(890,10,30,.001,True,False),
 'filtered':(890,10,30,.001,True,True),
 'no_retry':(890,10,0,.001,True,True),
 'fast':(890,10,5,.001,True,True),
 'slow':(890,10,180,.001,True,True),
 'clean':(890,10,30,0.,True,True),
 'frequent':(890,10,30,.003,True,True),
 'outages':(890,10,30,.01,True,True),
 'single':(445,10,30,.001,True,True),
 'high':(1290,10,30,.001,True,True),
 'unadjusted':(890,10,30,.001,False,True),
 'accurate':(890,1,30,.001,True,True),
 'medium':(890,3,30,.001,True,False),
 'coarse':(890,100,30,.001,True,True),
 'biased':(890,10,30,.001,True,True),
 'rough':(890,10,30,.001,True,True),
 'gaps':(890,10,30,.001,True,True),
 'disturbed':(890,10,30,.001,True,True),
 'compound':(890,10,30,.001,True,True),
 'saturn_miss':(890,10,30,.001,True,True),
 'capture_miss':(890,10,30,.001,True,True),
 'capture_fast':(890,10,5,.001,True,True),
 'combined_fast':(890,10,5,.001,True,True)
}
def design(folder):
    t,y,v,names=trajectory()
    with np.load(folder/'p15-coast.npz') as src:q=dict(src)
    with np.load(folder/'p15-month.npz') as src:s=dict(src)
    assert t[-1]==s['t'][0]
    split=len(q['t'])-1
    idx=q['idx'][:-1]
    original=q['starts'][:-1]
    # Include the insertion once, followed by 359 two-hour corrections.
    command=np.vstack([v[idx]*original[:,None],v[-1],s['v'][1:-1]])
    events=np.r_[np.where(original,names[idx],'Guidance'),np.array(['Insertion']),np.full(359,'Orbit')]
    times=np.r_[q['t'][:-1],s['t']]
    mid=np.vstack([q['mid'],s['mid']])
    phi=np.vstack([q['phi'],s['phi']])
    drift=np.vstack([q['drift'],np.zeros((360,6))])
    # Conservative deviation envelopes around each nominal subarc. Treat the
    # last approach as an insertion arc, with a 10 km rather than flyby floor.
    heights=q['low']-np.array(list(nb.RADII.values()))
    floors=np.array([0,100,100,100,100,1500,0,0,0,0.])
    room=heights-floors
    room[-2:,1]+=90.
    # Assign each body's subarc minimum to the closest of start/middle/end.
    # A spacecraft several days past Rhea should not face Rhea's periapsis
    # tolerance at a distant endpoint. Bound the local linearization as well.
    near=np.stack([q['nodes'][:-1],q['centers'],q['nodes'][1:]],axis=1)
    allowed=near-np.array(list(nb.RADII.values()))-floors
    allowed[-2:,:,1]+=90.
    nearest=np.argmin(near,axis=1)
    i,j=np.indices(room.shape)
    allowed[i,nearest,j]=room
    gates=np.minimum(np.minimum(allowed,near*.02).min(axis=2),250.)*1000.
    orbit=np.minimum(s['heights'][:,0]-10,1250-s['heights'][:,1])*1000.
    corridor=np.vstack([gates,np.repeat(orbit[:,None],3,axis=1)])
    radius=corridor.min(axis=1)
    assert min(radius)>0
    # Backward Riccati sweep prices control effort against position drift
    # through future encounters instead of forcing the next position to zero.
    guide=np.zeros((len(phi),3,6))
    P=np.diag([1.e-8]*3+[1.]*3)
    for k in reversed(range(len(phi))):
        a=phi[k]
        b=a[:,3:]
        guide[k]=np.linalg.solve(np.eye(3)+b.T@P@b,b.T@P@a)
        closed=a-b@guide[k]
        band=min(radius[k]*.1,2500.)
        P=closed.T@P@closed+guide[k].T@guide[k]+np.diag([(.02/band)**2]*3+[0.]*3)
        P=.5*(P+P.T)
    return dict(t=times,corridor=corridor,events=events,cmd=command,mid=mid,phi=phi,drift=drift,guide=guide,
                radius=radius,split=split,idx=idx,original=original)
def corrections(folder,model,force,precomp):
    with np.load(folder/f'p15-burn-{force}.npz') as src:
        e=src['adjusted' if precomp else 'raw']
        cmd=src['cmd']
    b=model['cmd'].copy()
    x=np.zeros((len(b),7))
    ids=np.flatnonzero(model['original'])
    ix=model['idx'][ids]
    x[ids]=e[ix]
    x[model['split']]=e[-1]
    if precomp:
        b[ids]=cmd[ix]
        b[model['split']]=cmd[-1]
    return b,x
def lengths(a):
    return np.sqrt(np.einsum('ij,ij->i',a,a))
def trial(folder,model,case,count,protection=None):
    force,sigma,delay,p,precomp,filtered=CASES[case]
    instruments=getattr(protection,'measure',None)
    inertial=getattr(protection,'coast',None)
    seed=SEED
    if protection:
        assert case=='compound'
        force,delay,seed=protection.force,protection.delay,protection.seed
    nominal=model['cmd']
    planned,error=corrections(folder,model,force,precomp)
    rng=np.random.default_rng(seed)
    state=np.zeros((count,6))
    perturb=np.random.default_rng(seed+2)
    missing=np.random.default_rng(seed+3)
    outage_window=case in ('gaps','compound','combined_fast')
    predicted=state.copy()
    obs=np.array([sigma]*3+[sigma*.001]*3)
    bias=np.random.default_rng(seed+1).standard_normal((count,6))*obs*.5 if case in ('biased','compound','combined_fast') else 0.
    measurement=np.diag(obs**2)
    if protection and protection.aid:
        measurement=np.diag(protection.obs**2)
    covariance=measurement.copy()*1e6
    if hasattr(protection,'initialize'):
        state,covariance=protection.initialize()
    active=np.ones(count,bool)
    reason=np.full(count,'complete',dtype='U16')
    stopped=np.full(count,len(nominal),int)
    # Keep physical delta-v and propellant-equivalent delta-v separate.
    tour,keep,mass_eq,miss,retry,peak,extra,prior_end=np.zeros((8,count))
    split=model['split']
    for k,(cmd,base,err,phi,mid,dt) in enumerate(zip(nominal,planned,error,model['phi'],model['mid'],np.diff(model['t']))):
        if not np.any(active):break
        # Fixed array sizes preserve identical random inputs between cases.
        z=rng.standard_normal((count,10))
        u=rng.random((count,2))
        reading=state+z[:,:6]*obs+bias
        estimate=reading
        if instruments:
            if hasattr(protection,'observing'):protection.observing=active.copy()
            estimate,covariance=instruments(k,state,predicted,covariance,reading,blind=missing.random(count)<.05)
        elif filtered:
            L=np.linalg.solve(covariance+measurement,covariance.T).T
            estimate=predicted+(reading-predicted)@L.T
            if outage_window and k:
                blind=missing.random(count)<.05
                if protection:
                    estimate=protection.observe(state,reading,predicted,L,blind,active)
                else:
                    estimate[blind]=predicted[blind]
            covariance=(np.eye(6)-L)@covariance@(np.eye(6)-L).T+L@measurement@L.T
        feedback=-(estimate+err[:6])@model['guide'][k].T
        # One delayed retry uses the original command. The next gate retargets.
        wanted=base+feedback
        speed=lengths(wanted)
        large=speed>.3
        ve=np.where(large,VE,RCS)
        thrust=np.where(large,force,22.)
        mass=6610.*np.exp(-mass_eq/VE)
        duration=mass*ve*(-np.expm1(-speed/ve))/thrust
        # Resolve steering pulses to 20 ms. Do not assume sub-bit commands work.
        duration=np.where(large,duration,np.round(duration/.02)*.02)
        fired=-ve*np.log1p(-np.minimum(.99,duration*thrust/(mass*ve)))
        outage=(u[:,0]<p)&(fired>0)
        if (case=='saturn_miss' and k==0) or (case in ('capture_miss','capture_fast') and k==split):
            outage[:]=True
        if protection:
            outage,blocked=protection.ignition(k,active,large,outage)
        late=outage&(delay>0)&(u[:,1]>=p)&(delay+duration*.5<dt)
        if protection:late&=~blocked
        executed=~outage|late
        miss+=active&outage
        retry+=active&late
        # Orbilander B-24 Model 1, small-angle rotations in radians.
        mag,angle=(.002,.003) if case in ('rough','compound','combined_fast') else (.0002,.0006)
        rmag,rangle=(.02,.012) if case in ('rough','compound','combined_fast') else (.007,.009)
        rot=np.cross(z[:,7:10],wanted)*np.where(large,angle,rangle)[:,None]
        delivered=fired*executed*np.maximum(0,1+np.where(large,mag,rmag)*z[:,6])
        burned=(wanted+rot)*(delivered/np.maximum(1.e-16,lengths(wanted+rot)))[:,None]
        if protection:
            target=wanted*(fired*executed/np.maximum(speed,1.e-16))[:,None]
            burned,trim=protection.steer(large,burned,target,active)
            delivered+=trim
        # Local finite-thrust equivalent perturbation. A delayed retry loses
        # the position leverage of the missed interval. A missed burn has
        # neither thrust nor a nominal finite-burn offset.
        shifted=state.copy()
        shifted[:,:3]+=executed[:,None]*err[:3]-late[:,None]*delay*burned
        shifted[:,3:]+=burned-cmd+executed[:,None]*(cmd-base+err[3:6])
        extension=0.
        if instruments and k==split:
            delta,extension=protection.partial(active,executed)
            shifted+=delta
            estimate+=delta
        if filtered:
            # Telemetry reports whether the engine fired. Magnitude and
            # pointing errors remain unknown until the next observation.
            sent=wanted*(fired*executed/np.maximum(speed,1.e-16))[:,None]
            if instruments:sent=protection.telemetry(burned,sent)
            estimate[:,:3]+=executed[:,None]*err[:3]-late[:,None]*delay*sent
            estimate[:,3:]+=sent-cmd+executed[:,None]*(cmd-base+err[3:6])
            predicted=estimate@phi.T+model['drift'][k]
            q=max(.00015,norm(base)*(.00065 if norm(base)>.3 else .011))
            if instruments:q=protection.process(base)
            covariance=phi@(covariance+np.diag([0.]*3+[q*q]*3))@phi.T
            if protection and protection.aid:
                g=np.vstack([np.eye(3)*(.5*dt*dt),np.eye(3)*dt])
                covariance+=(protection.coast_variance if inertial else 1.e-16)*(g@g.T)
            covariance=.5*(covariance+covariance.T)
        halfway=shifted@mid[:3].T
        end=shifted@phi.T+model['drift'][k]
        # Unmodeled acceleration for this leg, independent between guidance fixes.
        acc=perturb.standard_normal((count,3))*(1.e-8 if case in ('disturbed','compound','combined_fast') else 1.e-9)
        if inertial:predicted+=inertial(k,acc,dt)@g.T
        halfway+=acc*(dt*dt/8)
        end[:,:3]+=acc*(dt*dt/2)
        end[:,3:]+=acc*dt
        local=np.stack([lengths(shifted[:,:3]),lengths(halfway),lengths(end[:,:3])],axis=1)
        excursion=np.max(local,axis=1)
        peak=np.where(active,np.maximum(peak,excursion),peak)
        actual=delivered*active
        if k<=split:tour+=actual
        else:keep+=actual
        mass_eq+=actual*VE/ve
        extra+=lengths(feedback)*active
        # Stop on control saturation or overlapping burns. No free state resets.
        def fail(bad,code):
            ids=active&bad
            stopped[ids]=k
            reason[ids]=code
            active[ids]=False
        if protection:fail(protection.failed,'propulsion')
        fail((duration*.5+extension+late*delay>dt)|(prior_end>model['t'][k]-.5*duration),'schedule')
        prior_end=model['t'][k]+.5*duration+late*delay+extension
        fail(lengths(feedback)>5.,'control')
        fail(~np.isfinite(excursion)|(excursion>250000),'envelope')
        fail((local>model['corridor'][k]).any(axis=1),'orbit' if k>=split else 'clearance')
        if filtered:predicted[~active]=0.
        state[:]=0
        state[active]=end[active]
    print(case,int(active.sum()),dict(zip(*np.unique(reason,return_counts=True))),
          np.round(np.percentile(tour[active],[5,50,95]),2) if active.any() else '-',
          np.round(np.percentile(keep[active],[5,50,95]),2) if active.any() else '-',
          np.mean(miss),np.unique(stopped,return_counts=True)[0][:5],flush=True)
    return dict(tour=tour,keep=keep,eq=mass_eq,miss=miss,retry=retry,peak=peak,feedback=extra,reason=reason,gate=stopped)
if __name__=='__main__':
    args=options()
    model=design(args.folder)
    for name in args.names[1:]:
        result=trial(args.folder,model,name,int(args.names[0]))
        np.savez(args.folder/('p15-result-'+name+'.npz'),**result)
