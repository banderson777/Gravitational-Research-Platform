"""Paired P15 recovery search. Extra requirements are hypotheses, not flight data."""
import numpy as np
from p15_trials import design,trial,VE,RCS
import json
from itertools import product
from contextlib import redirect_stdout
from io import StringIO
from p15_trials import ROOT
from pathlib import Path
import sys

class Protection:
    def __init__(self,model,n,seed,force=890,aid=3,trim=.9,delay=5,spare=1,
                 forced=False,burst=False,common=.01,blackout=False,loss_rate=.02):
        self.seed=seed
        self.force=force
        self.delay=delay
        self.trim=trim
        self.aid=aid
        self.spare=spare
        self.common=common
        self.switches,self.unavailable,self.fix_count,self.trim_cost=np.zeros((4,n))
        self.standby=np.full(n,spare,dtype=int)
        self.insertion=model['split']
        self.rand=np.random.default_rng(seed+4)
        self.gaps=np.random.default_rng(seed+7)
        self.sensors=np.random.default_rng(seed+5)
        self.imu=np.random.default_rng(seed+6)
        self.blackout=blackout
        self.loss_rate=loss_rate
        self.prev=np.zeros(n,bool)
        self.burst=burst
        # One possible permanent loss at a main burn. Forced insertion faults
        # are additional, so the spare may already be exhausted.
        main=np.flatnonzero(np.linalg.norm(model['cmd'],axis=1)>.3)
        self.loss=np.where(self.rand.random(n)<loss_rate,self.rand.choice(main,n),-1)
        self.forced=forced
        self.obs=np.array([aid]*3+[.001*aid]*3)
        self.extra_kg=30*max(0,spare-int(force==445))+(15 if aid else 0)+(5 if trim else 0)
    def observe(self,state,reading,predicted,L,blind,active):
        # Markov stress keeps long-run missing fraction at 5%, mean run 5 fixes.
        if self.burst:
            blind=self.gaps.random(len(active))<np.where(self.prev,.8,.05*.2/.95)
            self.prev=blind
        self.unavailable+=blind&active
        if self.aid:
            aux=state+self.sensors.standard_normal(state.shape)*self.obs
            self.fix_count+=blind&active&(not self.blackout)
            fused=(100*aux+self.aid**2*reading)/(100+self.aid**2)
            fused[blind]=aux[blind]
            if self.blackout:fused[blind]=predicted[blind]
            return predicted+(fused-predicted)@L.T
        estimate=predicted+(reading-predicted)@L.T
        estimate[blind]=predicted[blind]
        return estimate
    def ignition(self,k,active,large,outage):
        hard=((self.loss==k)|(self.forced and k==self.insertion))&large
        outage=outage|hard
        shared=self.rand.random(len(active))<self.common
        # Transient misfires may be restarted. Permanent losses require an
        # unused spare of equal thrust. Shared faults defeat either route.
        switch=outage&large&(self.standby>0)&~shared
        self.switches+=switch&active
        blocked=outage&(shared|(hard&(self.standby==0)))
        self.standby[hard&(self.standby>0)]-=1
        self.failed=blocked&hard
        return outage,blocked
    def steer(self,large,burned,sent,active):
        # In-burn thrust vector and cutoff feedback on noisy integrated
        # impulse. Limit the trim to 1% of impulse. Charge its full norm.
        speed=np.linalg.norm(sent,axis=1)
        measured=burned-sent+self.imu.standard_normal(sent.shape)*(.00015*speed[:,None])
        length=np.linalg.norm(measured,axis=1)
        gain=np.minimum(self.trim,.01*speed/np.maximum(length,1.e-16))*large
        cost=length*gain
        self.trim_cost+=cost*active
        return burned-gain[:,None]*measured,cost


SEARCH=20450402
HOLDOUT=20451028
GRID=[dict(force=a,spare=b,aid=c,trim=d,delay=e,forced=True,burst=True)
      for a,b,c,d,e in product((445,890,1290),(1,2),(3,10),(.75,.95),(5,15))]
REASONS=['complete','schedule','control','envelope','clearance','orbit','propulsion']

