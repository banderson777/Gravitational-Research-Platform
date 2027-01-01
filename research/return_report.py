"""Check each encounter and export the solved burn histories."""
import json
from leveraged import np,norm,options,setup,nb,D,R
from return_fit import ORIGINAL
from rhea_report import ROOT,write_trace,writer

REFINED=[
    "wide@40_15_25_25_0",
    "late@35_15_25_25_0",
    "deep@40_15_25_25_0",
    "steady@35_15_25_25_0",
    "wide@30_0_40_50_0",
    "slow@30_0_40_50_0",
    "deep@30_0_40_50_0",
    "gentle@30_0_40_50_0",
    "free-wide@40_15_25_25_0",
    "free-deep@40_15_25_25_0",
    "free-wide@25_15_40_50_0",
    "free-deep@25_15_40_50_0",
    "joint-wide@40_15_25_25_0",
    "joint-deep@40_15_25_25_0",
    "joint-wide@25_30_25_650_13",
    "joint-deep@25_30_25_650_13",
    "fine-wide@40_15_25_25_0",
    "fine-deep@40_15_25_25_0",
    "fine-wide@25_15_40_50_0",
    "fine-deep@25_15_40_50_0",
    "repeat-deep@25_30_25_650_13",
    "repeat-wide@25_30_25_650_13",
    "tail-wide@25_30_25_650_13",
    "tail-deep@25_30_25_650_13",
    "tail-wide@40_15_25_25_0",
    "tail-deep@40_15_25_25_0",
    "tail-wide@55_30_25_500_13",
    "tail-wide@65_10_25_800_13",
    "tail-wide@50_30_25_500_13",
    "tail-wide@50_15_25_35_0",
    "tail-deep@55_30_25_500_13",
    "tail-deep@65_10_25_800_13",
    "tail-deep@50_30_25_500_13",
    "tail-deep@50_15_25_35_0",
    "tail-wide@60_20_25_500_13",
    "tail-wide@55_30_25_650_13",
    "tail-wide@65_10_25_500_13",
    "tail-wide@60_30_25_650_13"
]

def excess(v,r):
    return 1000*np.sqrt(max(0.,v@v-2*nb.GM[602]/r))

def describe(d,base,first,code,tag):
    t,y,j,dv=(d[k] for k in ('t','y','j','dv'))
    cut=first if tag.startswith(('joint-','repeat-','tail-')) else len(base['t'])-3
    assert len(j)==9 and len(d['ladder'])==7 and np.all(np.diff(t)>0)
    assert abs(t[0]-base['t'][cut])<1e-6 and norm(y[0,:3]-base['y'][cut,:3])<1e-7
    assert norm(y[0,3:]-dv[0]-base['y'][cut,3:]+base['dv'][cut])<1.e-8
    prefix=1000*norm(base['dv'][:first],axis=1).sum()
    v=1000*norm(dv,axis=1)
    setup_cost=1000*sum(norm(base['dv'][first:cut],axis=1))+sum(v[:j[1]])
    # Split returns at distant saved nodes, including both halves of each pass.
    moon=np.array([nb.state(602,s,699) for s in t])
    r=norm(y[:,:3]-moon[:,:3],axis=1)
    splits=[0]+[l+np.argmax(r[l:h]) for l,h in zip(j[1:-1],j[2:])]
    assert min(r[splits])>5000
    legs=[]
    for i,(l,h) in enumerate(zip(j[1:-1],j[2:])):
        vin=y[l,3:]-moon[l,3:]-dv[l]
        clearance=min(d['out'][splits[i]:splits[i+1],49])-R
        k=int(d['ladder'][i])
        legs.append(dict(case=code,visit=i+1,utc=nb.utc(t[l]),ratio=f'{k}:{k-1}',days=(t[h]-t[l])/D,
           altitude_km=clearance,excess_ms=excess(vin,r[l]),flyby_burn_ms=v[l],coast_burns_ms=sum(v[l+1:h]),
           transfer_ms=sum(v[l:h])))
    fly=min(p['altitude_km'] for p in legs)
    end=y[-1,3:]-moon[-1,3:]-dv[-1]
    returns=sum(v[j[1]:-1])
    total=prefix+setup_cost+returns+v[-1]
    m=d['minimum']
    issues=[]
    if max(d['gap'])>=1 or max(d['vel'])>=.001:issues.append('Continuity')
    if fly<100 or max(q['altitude_km']+R for q in legs)>950:issues.append('Flyby altitude')
    if min(m)<=0 or m[1]<10 or min(m[2:5])<100 or m[5]<1500 or m[9]<90000:issues.append('Clearance')
    if d['hours']<48 or d['south']<2:issues.append('Residence')
    stage='Initial' if tag in ORIGINAL else ('Retimed' if tag.startswith(('fine-','free-')) else
            'Tethys refit' if cut==first else 'Refined')
    if tag.startswith('tail-'):stage='Final return'
    row=dict(id=code,stage=stage,seed=tag,sequence=' '.join(q['ratio'] for q in legs),
        passed=not issues,reason=', '.join(issues),prefix_ms=prefix,retarget_ms=setup_cost,returns_ms=returns,
        insertion_ms=v[-1],through_ms=total,first_excess_ms=legs[0]['excess_ms'],
        final_excess_ms=excess(end,r[-1]),pre_burn_ms=1000*norm(end),arrival_utc=nb.utc(t[-1]),
        extra_days=(t[-1]-base['t'][-1])/D,min_flyby_km=fly,low_km=float(d['low']),high_km=float(d['high']),
        hours=float(d['hours']),visits=int(d['south']),gap_m=max(d['gap']),vel_ms=max(d['vel']),burns=len(t)+cut-first)
    events=np.full(len(t),'Trim',dtype='U12')
    events[0]=base['events'][cut]
    events[j[1:-1]]='Enceladus'
    events[-1]='Insertion'
    trace={k:np.concatenate([base[k][first:cut],d[k]]) for k in ('t','y','dv')}
    trace['events']=np.concatenate([base['events'][first:cut],events])
    return row,legs,trace

