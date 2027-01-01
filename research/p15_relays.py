"""Four-relay orbit and time filter with no terrestrial measurements."""
import json
import inspect
import sys
from pathlib import Path
import numpy as np
from p15_relay_geometry import PAIRS
from p15_autonomy import Autonomous
from p15_technology import Instruments, run, REASONS, ROOT, design

C=299792458.
T=10000.  # velocity and clock rate state scaling in seconds
I=np.eye(32)
SEARCH=20500415
VALIDATE=20501209

def block(i):
    return slice(8*i,8*i+8)

def root(q):
    # Scale before factoring to preserve the weak clock modes.
    scale=np.sqrt(np.maximum(np.diag(q),1.e-30))
    v,u=np.linalg.eigh((q+q.T)*.5/np.outer(scale,scale))
    if v.min() < -1.e-6:raise ValueError('Indefinite process covariance')
    return (scale[:,None]*u)*np.sqrt(np.maximum(v,0))

def filter_steps(g,pixel,mutual,clock,accel,spacing,noise,days_off,arrival):
    # States are true minus estimated. Each clock is referenced to the
    # mission spacecraft, so its oscillator contributes to all four states.
    scale=np.array([1.]*3+[T]*3)
    iv=np.tile([2000.]*3+[.01*T]*3+[0.,0.],4)
    phase=np.arange(6,32,8)
    freq=phase+1
    cc=np.eye(4)+1
    pp=np.diag(iv**2)
    pp[np.ix_(phase,phase)]=cc*(C*1e-9)**2
    pp[np.ix_(freq,freq)]=cc*(T*C*3e-15*clock)**2
    # Accumulate a Gaussian transition between mission decision gates.
    A=np.zeros_like(I)
    B=np.zeros((32,18))
    W=pp.copy()
    gate=0
    pair_count=images=0
    last=-np.inf
    for j,t in enumerate(g['t']):
        if j:
            dt=t-g['t'][j-1]
            F=I.copy()
            Q=np.zeros_like(F)
            v=np.vstack([.5*dt**2*np.eye(3),T*dt*np.eye(3)])*accel
            for i in range(4):
                sl=slice(i*8,i*8+6)
                F[sl,sl]=g['phi'][j-1,i]*scale[:,None]/scale
                Q[sl,sl]=v@v.T
            F[phase,freq]=dt/T
            # White FM plus frequency random walk after nominal relativistic
            # compensation. Clock factor scales amplitude, not variance.
            a=(C*clock*1.5e-13)**2
            b=(C*clock*3.e-16)**2/86400
            Q[np.ix_(phase,phase)]=cc*(a*dt+b*dt**3/3)
            Q[np.ix_(phase,freq)]=Q[np.ix_(freq,phase)]=cc*b*dt**2*T/2
            Q[np.ix_(freq,freq)]=cc*b*dt*T**2
            A=F@A
            B=F@B
            W=F@W@F.T+Q
            pp=F@pp@F.T+Q
        if (t-last>=spacing*3600-1.e-4 and abs(t-arrival)>=days_off*43200):
            last=t
            h=[]
            e=[]
            if mutual:
                for k,(a,b) in enumerate(PAIRS):
                    if not g['active'][j,k]:continue
                    u,w=g['u'][j,k],g['turn'][j,k]
                    H=np.zeros((4,32))
                    H[:,block(a)]=np.array([np.r_[u,0.,0.,0.,0.,0.],
                        np.r_[T*w,u,0.,0.],np.eye(8)[6],np.eye(8)[7]])
                    H[:,block(b)]=-H[:,block(a)]
                    # Reciprocal code and rate sum/difference channels.
                    h.extend(H/np.array([noise,T*noise*.0001,noise,T*noise*.0001])[:,None])
                    e.extend(np.zeros((4,18)))
                    pair_count+=1
            if pixel:
                for i in range(4):
                    for k in np.flatnonzero(g['view'][j,i]):
                        u=g['ray'][j,i,k]
                        sigma=6.e-6*pixel*g['dist'][j,i,k]*1000
                        proj=(np.eye(3)-np.outer(u,u))/sigma
                        H=np.zeros((3,32))
                        H[:,8*i:8*i+3]=proj
                        E=np.zeros((3,18))
                        E[:,3*k:3*k+3]=proj
                        h.extend(H)
                        e.extend(E)
                        images+=1
            if h:
                H=np.array(h)
                # Equivalent whitened information update, Joseph covariance.
                J=H.T@H
                M=np.linalg.solve(I+pp@J,I)
                K=M@pp@H.T
                N=K@K.T
                pp=M@pp@M.T+N
                pp=.5*(pp+pp.T)
                W=M@W@M.T+N
                A=M@A
                B=M@B-K@np.array(e)
        if j==g['gates'][gate]:
            yield A,B,root(W),pp,images,pair_count
            A=I.copy()
            B=np.zeros_like(B)
            W=np.zeros_like(W)
            gate+=1

