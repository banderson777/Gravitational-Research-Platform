"""P15 hardware sensitivity trials. All state updates after ground loss are
derived from projected position observations and orbital dynamics."""
from pathlib import Path
import sys
import json
import numpy as np
from p15_recovery import Protection, REASONS, ROOT, trial, design, VE, RCS
from p15_trials import nb

SEED=20460912

class Instruments(Protection):
    def __init__(self,f,m,n,days=30,laser='lola',pixel=.5,floor=30.,response=30,
                 spare=1,center=0.,seed=SEED,trim=.75,blind_camera=False,passes=1,imu_sigma=0,force=1290,shared=0.):
        super().__init__(m,n,seed,force=force,aid=1,trim=trim,delay=5,spare=spare)
        # Charge an additional assumed range payload at fixed wet mass.
        self.extra_kg+=20 if laser!='none' else 0
        self.passes=passes
        self.shared=shared
        self.backup=np.random.default_rng(seed+12)
        self.imu_sigma=imu_sigma
        self.accel=np.random.default_rng(seed+11)
        self.response=response
        self.laser=laser
        self.floor=floor
        self.pixel=pixel
        self.blind_camera=blind_camera
        with np.load(f/'flight-geometry.npz') as geom:self.g=dict(geom)
        assert np.allclose(self.g['t'],m['t'][:-1],atol=.001,rtol=0)
        self.day=(self.g['t']-self.g['t'][self.insertion])/86400.
        self.out=(self.day>=center-days/2)&(self.day<center+days/2)
        self.n=n
        self.map_bias=np.random.default_rng(seed+8).standard_normal((6,n,3))*floor
        self.noise=np.random.default_rng(seed+9)
        self.fault=np.random.default_rng(seed+10)
        self.mix=self.fault.integers(0,9,n)
        with np.load(f/f'flight-burn-{force}.npz') as b:self.b=dict(b)
        self.index=np.full(n,-1)
        self.camera=np.zeros(len(self.day),int)
        self.altimeter=np.zeros(len(self.day),bool)
        self.error=np.zeros((n,2))
        self.ranges={'none':(0,0),'ola':(.2,7.5),'lola':(20,70)}[laser]

    def process(self,base):
        dv=np.linalg.norm(base)
        residual=.003*(1-self.trim)+.00015
        if self.imu_sigma:return np.hypot(.00015,dv*self.imu_sigma)
        return max(.00015,dv*(residual if dv>.3 else .02))

    def telemetry(self,burned,sent):
        if not self.imu_sigma:return sent
        sigma=np.hypot(.00015,np.linalg.norm(sent,axis=1)*self.imu_sigma)
        return burned+self.accel.standard_normal(sent.shape)*sigma[:,None]*(np.linalg.norm(sent,axis=1)>0)[:,None]

    def measure(self,k,state,predicted,covariance,reading,blind):
        # Information filter. A bearing constrains only the two transverse
        # coordinates. A nadir range constrains only the radial coordinate.
        info=np.zeros((3,3))
        systematic=np.zeros((self.n,3))
        dist=self.g['distance'][k]
        visible=self.g['visible'][k] & (np.array(list(nb.RADII.values()))[:6]/dist>=12e-6)
        order=np.argsort(np.where(visible,dist,np.inf))[:2]
        for i in order:
            if not visible[i] or self.pixel==0 or (self.blind_camera and self.out[k]):continue
            r=self.g['unit'][k,i]
            sigma=np.hypot(6.e-6*self.pixel*dist[i]*1000,self.floor)
            w=(np.eye(3)-np.outer(r,r))/sigma**2
            info+=w
            systematic+=self.map_bias[i]@w
            self.camera[k]+=1
        if self.laser!="none" and self.ranges[0]<=self.g['alt'][k]<=self.ranges[1]:
            r=self.g['unit'][k,1]
            # Map registration dominates native altimeter precision.
            w=np.outer(r,r)/(self.floor**2+.1**2)
            info+=w
            systematic+=self.map_bias[1]@w
            self.altimeter[k]=True
        prior=np.linalg.inv(covariance)
        prior[:3,:3]+=info
        post=np.linalg.inv(prior)
        values,vectors=np.linalg.eigh(info)
        root=vectors*np.sqrt(np.maximum(values,0.))
        noise=self.noise.standard_normal((self.n,3))@root.T
        weighted=(state[:,:3]-predicted[:,:3])@info+systematic+noise
        estimate=predicted+weighted@post[:,:3].T
        if not self.out[k]:
            # Nominal covariance schedule outside blackout, with skipped
            # innovations for the additional independent 5% ground dropouts.
            gain=np.linalg.solve(post+np.diag([100.]*3+[.0001]*3),post.T).T
            update=(reading-estimate)@gain.T
            if k and self.passes:
                blind&=self.backup.random(self.n)<self.shared+(1-self.shared)*.05**(self.passes-1)
                update[blind]=0
            estimate+=update
            post=post-gain@post
        if k==self.insertion:
            self.error=np.column_stack([np.linalg.norm((estimate-state)[:,j:j+3],axis=1) for j in (0,3)])
        return estimate,.5*(post+post.T)

    def partial(self,active,executed):
        # One active engine loses a fraction of thrust after ignition.
        # A failed swap keeps both firing and extends the burn at lower thrust.
        applied=active&executed
        swap=(self.standby>0)&(self.fault.random(self.n)>=self.common)&(self.fault.random(self.n)>=.001)
        code=np.where(swap,self.response,999) if self.response else np.zeros(self.n)
        ids=self.mix*5+np.searchsorted([0,5,30,90,999],code)
        self.index[applied]=ids[applied]
        return self.b['diff'][ids]*applied[:,None],self.b['extension'][ids]*applied