def report(base,folder):
    first=base['events'].index('Tethys',len(base['events'])-6)
    rows,passes,traces=[],{},{}
    for tag in ORIGINAL+REFINED:
        group='leverage' if tag in ORIGINAL else 'return'
        code='E%02d'%(len(rows)+1)
        with np.load(folder/(group+'-'+tag+'.npz')) as d:
            row,legs,trace=describe(d,base,first,code,tag)
        rows.append(row)
        passes[code]=legs
        traces[code]=trace
    qualified=[q for q in rows if q['passed']]
    print('screened',len(qualified),len(rows))
    with (ROOT/'returns-arcs.csv').open('w',newline='') as f:
        w=writer(f)
        for key,d in traces.items():write_trace(w,key,d)
    for prop,label in [('through_ms','best'),('insertion_ms','insertion'),('extra_days','fast'),
                       ('through_ms','science'),('through_ms','targets')]:
        choices=qualified
        if label=='science':choices=[r for r in qualified if r['visits']>=15]
        if label=='targets':choices=[r for r in qualified if r['insertion_ms']<=100 and r['final_excess_ms']<=200]
        q=min(choices,key=lambda r:(r[prop],r['through_ms']))
        key=q['id']
        print(label,key,q['seed'],q['through_ms']+905,q['insertion_ms'],q['final_excess_ms'],q['min_flyby_km'])
        trace=traces[key]
        full={k:np.concatenate([base[k][:first],trace[k]]) for k in trace}
        with (ROOT/('returns-'+label+'.csv')).open('w',newline='') as file:write_trace(writer(file),key,full)
    b=base['y'][-1]-nb.state(602,base['t'][-1],699)
    v=b[3:]-base['dv'][-1]
    direct=dict(through_ms=1000*sum(norm(base['dv'],axis=1)),insertion_ms=1000*norm(base['dv'][-1]),
                pre_burn_ms=1000*norm(v),final_excess_ms=excess(v,norm(b[:3])))
    data=dict(rows=rows,legs=passes,direct=direct)
    (nb.ROOT/'dist/returns-data.js').write_text("const ReturnData="+json.dumps(data,separators=(',',':'),allow_nan=False)+
        ";\nif(typeof module==='object')module.exports=ReturnData;\n")

if __name__=='__main__':
    args=options()
    report(setup(args)[0],args.folder)