def prepare(f,name,params):
    with np.load(f/'relay-geometry.npz') as data:g=dict(data)
    with np.load(f/'p15-month.npz') as d:arrival=d['t'][0]
    steps=list(filter_steps(g,**params,arrival=arrival))
    A,B,L,P,images,pairs=map(np.stack,zip(*steps))
    # The accumulated maps must reproduce the actual Kalman covariance.
    q=np.zeros_like(I)
    discrepancy=0.
    for a,l,p in zip(A,L,P):
        q=a@q@a.T+l@l.T
        discrepancy=max(discrepancy,np.linalg.norm(p-q)/max(1,np.linalg.norm(p)))
    assert discrepancy<1.e-5,discrepancy
    print(name,'covariance mismatch',discrepancy,'images',images[-1],'pairs',pairs[-1],flush=True)
    np.savez(f/f'estimator-{name}.npz',A=A,B=B,L=L,P=P,images=images,pairs=pairs,
             check=discrepancy,params=json.dumps(params))

DEFAULTS=dict(pixel=.1,mutual=True,clock=1.,accel=1.e-9,spacing=0.,noise=1.,days_off=0.)
VARIANTS={
 'base':{},'optical':dict(mutual=False),'radio':dict(pixel=0.),
 'fine':dict(pixel=.01),'coarse':dict(pixel=.5),
 'daily':dict(spacing=24.),'weak':dict(clock=1000.),
 'disturbed':dict(accel=1.e-8),'interruption':dict(days_off=30.),
 'noisy':dict(noise=10.),'fastclock':dict(clock=.1)
}

def setup_filters(f,start,workers):
    for key in list(VARIANTS)[start::workers]:
        prepare(f,key,dict(DEFAULTS,**VARIANTS[key]))

