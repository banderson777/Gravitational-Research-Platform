"""Estimate requirements for replacing Earth updates with autonomous crosslinks."""
import json
from pathlib import Path
import sys
import numpy as np
from p15_technology import Instruments, run, ROOT, REASONS, design

SEARCH=20481126
TEST=20490517

class Autonomous(Instruments):
    def __init__(self,f,m,n,earth=1,links=4,max_mkm=5.,orbit_m=30.,common_m=30.,
                 range_m=1.,doppler_mm=.1,coast_bias=1.e-9,imu=True,
                 camera=True,days=30,loss=False,seed=SEARCH,drift_mm=0.,response=5,
                 floor=30.,blind_days=0.):
        super().__init__(f,m,n,seed=seed,days=days,passes=earth,response=response,
                         pixel=.5 if camera else 0.,floor=floor,imu_sigma=.00015 if imu else 0.)
        self.earth=earth
        self.enabled=imu
        self.dt=m['t'][:-1]-m['t'][0]
        # A single initialization at Saturn arrival. No ground measurements
        # or covariance reductions after k=0 in fully autonomous cases.
        if earth==0:self.out[1:]=True
        # Apply any Earth update last, preserving the pre-update uncertainty
        # for the radio measurements even if a ground pass is missed.
        self.ground=~self.out
        if links:self.out[1:]=True
        self.extra_kg+=(12 if links else 0)+(5 if imu else 0)
        self.links=links
        self.doppler=doppler_mm
        self.sr=range_m
        self.orbit=orbit_m
        self.frame_sigma=common_m
        self.drift=drift_mm*.001
        self.bias=coast_bias
        self.coast_variance=(.6e-8)**2+coast_bias**2+1.e-18 if imu else 1.e-16
        self.coast_rng=np.random.default_rng(seed+13)
        self.zero=self.coast_rng.standard_normal((n,3))
        self.radio=np.random.default_rng(seed+14)
        self.frame=np.random.default_rng(seed+15).standard_normal((4,n,3))
        self.dropout=np.random.default_rng(seed+16)
        self.link_failure=loss
        self.down=np.zeros(n,bool)
        with np.load(f/'p15-links.npz') as g:
            self.los=g['los'][:,:links]
            self.turn=g['turn'][:,:links]
            self.mask=g['visible'][:,:links]&(g['length'][:,:links]<=max_mkm*1.e6)
            assert np.array_equal(g['t'],m['t'][:-1])
        if blind_days:self.mask[abs(self.day)<blind_days/2]=False
        self.used=np.zeros(n,int)
        self.crossings=np.zeros(n,int)
        self.geometry=np.zeros(len(self.dt),int)
        self.rank=np.zeros(len(self.dt),int)

    def coast(self,k,acc,dt):
        # Split the same total disturbance into independent non-gravitational
        # and gravity-model terms of RMS 8 and 6 nm/s² per axis, respectively.
        if not self.enabled:return np.zeros_like(acc)
        measured=.64*acc+4.8e-9*self.coast_rng.standard_normal(acc.shape)
        rho=np.exp(-dt/86400.)
        self.zero=rho*self.zero+np.sqrt(1-rho*rho)*self.coast_rng.standard_normal(acc.shape)
        return measured+self.bias*self.zero+1.e-9*self.coast_rng.standard_normal(acc.shape)

    def measure(self,k,state,predicted,covariance,reading,blind):
        estimate,post=super().measure(k,state,predicted,covariance,reading,blind)
        idx=self.mask[k]
        if idx.any():
            # d(range rate)/d(position) is the rotation of the unit line
            # of sight. Independent relay solution errors enter the noise
            # matrix through the same Jacobian with opposite sign.
            u=self.los[k,idx]
            w=self.turn[k,idx]
            self.geometry[k]=len(u)
            self.rank[k]=np.linalg.matrix_rank(u)
            h=np.hstack([u,np.zeros_like(u)])
            if self.doppler:
                h=np.vstack([h,np.hstack([w,u])])
            v=np.r_[np.full(len(u),self.sr**2),np.full(len(u),(self.doppler*.001)**2)][:len(h)]
            sig=np.array([self.orbit]*3+[self.orbit/30000]*3)
            R=np.diag(v)+(h*sig**2)@h.T
            info=h.T@np.linalg.solve(R,h)
            # Common, time-correlated navigation frame error is not whitened
            # into independent link errors. A drifting solution is a stress test.
            phase=self.dt[k]/30000.
            a,b,c,d=self.frame
            offset=np.hstack([self.frame_sigma*(a+b*np.sin(phase)+c*np.cos(phase))/np.sqrt(2)+d*self.drift*self.dt[k],
                              self.frame_sigma*(b*np.cos(phase)-c*np.sin(phase))/(30000*np.sqrt(2))+d*self.drift])
            values,vectors=np.linalg.eigh(info)
            root=vectors*np.sqrt(np.maximum(values,0.))
            residual=(state-estimate-offset)@info+self.radio.standard_normal(state.shape)@root.T
            before=post
            post=np.linalg.inv(np.linalg.inv(post)+info)
            change=residual@post.T
            if self.link_failure:
                self.down=self.dropout.random(self.n)<np.where(self.down,.8,.05*.2/.95)
                change[self.down]=0
                post=.95*post+.05*before
            estimate+=change
            self.used+=~self.down
            self.crossings+=self.down
        if k and self.links and self.ground[k]:
            gain=np.linalg.solve(post+np.diag([100.]*3+[.0001]*3),post.T).T
            update=(reading-estimate)@gain.T
            update[blind]=0
            estimate+=update
            # Common covariance approximation averaged over ground availability.
            post=post-.95*gain@post
        if k==self.insertion:
            self.error=np.column_stack([np.linalg.norm((estimate-state)[:,j:j+3],axis=1) for j in (0,3)])
        return estimate,.5*(post+post.T)

