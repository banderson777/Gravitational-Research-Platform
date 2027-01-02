"""Matched P15 fault containment search and independent replay."""
from pathlib import Path
from itertools import product
import json
import sys
import numpy as np
from p15_holdover import Dual, ROOT, REASONS, run, design

TRAIN,TEST=20520313,20521028
GRID={f's{i:02d}':q for i,q in enumerate(product((60,240),(6,24),(.90,.99),(1,9,25)))}
BASE=(0,0,0.,1)

class Protected(Dual):
    def __init__(self,f,m,n,config,seed,center=-1560.,persistent=False):
        super().__init__(f,m,n,common=.10,center=center,seed=seed)
        self.wh,self.speed,self.coverage,self.frames=config
        self.persistent=persistent
        self.extra_kg+=equipment(config)
        self.isolation_rng=np.random.default_rng(seed+24)
        self.energy=np.full(n,float(self.wh))
        self.bus_off=np.zeros(n,bool)
        self.fix_time=np.full(n,np.inf)
        self.diagnostics=np.zeros((n,5),int)
        self.log=[]

    def measure(self,k,*args,**kw):
        # Local navigation camera on the flight computer bus, independent of
        # relay reception. Stack registered exposures only in the forced gap.
        self.pixel=.5/np.sqrt(self.frames) if self.window[k] else .5
        return super().measure(k,*args,**kw)

    def paths(self,k):
        old=self.down
        radio,optical,blocked=super().paths(k)
        onset=self.down & ~old
        trigger=self.link_shared & onset
        cause,detect,point=self.isolation_rng.random((3,self.n))
        # Shared bus, pointing reference or terminal controller. Only the
        # first cause requires reserve energy through the end of the block.
        power=self.link_shared & np.where(onset,cause<.4,self.bus_off)
        if k:
            charge=(self.dt[k]-self.dt[k-1])*15/3600
            self.energy=np.minimum(self.wh,self.energy+charge*(~self.bus_off))
        self.bus_off=power
        # Angular error is Rayleigh (100 urad per axis), search time is
        # proportional to scanned area. Isolation and reset times in seconds.
        radius2=-2*100**2*np.log1p(-point)
        delay=np.where(cause<.4,180.,np.where(cause<.8,60.,480.))
        delay+=np.pi*radius2/max(1,self.speed)
        repairable=(detect<self.coverage)&(self.speed>0)&(not self.persistent)
        self.fix_time=np.where(onset,np.where(repairable,self.dt[k]+delay,np.inf),self.fix_time)
        # Do not credit recovery at fault onset, during a forced blackout,
        # during independent optical loss or without a full contact's energy.
        ready=blocked & (self.dt[k]>=self.fix_time) & ~self.laser_down & self.in_reach[k]
        denied=ready & power & (self.energy<15)
        restored=ready & ~denied
        discharge=power & restored
        self.energy-=15*discharge
        assert not np.any(self.energy<0)
        events=np.column_stack([onset,trigger,restored,discharge,denied]) & self.observing[:,None]
        self.diagnostics+=events
        self.log.append(events.sum(0))
        return radio,optical|restored,blocked & ~restored

def equipment(q):
    wh,speed,coverage,frames=q
    return ((0 if not wh else 4+wh//60)+(0 if not speed else 2 if speed==6 else 5)
            +(0 if not coverage else 2 if coverage==.90 else 4)+(2 if frames>1 else 0))

def simulate(f,m,name,q,n,seed,center=-1560.,persistent=False):
    params=dict(config=q,seed=seed,center=center,persistent=persistent)
    p,rows,count=run(f,m,n,params,Protected)
    assert p.common==.01 and p.link_common==.1 and p.out.all() and not p.ground.any()
    assert np.array_equal(p.counts[:,:4].sum(1),np.minimum(rows[:,4]+1,len(p.dt)))
    timeline=np.column_stack([np.asarray(p.timeline)[:,1:],p.log]).astype(int)
    assert len(timeline)==len(p.window) and not timeline[p.window,1:3].any()
    assert not timeline[p.window,8].any()
    assert np.array_equal(timeline[:,0],timeline[:,1:5].sum(1))
    stats=np.column_stack((p.counts,p.diagnostics,np.rint(p.longest),np.rint(p.peak*1000))).astype(np.int64)
    np.testing.assert_array_equal(stats[:,:10].sum(0),timeline[:,1:].sum(0))
    print(name,q,count,flush=True)
    np.savez(f/f'isolation-{name}.npz',rows=rows,count=count,params=json.dumps(params),
             timeline=timeline,stats=stats,extra=p.extra_kg)

def search(f,m,i=0,workers=1):
    for name,q in list(GRID.items())[i::workers]:
        simulate(f,m,name,q,800,TRAIN)

def rank(f):
    def key(name):
        with np.load(f/f'isolation-{name}.npz') as d:
            assert tuple(json.loads(str(d['params']))['config'])==GRID[name]
            return (-int(d['count']),int(d['extra']),GRID[name][3],name)
    return sorted(GRID,key=key)

N=4000
def cases(f):
    selected=GRID[rank(f)[0]]
    wh,speed,coverage,frames=selected
    return dict(selected=(selected,-1560.,False),
                baseline=(BASE,-1560.,False),
                single=((wh,speed,coverage,1),-1560.,False),
                unpowered=((0,speed,coverage,frames),-1560.,False),
                persistent=(selected,-1560.,True),
                before=(selected,-1590.,False),
                after=(selected,-1530.,False),
                shifted=(selected,-1545.,False))

def validate(f,m,i=0,workers=1):
    for name,(q,center,persistent) in list(cases(f).items())[i::workers]:
        simulate(f,m,name,q,N,TEST,center,persistent)

def publish(f,m):
    scenarios,trials,stops,history={},{},{},{}
    order=rank(f)
    validation=cases(f)
    for name,(q,center,persistent) in {**validation,**{k:(v,-1560.,False) for k,v in GRID.items()}}.items():
        screen=name in GRID
        seed=TRAIN if screen else TEST
        with np.load(f/f'isolation-{name}.npz') as d:
            assert json.loads(str(d['params']))==dict(config=list(q),seed=seed,center=center,persistent=persistent)
            rows,stats,trace=d['rows'],d['stats'],d['timeline']
            assert len(rows)==(800 if screen else N)
            assert int(d['extra'])==112+equipment(q)
            for k in np.unique(rows[rows[:,3]>0,4]):
                stops[int(k)]=[str(m['events'][k]),round(float(m['t'][k]-m['t'][m['split']])/86400,6)]
            if not screen:history[name]=trace.tolist()
            trials[name]=np.column_stack([rows,stats]).tolist()
            scenarios[name]=dict(force=1290,response=5,earth=0,links=4,common=.10,
                extra_kg=int(d['extra']),reference_passes=int(d['count']),wh=q[0],
                scan_rate=q[1],coverage=q[2],frames=q[3],seed=seed,center=center,persistent=persistent,
                rank=order.index(name)+1 if screen else 0)
    archive=dict(cases=scenarios,trials=trials,stops=stops,reasons=REASONS,history=history,
                 insertion=m['split'],winner=order[0],days=np.round((m['t'][:-1]-m['t'][m['split']])/86400,7).tolist())
    (ROOT/'dist/p15-isolation-data.js').write_text('const P15IsolationData='+
        json.dumps(archive,separators=(',',':'),allow_nan=False)+
        ";\nif(typeof module==='object')module.exports=P15IsolationData;\n")

if __name__=='__main__':
    folder=Path(sys.argv[1])
    model=design(folder)
    search(folder,model)
    validate(folder,model)
    publish(folder,model)
