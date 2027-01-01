"""Audit every return leg, capture interface and month of operations."""
import csv
import json
from maintenance import source,setup,options,nb,np,norm,R,step
from resonance import read,P
from weak_returns import energy
from coupled_report import encounters
from rhea_report import ROOT,writer,write_trace

ROUTES="""reference base@F21b early@F21b late@F21b stretch@F21b even@F21b long@F21b
gentle@F21b steep@F21b extra@F21b early@F14c late@F14c refit-fine-extra@F21b
refit-fine-double@F21b refit-fine-base@F14c refit-fine-extra@F14c refit-early@F21b
refit-even@F21b refit-late@F21b refit-stretch@F21b weak-reference weak-30
weak-t29 weak-t30 weak-t31 weak-t32 weak-t34 weak-t36""".split()
PLANNED='reference base@F21b refit-late@F21b refit-stretch@F21b extra@F21b refit-fine-double@F21b'.split()

def audit(batch,folder,name,code):
    d=source(folder,name)
    y,t,dv,j=(d[k] for k in ('y','t','dv','j'))
    weak=name.startswith('weak-')
    old=read('F21b')
    i=old['events'].index('Enceladus')
    prefix=1000*sum(norm(old['dv'][:i],axis=1))
    assert t[0]==old['t'][i] and np.all(np.diff(t)>0)
    assert norm(y[0,:3]-old['y'][i,:3])<1e-7
    assert norm(y[0,3:]-dv[0]-old['y'][i,3:]+old['dv'][i])<1e-9
    events=np.full(len(t),'Trim',dtype='U14')
    events[j[:-1]]='Enceladus'
    events[-1]='Arrival'
    meta=dict(coast_h=0.,match_ms=0.,entry_jkg=None,polar_jkg=None)
    if weak:
        events[-2]='Exterior match'
        last=[]
        for k in (-3,-2):
            now,state=t[k],y[k]
            samples=[]
            while now<t[k+1]:
                dt=min(3600.,t[k+1]-now)
                o=step(batch,np.array([now]),state[None,:],dt,.15)[0]
                samples.append(o)
                now+=dt
                state=o[:6]
            o[48:]=np.min(np.array(samples)[:,48:],axis=0)
            last.append(o)
        out=np.vstack([batch(t[:-2],y[:-2],.045),last])
        start=y[-2]-nb.state(602,t[-2],699)
        end=y[-1]-nb.state(602,t[-1],699)
        hill=norm(nb.state(602,t[-2],699)[:3])*(nb.GM[602]/(3*nb.GM[699]))**(1/3)
        assert norm(start[:3])>max(950,hill) and start[:3]@start[3:]<0 and energy(start)>0
        assert energy(end)<0 and norm(dv[-1])==0
        meta.update(coast_h=(t[-1]-t[-2])/3600,match_ms=norm(dv[-2])*1000,
                    entry_jkg=energy(start),polar_jkg=energy(end))
    else:out=batch(t,y,.045)
    gap=1000*max(norm(y[1:,:3]-out[:,:3],axis=1))
    vel=1000*max(norm(y[1:,3:]-dv[1:]-out[:,3:6],axis=1))
    legs=encounters(dict(d,out=out,events=events),code,[(602,0,len(j)-1)])
    for leg,k in zip(legs,d['counts']):
        leg.update(seed=int(k),periods=leg['days']*86400/P)
    fly=[r['altitude_km'] for r in legs]
    m=out[:,48:].min(axis=0)-np.array(list(nb.RADII.values()))
    issues=[]
    if gap>=1 or vel>=.001:issues.append('Continuity')
    if min(fly)<100 or max(fly)+R>950:issues.append('Flyby altitude')
    if min(m)<=0 or m[1]<10 or min(m[2:5])<100 or m[5]<1500 or m[9]<90000:issues.append('Clearance')
    # Separate close approaches by departures outside the 950 km sphere.
    close=out[:,49]<950.
    entries=int(close[0])+np.count_nonzero(close[1:]&~close[:-1])
    if entries!=len(j):issues.append('Encounter count')
    returns=sum(leg['transfer_ms'] for leg in legs)
    assert abs(returns-1000*sum(norm(dv[:-1],axis=1)))<1e-7
    print(code,name,round(returns,2),round(min(fly),2),entries,round(gap,4),round(vel,7),issues,flush=True)
    info=dict(route=code,fit=name,weak=weak,sequence='-'.join(map(str,d['counts'])),flybys=len(legs),
              arrival_utc=nb.utc(t[-1]),min_flyby_km=min(fly),gap_m=gap,vel_ms=vel,prefix_ms=prefix,
              returns_ms=returns,**meta)
    return info,issues,legs,dict(d,events=events)

