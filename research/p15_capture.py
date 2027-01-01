"""Nonlinear cross-check of a late insertion from an otherwise ideal P15 approach."""
import json
import numpy as np
from p15_dynamics import trajectory,step,station,orbit_model,mass_profile,VE,options
from p15_trials import design

def check(args):
    m=design(args.folder)
    b=orbit_model(args)
    t,y,dv,_=trajectory()
    tm,ym,vm,_,_=station(b,args.folder)
    et=t[-1]
    pre=y[-1].copy()
    pre[3:]-=dv[-1]/1000
    upgrade='recovery' in args.names
    force=1290 if upgrade else 890
    delay=np.array([0.,5.,10.,15.,30.,180.]) if upgrade else np.array([0.,5.,30.,180.])
    burn_file='p15-burn-1290.npz' if upgrade else 'p15-fine-890.npz'
    with np.load(args.folder/burn_file) as data:
        command=data['cmd'][-1]
        offset=data['adjusted'][-1,:6]
    cmd=command-(offset@m['guide'][m['split']].T)
    mass=mass_profile(dv)[-1]
    duration=mass*VE*(-np.expm1(-np.linalg.norm(cmd)/VE))/force
    start=et-.5*duration+delay
    states=step(b,np.full(len(delay),et),np.tile(pre,(len(delay),1)),start-et,.16)[:,:6]
    low=np.full(len(delay),np.inf)
    high=np.zeros(len(delay))
    h=duration/120
    for i in range(121):
        now=start+max(0,i-.5)*h
        out=step(b,now,states,h*(.5 if i in (0,120) else 1.),.16)
        low=np.minimum(low,out[:,49]-252.1)
        states=out[:,:6].copy()
        if i<120:
            inc=-VE*np.log1p(-h*force/(VE*mass-i*h*force))
            states[:,3:]+=inc*cmd/np.linalg.norm(cmd)/1000
    end=start+duration
    # Join the 5-minute sampling clock at 600 seconds past nominal arrival.
    assert np.all(end<et+600)
    states=step(b,end,states,et+600-end,.2)[:,:6]
    active=np.arange(len(delay))
    hours=np.full(len(delay),720.)
    upkeep=np.zeros(len(delay))
    for j in range(2,8640):
        if not len(active):break
        now=et+300*j
        if j%24==0:
            i=j//24
            target=ym[i].copy()
            target[3:]-=vm[i]/1000
            u=vm[i]-1000*(states[active]-target)@m['guide'][m['split']+i].T
            costs=np.linalg.norm(u,axis=1)
            limit=costs<=5
            hours[active[~limit]]=j/12
            active=active[limit]
            if not len(active):break
            states[active,3:]+=u[limit]/1000
            upkeep[active]+=costs[limit]
        out=step(b,np.full(len(active),now),states[active],300.,2.5)
        states[active]=out[:,:6]
        from integrated_fit import nb
        alt=np.linalg.norm(out[:,:3]-nb.state(602,now+300,699)[:3],axis=1)-252.1
        low[active]=np.minimum(low[active],np.minimum(alt,out[:,49]-252.1))
        high[active]=np.maximum(high[active],alt)
        ok=(low[active]>=10)&(high[active]<=1250)
        hours[active[~ok]]=(j+1)/12
        active=active[ok]
    rows=[dict(delay_s=d,hours=l,low_km=a,high_km=h,upkeep_ms=c) for d,l,a,h,c in zip(delay,hours,low,high,upkeep)]
    print(rows)
    target='recovery-capture.json' if upgrade else 'p15-capture.json'
    (args.folder/target).write_text(json.dumps(rows))
if __name__=='__main__':check(options())
