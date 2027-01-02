"""P15 dual-link loss and oscillator holdover trials. Run from the prepared relay workspace."""
import inspect
import json
import sys
from pathlib import Path

import numpy as np

from p15_relays import Network, C, T, ROOT, REASONS, run, design

SEED=20510721
CASES={
    'warm':{}, 'shared':dict(common=.1), 'radio':dict(backup=False),
    'late':dict(cold=True), 'early':dict(center=-1560.), 'arrival':dict(center=0.),
    'poor':dict(rate=3.e-12), 'noimu':dict(imu=False),
    'all':dict(common=1.), 'ideal':dict(optical_loss=0.),
    'reach':dict(reach=5.), 'heavy':dict(payload=35),
    'one':dict(common=.01), 'two':dict(common=.02), 'five':dict(common=.05),
    'narrow':dict(aperture=2.),
}

class Dual(Network):
    def __init__(self,f,m,n,backup=True,common=0.,cold=False,center=None,rate=3.e-15,
                 imu=True,optical_loss=.05,reach=25.,payload=15,seed=SEED,aperture=20.):
        super().__init__(f,m,n,seed=seed,imu=imu)
        assert self.mask.any(1).all() and self.common==.01
        self.extra_kg+=payload if backup else 0
        self.backup_link=backup
        self.link_common=common
        self.cold=cold
        self.optical_loss=optical_loss
        self.window=np.zeros(len(self.dt),bool) if center is None else abs(self.day-center)<15
        with np.load(f/'p15-links.npz') as g:
            # A hot backup duplicates the complete scheduled radio bundle.
            self.in_reach=np.where(self.mask,g['length'][:,:4],0.).max(1)<=reach*1.e6
        self.opt_rng=np.random.default_rng(seed+21)
        self.link_common_rng=np.random.default_rng(seed+22)
        self.sync_rng=np.random.default_rng(seed+23)
        self.laser_down,self.link_shared,self.scan=np.zeros((3,n),bool)
        self.phase,self.freq,self.last,self.longest,self.peak=np.zeros((5,n))
        self.ends=m['t'][1:]-m['t'][0]
        self.aperture=aperture
        self.rate=rate
        self.observing=np.ones(n,bool)
        self.counts=np.zeros((n,5),int)
        self.timeline=[]

    def measure(self,k,state,predicted,covariance,reading,blind):
        # Poison the unused ground reading. A terrestrial update would break the trial.
        assert self.out[k] and not self.ground[k]
        return super().measure(k,state,predicted,covariance,np.full_like(reading,np.nan),blind)

    def paths(self,k):
        # Loss blocks persist with probability .8 per fix. Common cause is
        # assigned once per radio episode and persists until that episode ends.
        old=self.down
        self.down=self.dropout.random(self.n)<np.where(old,.8,.05*.2/.95)
        start=self.down&~old
        self.link_shared=self.down&np.where(start,self.link_common_rng.random(self.n)<self.link_common,self.link_shared)
        p=self.optical_loss
        self.laser_down=self.opt_rng.random(self.n)<np.where(self.laser_down,.8,p*.2/(1-p))
        radio=~self.down & ~self.window[k]
        optical=(self.down & ~self.laser_down & ~self.link_shared & ~(start & self.cold)
                 & self.in_reach[k] & self.backup_link & ~self.window[k])
        return radio,optical,self.link_shared & ~self.window[k]

    def receive(self,k,ref):
        radio,optical,blocked=self.paths(k)
        contact=radio|optical
        # Coarse network-time acquisition only. A two-way time tag estimates
        # common phase and slope after lock. No resetting one-way range errors.
        phase=ref[:,6::8].mean(1)/C
        freq=ref[:,7::8].mean(1)/(C*T)
        age=self.dt[k]-self.last
        offset=abs(phase-self.phase-self.freq*age)*1.e9
        lost=contact & ~self.scan & (offset>self.aperture)
        received=contact & ~lost
        self.scan=(self.scan|lost)&~received
        noise=self.sync_rng.standard_normal((2,self.n))
        self.phase=np.where(received,phase+1.e-9*noise[0],self.phase)
        self.freq=np.where(received,freq+self.rate*noise[1],self.freq)
        self.last[received]=self.dt[k]
        active=self.observing
        self.peak=np.maximum(self.peak,np.where(active,offset,0.))
        # Include time through the following coast for a missed update.
        end=self.ends[k]
        self.longest=np.maximum(self.longest,np.where(active&~received,end-self.last,0.))
        obs=np.column_stack((radio&received,optical&received,~contact,lost,blocked))
        self.counts+=obs*active[:,None]
        self.timeline.append([round(self.day[k],7),int(active.sum()),*map(int,obs[active].sum(0))])
        return received

N=3000
def validate(f,m,i,workers):
    for name,params in list(CASES.items())[i::workers]:
        print(name,flush=True)
        p,rows,count=run(f,m,N,params,Dual)
        assert p.common==.01 and np.isfinite(rows).all() and np.isfinite(p.peak).all()
        assert np.array_equal(p.counts[:,:4].sum(1),np.minimum(rows[:,4]+1,len(p.dt)))
        extra=np.column_stack((p.counts,np.rint(p.longest),np.rint(p.peak*1000))).astype(np.int64)
        print(name,count,'95%',np.percentile(extra,95,axis=0),flush=True)
        np.savez(f/f'holdover-link-{name}.npz',rows=rows,count=count,config=json.dumps(params),
                 timeline=p.timeline,extra=p.extra_kg,stats=extra)


def publish(f,m):
    defaults={k:v.default for k,v in inspect.signature(Dual).parameters.items()
              if v.default is not inspect.Parameter.empty}
    scenarios,trials,stops,history={},{},{},{}
    for name,params in CASES.items():
        with np.load(f/f'holdover-link-{name}.npz') as d:
            assert json.loads(str(d['config']))==params
            stats,rows,trace=d['stats'],d['rows'],d['timeline']
            assert len(rows)==N and np.isfinite(trace).all()
            np.testing.assert_array_equal(stats[:,:5].sum(0),trace[:,2:].sum(0))
            timeline=trace[:,1:].astype(int)
            assert np.array_equal(timeline[:,0],timeline[:,1:5].sum(1))
            trials[name]=np.column_stack((rows,stats)).tolist()
            history[name]=timeline.tolist()
            scenarios[name]=dict(defaults,**params)
            scenarios[name]['frequency_sigma']=scenarios[name].pop('rate')
            scenarios[name].update(force=1290,response=5,earth=0,links=4,
                extra_kg=int(d['extra']),reference_passes=int(d['count']))
            for k in np.unique(rows[rows[:,3]>0,4]):
                stops[int(k)]=[str(m['events'][k]),round(float(m['t'][k]-m['t'][m['split']])/86400,6)]
    archive=dict(cases=scenarios,trials=trials,stops=stops,reasons=REASONS,history=history,
                 insertion=m['split'],days=np.round((m['t'][:-1]-m['t'][m['split']])/86400,7).tolist())
    (ROOT/'dist/p15-holdover-data.js').write_text('const P15HoldoverData='+
        json.dumps(archive,separators=(',',':'),allow_nan=False)+
        ";\nif(typeof module==='object')module.exports=P15HoldoverData;\n")

if __name__=='__main__':
    folder=Path(sys.argv[1])
    model=design(folder)
    validate(folder,model,0,1)
    publish(folder,model)
