"""Audit the linked approaches and export every converged case, including failures."""
import json
from types import SimpleNamespace
from coupled_returns import np,norm,options,setup,baseline,nb,Batch,excess
from leveraged import screen,D,R
from rhea_report import ROOT,write_trace,writer

def encounters(tail,code,groups):
    y,t,dv,j,events,out=(tail[k] for k in ('y','t','dv','j','events','out'))
    v=1000*norm(dv,axis=1)
    legs=[]
    for body,lo,hi in groups:
        r=norm(y[:,:3]-np.array([nb.state(body,s,699)[:3] for s in t]),axis=1)
        marks=j[lo:hi+1]
        cuts=[0]+[l+np.argmax(r[l:h+1]) for l,h in zip(marks,marks[1:])]
        assert min(r[cuts[1:]])>5000
        for n,(l,h) in enumerate(zip(marks,marks[1:])):
            u=y[l,3:]-dv[l]-nb.state(body,t[l],699)[3:]
            clearance=min(out[cuts[n]:cuts[n+1],48+body-601])-nb.RADII[body]
            legs.append(dict(case=code,moon=events[l],pass_number=n+1,utc=nb.utc(t[l]),days=(t[h]-t[l])/D,
                altitude_km=clearance,local_ms=1000*norm(u),excess_ms=1000*np.sqrt(max(0,u@u-2*nb.GM[body]/r[l])),
                flyby_ms=v[l],trims_ms=sum(v[l+1:h]),transfer_ms=sum(v[l:h])))
    return legs

def audit(ref,folder,name,code):
    seed,goal=name.split('-')[-2:]
    d=baseline('returns-'+seed+'.csv')
    i=d['events'].index('Dione')
    with np.load(folder/('coupled-return-'+name+'.npz')) as data:
        tail=dict(data)
    y,t,dv,j,events,out=(tail[k] for k in ('y','t','dv','j','events','out'))
    assert (events[j]==['Dione']*16+['Tethys']*12+['Enceladus']*7+['Insertion']).all()
    assert np.all(np.diff(t)>0) and t[0]==d['t'][i] and t[-1]==d['t'][-1]
    assert norm(y[0,:3]-d['y'][i,:3])<1e-7 and norm(y[-1]-d['y'][-1])<1e-7
    assert norm(y[0,3:]-dv[0]-d['y'][i,3:]+d['dv'][i])<1e-8
    v=1000*norm(dv,axis=1)
    legs=encounters(tail,code,[(604,0,16),(603,16,28),(602,28,35)])
    prefix=1000*sum(norm(d['dv'][:i],axis=1))
    m=out[:,48:].min(axis=0)-np.array(list(nb.RADII.values()))
    if seed not in ref.post:ref.post[seed]=screen(ref,t[-1],y[-1])
    post=ref.post[seed]
    issues=[]
    if max(tail['gap'])>=1 or max(tail['vel'])>=.001:issues.append('Continuity')
    fly=[r['altitude_km'] for r in legs[-7:]]
    if min(fly)<100 or max(fly)+R>950:issues.append('Flyby altitude')
    if min(m)<=0 or m[1]<10 or min(m[2:5])<100 or m[5]<1500 or m[9]<90000:issues.append('Clearance')
    if post['hours']<48 or post['south']<2:issues.append('Residence')
    row=dict(id=code,fit=name,goal_ms=int(goal),first_excess_ms=excess(tail,j[28]),final_excess_ms=excess(tail,-1),
        prefix_ms=prefix,dione_ms=sum(v[:j[16]]),tethys_ms=sum(v[j[16]:j[28]]),returns_ms=sum(v[j[28]:-1]),
        insertion_ms=v[-1],through_ms=prefix+sum(v),arrival_utc=nb.utc(t[-1]),min_flyby_km=min(fly),
        min_dione_km=m[3],min_tethys_km=m[2],gap_m=max(tail['gap']),vel_ms=max(tail['vel']),
        visits=post['south'],hours=post['hours'],low_km=post['low'],high_km=post['high'],
        passed=not issues,reason=', '.join(issues))
    print(code,name,*[round(x,3) for x in (row['through_ms']+905,row['first_excess_ms'],row['final_excess_ms'],v[-1],min(fly))],issues,flush=True)
    return row,legs,{k:np.concatenate([d[k][:i],tail[k]]) for k in d}

def report(args):
    ref=SimpleNamespace(batch=Batch(args.library,setup(args)),post={})
    rows,legs,traces=[],[],{}
    for n,name in enumerate(args.names,1):
        key='J%02d'%n
        row,passes,traces[key]=audit(ref,args.folder,name,key)
        rows.append(row)
        legs.extend(passes)
    with (ROOT/'coupled-arcs.csv').open('w',newline='') as file:
        w=writer(file)
        for key,d in traces.items():write_trace(w,key,d)
    data=dict(rows=rows,legs=legs)
    (nb.ROOT/'dist/coupled-data.js').write_text("const CoupledData="+json.dumps(data,separators=(',',':'),allow_nan=False)+
        ";\nif(typeof module==='object')module.exports=CoupledData;\n")

if __name__=='__main__':report(options())