class Network(Autonomous):
    def __init__(self,f,m,n,profile='base',two_way=False,link_loss=False,seed=SEARCH,
                 map_m=30.,limit=25.,start_m=100.,imu=True,switch=5,clock_drift=0.,independent=False):
        super().__init__(f,m,n,earth=0,max_mkm=limit,loss=link_loss,seed=seed,
                         floor=map_m,imu=imu,response=switch)
        self.out[:]=True
        self.ground[:]=False
        self.prior=np.array([start_m]*3+[.01]*3)
        self.twoway=two_way
        self.per_path=np.zeros((n,4),bool) if independent else None
        self.profile=profile
        self.clock_drift=clock_drift*1.e-16*C/86400
        self.random_drift=np.random.default_rng(seed+19).standard_normal(n)
        self.rf=np.random.default_rng(seed+17)
        self.ref_rng=np.random.default_rng(seed+18)
        with np.load(f/f'estimator-{profile}.npz') as d:
            self.filters={k:d[k] for k in ('A','B','L','P','images','pairs')}
            self.check=float(d['check'])
            assert json.loads(str(d['params']))==dict(DEFAULTS,**VARIANTS[profile])
        self.errors=np.zeros((n,32))
        self.maps=self.map_bias.transpose(1,0,2).reshape(n,18)
        self.history=[]
        self.next_report=0.
        self.report_gate=m['split']
        self.ref_at_burn=np.full((n,3),-1.)
        self.used_count=0
        self.extra_kg+=10  # mission clock package, relay launches excluded

    def initialize(self):
        return (np.random.default_rng(self.seed+20).standard_normal((self.n,6))*self.prior,
                np.diag(self.prior**2))

    def measure(self,k,state,predicted,covariance,reading,blind):
        # The prior has no operational Earth fix, including the first gate.
        assert self.out[k]
        estimate,post=Instruments.measure(self,k,state,predicted,covariance,reading,blind)
        d=self.filters
        self.errors=self.errors@d['A'][k].T+self.maps@d['B'][k].T+self.ref_rng.standard_normal(self.errors.shape)@d['L'][k].T
        ref=self.errors
        if self.clock_drift:
            # An unmodeled common rate ramp is invisible to peer time transfer.
            ref=self.errors.copy()
            ref[:,6::8]+=self.random_drift[:,None]*(.5*self.dt[k]**2*self.clock_drift)
            ref[:,7::8]+=self.random_drift[:,None]*(self.dt[k]*T*self.clock_drift)
        if self.dt[k]>=self.next_report or k in (self.report_gate,len(self.day)-1):
            if self.dt[k]>=self.next_report:self.next_report+=30*86400
            z=ref.reshape(-1,4,8)
            err=np.column_stack([np.sqrt((z[:,:,:3]**2).sum(2).mean(1)),
                                 np.sqrt((z[:,:,3:6]**2).sum(2).mean(1))*1000/T,
                                 np.sqrt((z[:,:,6]**2).mean(1))*1e9/C])
            if k==self.report_gate:self.ref_at_burn=err
            self.history.append(dict(gate=k,day=self.dt[k]/86400,images=int(d['images'][k]),
                pairs=int(d['pairs'][k]),position95_m=np.percentile(err[:,0],95),
                velocity95_mm_s=np.percentile(err[:,1],95),time95_ns=np.percentile(err[:,2],95),
                relative95_ns=np.percentile(z[:,:,6].std(axis=1)*1e9/C,95)))
        sel=np.flatnonzero(self.mask[k])
        if len(sel):
            self.used_count+=1
            # Reference errors and their cross-covariances enter the same
            # one-way range and Doppler innovation. A two-way control removes
            # clock terms but keeps orbit errors, geometry and receiver noise.
            u,w=self.los[k,sel],self.turn[k,sel]
            l=len(sel)
            h=np.vstack([np.hstack([u,np.zeros_like(u)]),np.hstack([T*w,u])])
            J=np.zeros((2*l,32))
            for j,i in enumerate(sel):
                J[j,8*i:8*i+3]=u[j]
                J[l+j,8*i:8*i+6]=h[l+j]
                if not self.twoway:
                    J[j,8*i+6]=-1.
                    J[l+j,8*i+7]=-1.
            R=np.eye(2*l)+J@d['P'][k]@J.T
            gain=np.linalg.solve(h@post@h.T+R,h@post).T
            residual=(state-estimate)@h.T-ref@J.T+self.rf.standard_normal((self.n,2*l))
            change=residual@gain.T
            M=np.eye(6)-gain@h
            updated=M@post@M.T+gain@R@gain.T
            if self.per_path is not None:
                self.per_path=self.dropout.random(self.per_path.shape)<np.where(self.per_path,.8,.05*.2/.95)
                # Group vehicles by available links, retaining the full
                # correlation within each observed subset. Average posterior
                # covariance as in the shared outage experiment.
                codes=self.per_path[:,sel]@(1<<np.arange(l))
                mixed=np.zeros_like(post)
                for code in np.unique(codes):
                    ix=codes==code
                    if code==0:
                        mixed+=ix.mean()*updated
                        continue
                    keep=np.tile((code&(1<<np.arange(l)))==0,2)
                    if not keep.any():
                        change[ix]=0.
                        mixed+=ix.mean()*post
                        continue
                    hk=h[keep]
                    rk=R[np.ix_(keep,keep)]
                    gain_k=np.linalg.solve(hk@post@hk.T+rk,hk@post).T
                    change[ix]=residual[ix][:,keep]@gain_k.T
                    m_k=np.eye(6)-gain_k@hk
                    mixed+=ix.mean()*(m_k@post@m_k.T+gain_k@rk@gain_k.T)
                updated=mixed
            if hasattr(self,'receive'):
                received=self.receive(k,ref)
                change[~received]=0.
                fraction=received.mean()
                updated=fraction*updated+(1-fraction)*post
            elif self.link_failure:
                self.down=self.dropout.random(self.n)<np.where(self.down,.8,.05*.2/.95)
                change[self.down]=0
                updated=.95*updated+.05*post
            estimate+=change
            post=updated
        if k==self.insertion:
            self.error=np.column_stack([np.linalg.norm((estimate-state)[:,j:j+3],axis=1) for j in (0,3)])
        return estimate,.5*(post+post.T)