def report(args):
    batch=setup(args)
    data=dict(rows=[],legs=[],days={})
    with (ROOT/'resonance-arcs.csv').open('w',newline='') as arcs, (ROOT/'resonance-burns.csv').open('w',newline='') as burns:
        trace=writer(arcs)
        burn=csv.writer(burns,lineterminator='\n')
        fields='hour kind alt_km dx_ms dy_ms dz_ms cost_ms'.split()
        burn.writerow(['id']+fields)
        for k,name in enumerate(ROUTES,1):
            code='R%02d'%k
            info,issues,legs,d=audit(batch,args.folder,name,code)
            data['legs'].extend(legs)
            write_trace(trace,code,d)
            for suffix in (['','-forecast','-plan'] if name in PLANNED else ['','-forecast']):
                stem='month-'+name+suffix
                repeat=args.folder/(stem+'-fine.json')
                use_repeat=(suffix=='-plan' or (not suffix and (info['weak'] or name=='reference'))
                            or (suffix=='-forecast' and name in ['reference','refit-late@F21b','refit-fine-base@F14c','extra@F21b']))
                checks={c['mode']:c for c in json.loads(repeat.read_text())} if use_repeat else {}
                for c in json.loads((args.folder/(stem+'.json')).read_text()):
                    key=code+'-'+c['mode']
                    faults=issues.copy()
                    if c['hours']<720 or c['low_km']<10 or c['high_km']>1250:faults.append('Altitude')
                    if c['first48']<2:faults.append('Polar access')
                    fine=checks.get(c['mode'],{})
                    if fine and (fine['hours']<720 or fine['low_km']<10 or fine['high_km']>1250 or fine['first48']<2):
                        faults.append('Finer replay')
                    assert c.pop('name')==name and c.pop('et')==d['t'][-1]
                    state=np.array(c.pop('state'))
                    v=np.array(c.pop('insert_vector_ms'))
                    assert norm(state[:3]-d['y'][-1,:3])<1e-8
                    assert norm(state[3:]-d['y'][-1,3:]+d['dv'][-1]-v/1000)<1e-10
                    assert abs(norm(v)-c['insertion_ms'])<1e-7
                    if info['weak']:assert norm(v)<1e-7 and all(r['hour']>=12 for r in c['burns'])
                    ops=c.pop('burns')
                    for r in ops:burn.writerow([key]+[r[f] for f in fields])
                    for kind in ['keep','settle']:
                        assert abs(c[kind+'_ms']-sum(r['cost_ms'] for r in ops if r['kind']==kind))<1.e-7
                    data['days'][key]=c.pop('days')
                    data['rows'].append(dict(id=key,**info,**c,insert_x_ms=v[0],insert_y_ms=v[1],insert_z_ms=v[2],
                        burns=len(ops),repeat_hours=fine.get('hours'),repeat_keep_ms=fine.get('keep_ms'),
                        repeat_settle_ms=fine.get('settle_ms'),passed=not faults,reason=', '.join(faults)))
    with (ROOT/'resonance-stress.csv').open() as f:
        data['stress']=[{k:float(v) for k,v in r.items()} for r in csv.DictReader(f)]
    (nb.ROOT/'dist/resonance-data.js').write_text('const ResonanceData='+json.dumps(data,separators=(',',':'),allow_nan=False)+
        ";\nif(typeof module==='object')module.exports=ResonanceData;\n")

if __name__=='__main__':report(options())
