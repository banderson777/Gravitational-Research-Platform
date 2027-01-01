"""Price and screen complete linked trajectories. Units km, seconds and m/s."""
from end_to_end import read_fit
from integrated_fit import *
from coupled_report import encounters
from rhea_report import writer,write_trace

def audit(batch,folder,name,code):
    key='tilted' if 'tilted' in name else 'early'
    q=read_fit(folder,name)
    ts,ys,kick=float(q['ts']),q['ys'],q['kick']
    y,t,dv,j=(q[k] for k in ('y','t','dv','j'))
    assert np.all(np.diff(t)>0) and t[0]>ts
    base=reference()
    assert t[-1]==base['t'][-1] and norm(y[-1]-base['y'][-1])<1e-9
    bounds=json.loads((ROOT/'research/joint-boundaries.json').read_text())
    cr=bounds['cruises'][key]
    assert cr['converged'] and cr['clearance']>=1.e5 and cr['c3']<=100
    assert ts==cr['epoch'] and norm(ys-np.r_[np.zeros(3),kick]-cr['saturnState'])<1e-8
    apo=step(batch,np.array([ts]),ys[None,:],t[0]-ts,.07)[0]
    entry=1000*norm(apo[:3]-y[0,:3])
    entry_v=1000*norm(apo[3:6]+dv[0]-y[0,3:])
    out=batch(t,y,.045)
    fine=batch(t,y,.032)
    check_m=1000*max(norm(y[1:,:3]-fine[:,:3],axis=1))
    check_ms=1000*max(norm(y[1:,3:]-dv[1:]-fine[:,3:6],axis=1))
    out[:,48:]=np.minimum(out[:,48:],fine[:,48:])
    delta=y[1:]-out[:,:6]
    gap=1000*max(norm(delta[:,:3],axis=1))
    vel=1000*max(norm(delta[:,3:]-dv[1:],axis=1))
    bodies=np.repeat([606,605,604,603,602],[3,21,16,12,8])
    if 'b' in q:assert np.array_equal(bodies,q['b'][1:])
    events=np.full(len(t),'Trim',dtype='U14')
    events[0]='Raise'
    events[j[1:]]=[{v:k for k,v in nb.MOONS.items()}[k] for k in bodies]
    events[-1]='Insertion'
    groups=[(606,1,4),(605,4,25),(604,25,41),(603,41,53),(602,53,60)]
    legs=encounters(dict(q,out=out,events=events),code,groups)
    m=out[:,48:].min(axis=0)-np.array(list(nb.RADII.values()))
    faults=[]
    if entry>=10000 or entry_v>=.001 or max(gap,check_m)>=1 or max(vel,check_ms)>=.001:faults.append('Continuity')
    if min(m)<=0 or m[1]<10 or min(m[2:5])<100 or m[5]<1500 or m[9]<90000:faults.append('Clearance')
    origin=apo[48:]-np.array(list(nb.RADII.values()))
    if min(origin)<=0 or origin[-1]<2399 or origin[5]<1500:faults.append('Saturn entry')
    fly=[r['altitude_km'] for r in legs[-7:]]
    near=out[:,49]<950.
    if min(fly)<100 or max(fly)+nb.RADII[602]>950 or np.count_nonzero(near[1:]&~near[:-1])!=8:
        faults.append('Enceladus passes')
    v=1000*norm(dv,axis=1)
    capture=1000*norm(kick)
    total=capture+sum(v)
    first=legs[52]
    row=dict(id=code,fit=name,cruise=key,saturn_utc=cr['saturn'],roll_deg=cr['roll'],
             titan_utc=legs[0]['utc'],rhea_utc=legs[3]['utc'],first_utc=first['utc'],arrival_utc=nb.utc(t[-1]),
             capture_ms=capture,raise_ms=v[0],approach_ms=sum(v[1:j[1]]),titan_ms=sum(v[j[1]:j[4]]),
             middle_ms=sum(v[j[4]:j[53]]),returns_ms=sum(v[j[53]:-1]),insertion_ms=v[-1],
             first_alt_km=first['altitude_km'],first_excess_ms=first['excess_ms'],first_burn_ms=v[j[53]],
             titan_shift_h=(t[j[1]]-base['t'][2])/3600,first_shift_s=t[j[53]]-base['t'][base['events'].index('Enceladus')],
             min_titan_km=m[5],min_rhea_km=m[4],min_flyby_km=min(fly),entry_m=entry,entry_vel_ms=entry_v,
             gap_m=max(gap,check_m),vel_ms=max(vel,check_ms),through_ms=total,c3=cr['c3'],jupiter_km=cr['clearance'],
             impulses=int(np.count_nonzero(v>=.1))+1,passed=not faults,reason=', '.join(faults))
    print(code,name,*[round(z,4) for z in (total+905,entry,check_m,gap,vel,min(fly),first['excess_ms'])],faults,flush=True)
    return row,legs,dict(t=np.r_[ts,t],y=np.vstack([ys,y]),dv=np.vstack([kick,dv]),events=['Saturn',*events])

if __name__=='__main__':
    args=options()
    batch=setup(args)
    rows,history,traces=[],[],{}
    for k,name in enumerate(args.names,1):
        code='P%02d'%k
        row,legs,trace=audit(batch,args.folder,name,code)
        rows.append(row)
        history.extend(legs)
        traces[code]=trace
    with (ROOT/'research/linked-month-arcs.csv').open('w',newline='') as f:
        w=writer(f)
        for code,trace in traces.items():write_trace(w,code,trace)
    (ROOT/'dist/linked-month-data.js').write_text('const LinkedMonthData='+json.dumps(
        dict(rows=rows,legs=history),separators=(',',':'),allow_nan=False)+
        ";\nif(typeof module==='object')module.exports=LinkedMonthData;\n")