CASES={
 'base':{}, 'optical':dict(profile='optical'), 'radio':dict(profile='radio'),
 'coarse':dict(profile='coarse'), 'fine':dict(profile='fine'),
 'daily':dict(profile='daily'), 'disturbed':dict(profile='disturbed'),
 'noisy':dict(profile='noisy'), 'map':dict(map_m=300.),
 'free':dict(clock_drift=3.), 'weak':dict(profile='weak'),
 'fast':dict(profile='fastclock'), 'twoway':dict(two_way=True),
 'pause':dict(profile='interruption'), 'near':dict(limit=5.),
 'slow':dict(switch=30),
 'check':dict(seed=VALIDATE),
 'gaps':dict(seed=VALIDATE,link_loss=True),
 'drift':dict(seed=VALIDATE,clock_drift=3.),
 'return':dict(seed=VALIDATE,two_way=True,clock_drift=3.),
 'separate':dict(seed=VALIDATE,independent=True)
}

def validate(f,m,i,workers):
    for name,params in list(CASES.items())[i::workers]:
        n=4000 if params.get('seed')==VALIDATE else 1200
        print(name,flush=True)
        p,rows,count=run(f,m,n,params,Network)
        assert p.ground.sum()==0 and p.out.all()
        np.savez(f/f'relay-run-{name}.npz',rows=rows,count=count,config=json.dumps(params),
                 history=json.dumps(p.history),extra=p.extra_kg,check=p.check,refs=p.ref_at_burn)


def publish(f,m):
    defaults={k:v.default for k,v in inspect.signature(Network).parameters.items()
              if v.default is not inspect.Parameter.empty}
    history={}
    trials={}
    scenarios={}
    stops={}
    with np.load(f/'relay-geometry.npz') as geom:
        timeline=geom['t']
        assert np.array_equal(timeline[geom['gates']],m['t'][:-1])
        schedule=[]
        last=-np.inf
        for t in timeline:
            daily=t-last>=86400-1.e-4
            if daily:last=t
            schedule.append([daily,abs(t-m['t'][m['split']])>=15*86400])
        observations=np.column_stack((np.rint(timeline-timeline[0]),geom['active'].sum(axis=1),
                      geom['view'].sum(axis=(1,2)),schedule)).astype(int)
    for name,params in CASES.items():
        q=dict(defaults,**params)
        q.update(DEFAULTS,**VARIANTS[q['profile']])
        with np.load(f/f'relay-run-{name}.npz') as data:
            assert json.loads(str(data['config']))==params
            rows=data['rows']
            assert len(rows)==(4000 if q['seed']==VALIDATE else 1200)
            samples=json.loads(str(data['history']))
            history[name]=[{key:round(v,7) for key,v in row.items()} for row in samples]
            at=next((r for r in samples if r['gate']==m['split']),None)
            # Per-trial relay errors at the common insertion epoch, even for
            # craft that stopped earlier. Never substitute a missing epoch.
            ref=data['refs']
            assert (at is None)==bool((ref<0).all())
            encoded=np.rint(ref*np.array([1000.,1000.,1000.])).astype(np.int64)
            trials[name]=np.column_stack((rows,encoded)).tolist()
            scenarios[name]=dict(q,force=1290,response=q['switch'],earth=0,links=4,
                extra_kg=int(data['extra']),reference_passes=int(data['count']),
                covariance_discrepancy=float(data['check']),relay_position95_m=at and at['position95_m'],
                relay_velocity95_mm_s=at and at['velocity95_mm_s'],clock95_ns=at and at['time95_ns'],
                relative95_ns=at and at['relative95_ns'])
            for k in np.unique(rows[rows[:,3]>0,4]):
                stops[int(k)]=[str(m['events'][k]),round(float(m['t'][k]-m['t'][m['split']])/86400,6)]
    archive=dict(cases=scenarios,trials=trials,stops=stops,reasons=REASONS,history=history,
                 insertion=m['split'],observations=observations.tolist())
    (ROOT/'dist/p15-relays-data.js').write_text('const P15RelayData='+
        json.dumps(archive,separators=(',',':'),allow_nan=False)+
        ";\nif(typeof module==='object')module.exports=P15RelayData;\n")

def verify_no_ground(f,model):
    class NoGround(Network):
        def measure(self,k,state,predicted,covariance,reading,blind):
            assert self.out[k] and not self.ground[k]
            return super().measure(k,state,predicted,covariance,np.full_like(reading,np.nan),~blind)
    p,rows,_=run(f,model,1200,{},NoGround)
    with np.load(f/'relay-run-base.npz') as baseline:
        np.testing.assert_array_equal(rows,baseline['rows'])
        np.testing.assert_array_equal(p.ref_at_burn,baseline['refs'])

if __name__=='__main__':
    folder=Path(sys.argv[1])
    model=design(folder)
    setup_filters(folder,0,1)
    validate(folder,model,0,1)
    verify_no_ground(folder,model)
    publish(folder,model)