CASES={
 'two':dict(earth=2,links=0,imu=False),
 'single':dict(links=0,imu=False),
 'inertial':dict(links=0),
 'local':dict(),
 'solo':dict(earth=0),
 'wide':dict(max_mkm=25),
 'auto':dict(earth=0,max_mkm=25),
 'range':dict(earth=0,max_mkm=25,doppler_mm=0),
 'few':dict(earth=0,links=2,max_mkm=25),
 'many':dict(earth=0,links=8,max_mkm=25),
 'no_imu':dict(earth=0,max_mkm=25,imu=False),
 'no_camera':dict(earth=0,max_mkm=25,camera=False),
 'coarse':dict(earth=0,max_mkm=25,orbit_m=300,common_m=300),
 'precise':dict(earth=0,max_mkm=25,orbit_m=3,common_m=3),
 'drift':dict(earth=0,max_mkm=25,drift_mm=.001),
 'black':dict(earth=0,max_mkm=25,blind_days=30),
 'intermittent':dict(earth=0,max_mkm=25,loss=True),
 'delayed':dict(earth=0,max_mkm=25,response=30),
 'compact':dict(links=2,max_mkm=25),
 'single_gap':dict(max_mkm=25,loss=True,days=60),
 'imu_bias':dict(earth=0,max_mkm=25,coast_bias=1.e-8),
 'no_relays':dict(earth=0,links=0),
 'shared':dict(earth=0,max_mkm=25,common_m=300),
 'noisy':dict(earth=0,max_mkm=25,range_m=10.,doppler_mm=1.),
 'mid':dict(earth=0,max_mkm=15),
 'edge':dict(earth=0,max_mkm=20),
 'reach':dict(earth=0,max_mkm=21),
 'unbounded':dict(earth=0,max_mkm=25,drift_mm=1.),
 'offset':dict(earth=0,max_mkm=25,common_m=3000),
 'reduced':dict(earth=0,max_mkm=25,links=1),
 'bridge':dict(earth=0,max_mkm=25,links=2,loss=True),
 'shortened':dict(earth=1,max_mkm=15),
 'test_zero':dict(earth=0,max_mkm=25,seed=TEST),
 'test_one':dict(max_mkm=25,seed=TEST),
 'test_two':dict(earth=2,links=0,imu=False,seed=TEST),
 'test_loss':dict(earth=0,max_mkm=25,loss=True,seed=TEST),
 'test_backup':dict(max_mkm=25,loss=True,days=60,seed=TEST),
 'test_near':dict(max_mkm=5,loss=True,days=60,seed=TEST)
}

def validate(f,m,start,workers):
    for name,config in list(CASES.items())[start::workers]:
        print(name,flush=True)
        n=5000 if config.get('seed')==TEST else 2000
        p,rows,c=run(f,m,n,config,Autonomous)
        np.savez(f/f'nav-{name}.npz',samples=rows,count=c,config=json.dumps(config),
                 extra=p.extra_kg,used=p.used)


def publish(f,m):
    import inspect
    defaults={k:v.default for k,v in inspect.signature(Autonomous).parameters.items()
              if v.default is not inspect.Parameter.empty}
    scenarios={}
    trials={}
    stops={}
    with np.load(f/'p15-links.npz') as g:
        t=(g['t']-g['t'][0])/86400.
        # Signed km encode obstruction by Saturn, rings or moons.
        paths=np.column_stack([np.rint(t*86400),np.rint(g['length'])*np.where(g['visible'],1,-1)]).astype(int)
        for name,config in CASES.items():
            d=np.load(f/f'nav-{name}.npz')
            assert json.loads(str(d['config']))==config
            rows=d['samples']
            q=dict(defaults,**config)
            n=q['links']
            assert len(rows)==(5000 if q['seed']==TEST else 2000)
            mask=g['visible'][:,:n]&(g['length'][:,:n]<=q['max_mkm']*1e6)
            if q['blind_days']:mask[abs(t-t[m['split']])<q['blind_days']/2]=False
            counts=mask.sum(axis=1)
            gap=np.diff(np.r_[t[0],t[counts>0],t[-1]]).max()
            scenarios[name]=dict(q,extra_kg=int(d['extra']),reference_passes=int(d['count']),
               usable=int((counts>0).sum()),three=int((counts>=3).sum()),longest_days=float(gap))
            for k in np.unique(rows[rows[:,3]>0,4]):
                stops[int(k)]=[str(m['events'][k]),round(float(t[k]-t[m['split']]),6)]
            trials[name]=rows.tolist()
        relays=[dict(relay=i+1,radius_km=r,inclination_deg=inc,node_deg=node,latitude_argument_deg=arg,
                     epoch_tdb_s=float(g['t'][0]),min_clearance_km=float(g['clearance'][i].min()))
                for i,(r,inc,node,arg) in enumerate(g['orbit'])]
    data=dict(cases=scenarios,trials=trials,stops=stops,reasons=REASONS,paths=paths.tolist(),
              insertion=m['split'],relays=relays)
    (ROOT/'dist/p15-autonomy-data.js').write_text('const P15AutonomyData='+
        json.dumps(data,separators=(',',':'),allow_nan=False)+
        ";\nif(typeof module==='object')module.exports=P15AutonomyData;\n")

if __name__=='__main__':
    f=Path(sys.argv[1])
    model=design(f)
    validate(f,model,0,1)
    publish(f,model)