def simulate(f,m,params,seed,n):
    p=Protection(m,n,seed,**params)
    with redirect_stdout(StringIO()):
        r=trial(f,m,'compound',n,p)
    rows=np.column_stack([np.rint(1000*r[k]) for k in ('tour','keep','eq')]+[
        [REASONS.index(s) for s in r['reason']],r['gate'],r['miss'],r['retry'],
        p.switches,p.unavailable,p.fix_count,np.rint(1000*p.trim_cost)]).astype(int)
    tour,keep,eq,stop=rows.T[:4]
    covered=np.minimum(16400,keep)
    dv=VE*np.log(6610/(2690+p.extra_kg))
    margin=np.minimum(1497000-tour-keep+covered,
                      dv*1000-eq-(275000-covered)*VE/RCS-630000)/1000
    ok=(stop==0)&(margin>0)
    fifth=np.sort(margin[stop==0])
    tail=round(float(fifth[int(np.ceil(.05*len(fifth)))-1]),3) if len(fifth) else None
    result=dict(**{k:getattr(p,k) for k in ('force','spare','aid','trim','delay','forced','burst','common','blackout','loss_rate','extra_kg')},
                n=n,success=int(ok.sum()),p05=tail)
    return result,rows

def score(q):
    return (q['success'],q['p05'] if q['p05'] is not None else -1e9,-q['extra_kg'])

def search(f,m,i,workers):
    for j in range(i,len(GRID),workers):
        result,_=simulate(f,m,GRID[j],SEARCH,400)
        (f/f'recovery-grid-{j}.json').write_text(json.dumps(result))
        print(j,result['success'],result['p05'],flush=True)

def ranking(f):
    results=[json.loads((f/f'recovery-grid-{j}.json').read_text()) for j in range(len(GRID))]
    for q,config in zip(results,GRID):
        assert all(q[k]==v for k,v in config.items())
        q.update(blackout=False,loss_rate=.02)
    return sorted(results,key=score,reverse=True)


def cases(f):
    win=ranking(f)[0]
    base={k:win[k] for k in GRID[0]}
    return {
        'combined':dict(base,forced=False,burst=False),
        'clusters':dict(base,forced=False),
        'forced':base,
        'one_spare':dict(base,spare=1),
        'no_spare':dict(base,spare=0),
        'slow_swap':dict(base,delay=30),
        'no_trim':dict(base,trim=0),
        'no_aid':dict(base,aid=0),
        'shared':dict(base,common=.1),
        'coarse':dict(base,aid=30),
        'dark':dict(base,blackout=True),
        'original':dict(force=890,aid=0,trim=0,delay=30,spare=0,forced=False,burst=False,common=0,loss_rate=0)
    }

def validate(f,m,i,workers):
    for name,config in list(cases(f).items())[i::workers]:
        summary,rows=simulate(f,m,config,HOLDOUT,3000)
        (f/f'recovery-{name}.json').write_text(json.dumps([summary,rows.tolist()]))
        print(name,summary['success'],summary['p05'],flush=True)

def publish(f,m):
    summary={}
    samples={}
    stops={}
    for name,config in cases(f).items():
        q,rows=json.loads((f/f'recovery-{name}.json').read_text())
        assert all(q[k]==v for k,v in config.items())
        assert len(rows)==q['n']==3000
        summary[name]=q
        samples[name]=rows
        for row in rows:
            k=row[4]
            if row[3]:
                stops[k]=[str(m['events'][k]),round(float(m['t'][k]-m['t'][0])/86400,6)]
    replay=json.loads((f/'recovery-capture.json').read_text())
    assert summary['forced']['force']==1290
    data=dict(grid=ranking(f),replay=replay,cases=summary,rows=samples,reasons=REASONS,stops=stops,
              search_seed=SEARCH,validation_seed=HOLDOUT)
    (ROOT/'dist/p15-recovery-data.js').write_text('const P15RecoveryData='+
        json.dumps(data,separators=(',',':'),allow_nan=False)+
        ";\nif(typeof module==='object')module.exports=P15RecoveryData;\n")

if __name__=='__main__':
    f=Path(sys.argv[1])
    model=design(f)
    for task in (search,validate):
        task(f,model,0,1)
    publish(f,model)