def run(f,m,n,params,instrument_class=Instruments):
    p=instrument_class(f,m,n,**params)
    r=trial(f,m,'compound',n,p)
    rows=np.column_stack([np.rint(1000*r[k]) for k in ('tour','keep','eq')]+[
        [REASONS.index(x) for x in r['reason']],r['gate'],p.index,
        np.rint(p.error[:,0]*1000),np.rint(p.error[:,1]*1.e6)]).astype(int)
    tour,keep,eq,stop=rows.T[:4]
    covered=np.minimum(16400,keep)
    dv=VE*np.log(6610/(2690+p.extra_kg))
    margin=np.minimum(1497000-tour-keep+covered,dv*1000-eq-(275000-covered)*VE/RCS-630000)/1000
    good=(stop==0)&(margin>0)
    print('Pass',good.sum(),'reached burn',sum(p.index>=0),'mass',p.extra_kg,flush=True)
    return p,rows,int(good.sum())


CASES={
 'heritage':dict(force=445),
 'pair':{},
 'week':dict(days=7),
 'long':dict(days=60),
 'approach':dict(days=30,center=-1560),
 'healthy':dict(response=0),
 'fast':dict(response=5),
 'slow':dict(response=90),
 'no_spare':dict(spare=0),
 'optical':dict(laser='none'),
 'short':dict(laser='ola'),
 'range_only':dict(blind_camera=True),
 'imu':dict(imu_sigma=.00015),
 'precise':dict(pixel=.1,floor=3.,response=5,imu_sigma=.00015),
 'poor_map':dict(floor=300.),
 'duplicate':dict(passes=2,response=5),
 'triplicate':dict(passes=3,response=5),
 'supported':dict(passes=0),
 'supported_fast':dict(passes=0,response=5),
 'supported_heritage':dict(passes=0,response=5,force=445),
 'supported_optical':dict(passes=0,laser='none'),
 'supported_range':dict(passes=0,blind_camera=True),
 'supported_long':dict(passes=0,days=60,response=5),
 'nominal':dict(days=0,response=0),
 'dual30':dict(passes=2),
 'triple30':dict(passes=3),
 'correlated':dict(passes=2,response=5,shared=.1),
 'dual_long':dict(passes=2,days=60,response=5),
 'confirm':dict(passes=2,response=5,seed=20471028),
 'confirm_shared':dict(passes=2,response=5,seed=20471028,shared=.1)
}

def validate(f,m,start,workers):
    for name,config in list(CASES.items())[start::workers]:
        print(name,flush=True)
        p,rows,c=run(f,m,5000 if name.startswith('confirm') else 2000,config)
        np.savez(f/f'hardware-{name}.npz',samples=rows,count=c,config=json.dumps(config),
                 camera=p.camera,laser=p.altimeter,extra=p.extra_kg)


def publish(f,m):
    import inspect
    defaults={k:v.default for k,v in inspect.signature(Instruments).parameters.items()
              if v.default is not inspect.Parameter.empty}
    scenarios={}
    trials={}
    stops={}
    burns=[]
    for force in (445,1290):
        b=np.load(f/f'flight-burn-{force}.npz')
        for (onset,loss,delay),delta,extra,err in zip(b['grid'],b['diff'],b['extension'],b['error']):
            burns.append(dict(force_n=force,onset=onset,loss=loss,
                  recovery_s=float(delay) if delay<999 else None,extension_s=extra,
                  nominal_s=float(b['duration']),position_m=np.linalg.norm(delta[:3]),
                  velocity_ms=np.linalg.norm(delta[3:]),step_error_m=err))
    geom=np.load(f/'flight-geometry.npz')
    day=(geom['t']-geom['t'][m['split']])/86400.
    for name,config in CASES.items():
        d=np.load(f/f'hardware-{name}.npz')
        assert json.loads(str(d['config']))==config
        rows=d['samples']
        assert len(rows)==(5000 if name.startswith('confirm') else 2000)
        settings=dict(defaults,**config)
        out=(day>=settings['center']-settings['days']/2)&(day<settings['center']+settings['days']/2)
        assert max(rows[:,4])==len(day) or max(rows[:,4])>=np.flatnonzero(out)[-1]
        scenarios[name]=dict(settings,extra_kg=int(d['extra']),reference_passes=int(d['count']),
                gates=int(out.sum()),optical_gates=int((out&(d['camera']>0)).sum()),
                range_gates=int((out&d['laser']).sum()))
        for k in np.unique(rows[rows[:,3]>0,4]):
            stops[int(k)]=[str(m['events'][k]),round(float(day[k]),6)]
        trials[name]=rows.tolist()
    data=dict(cases=scenarios,trials=trials,stops=stops,burns=burns,reasons=REASONS,
              insertion=m['split'],seed=SEED)
    (ROOT/'dist/p15-technology-data.js').write_text('const P15TechnologyData='+
        json.dumps(data,separators=(',',':'),allow_nan=False)+
        ";\nif(typeof module==='object')module.exports=P15TechnologyData;\n")

if __name__=='__main__':
    f=Path(sys.argv[1])
    model=design(f)
    validate(f,model,0,1)
    publish(f,model)
