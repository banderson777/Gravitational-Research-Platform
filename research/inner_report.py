"""Export all compatible block combinations and the individually re-optimized tails."""
from inner_fit import branches,charges,history,original,options,init,np,norm,nb,json
from inner_blocks import seeds
from rhea_report import ROOT,write_trace,writer
from saturn_capture import screen
from ballistic_link import energy

def summarize(name,d,refit=False):
    dtag,ttag,goal=name.removeprefix('full-').split('-')
    e=list(d['events'])
    i,j=e.index('Dione'),e.index('Tethys')
    v=charges(d)
    assert np.all(np.diff(d['t'])>0) and np.all(np.isfinite(v))
    assert d['t'][0]==original()['t'][0]
    t=d['t'][-1]
    x=d['y'][-1]-nb.state(602,t,699)
    pre=x.copy()
    pre[3:]-=d['dv'][-1]
    return dict(id=('joint-' if refit else 'fixed-')+name,d=dtag,t=ttag,goal=goal,joint=refit,
                prefix_ms=sum(v[:i]),dione_ms=sum(v[i:j]),tethys_ms=sum(v[j:-1]),terminal_ms=v[-1],
                through_ms=sum(v),burns=len(v)-2,seed_ms=float(d['seed']) if refit else sum(v)+905,
                before_ms=1000*norm(pre[3:]),after_ms=1000*norm(x[3:]),specific_Jkg=energy(x))

def report(ref,folder,names):
    scan=seeds()
    target=json.loads((folder/'targets.json').read_text())
    seq={}
    for k,s in scan.items():
        seq[k+'x']=' '.join(s['original'])
        for i,path in enumerate(s['paths']):
            seq[k+str(i)]=' '.join(step['ratio'] for step in path['steps'])
    rows=[]
    targets={}
    cases={}
    for goal in ['polar','low','ecc','b0']:
        d=history(folder,'dx','tx',goal)
        state=d['y'][-1]
        if goal=='b0':
            q=branches()[0]
            assert q['incoming']>0 and q['energy']<0
            targets[goal]={k:q[k] for k in ['hours','south','low','high','delay','energy','incoming']}
            targets[goal]['coast_h']=(q['epoch']-q['entry'])/3600
        else:
            q=screen(ref,d['t'][-1],state)
            assert q['hours']==48 and q['south']>=2
            targets[goal]=dict(**q,peri=25 if goal=='polar' else target[goal]['peri'],
                               apo=45 if goal=='polar' else target[goal]['apo'])
        for i in 'x012345':
            for j in 'x012345':
                name='d'+i+'-t'+j+'-'+goal
                trial=history(folder,'d'+i,'t'+j,goal)
                r=summarize(name,trial)
                rows.append(r)
                cases[r['id']]=trial
    with (ROOT/'inner-arcs.csv').open('w',newline='') as file:
        w=writer(file)
        for key in seq:
            if key.endswith('x'):continue
            with np.load(folder/('inner-'+key+'.npz')) as f:
                assert f['safe'] and max(f['gap'])<1 and max(f['vel'])<.001
                events=np.full(len(f['t']),'Trim',dtype='U10')
                events[f['j']]=scan[key[0]]['moon']
                write_trace(w,key,dict(**f,events=events))
        for name in names:
            with np.load(folder/('coupled-'+name+'.npz')) as f:
                d=dict(f)
            assert d['safe'] and d['gap']<1 and d['vel']<.001,name
            r=summarize(name,d,True)
            seed=cases['joint-'+name[5:] if name.startswith('full-') else 'fixed-'+name]
            assert abs(sum(charges(seed))+905-r['seed_ms'])<1e-6
            assert np.array_equal(d['y'][-1],seed['y'][-1]) and d['t'][-1]==seed['t'][-1]
            r.update(gap_m=float(d['gap']),velocity_ms=float(d['vel']),min_dione_km=d['minimum'][3],
                     min_tethys_km=d['minimum'][2],min_enceladus_km=d['minimum'][1])
            rows.append(r)
            cases[r['id']]=d
            write_trace(w,r['id'],d)
    for goal in [*targets,'best']:
        best=min((r for r in rows if goal=='best' or goal==r['goal']),key=lambda r:r['through_ms'])
        print(goal,best['id'],best['through_ms']+905,targets[best['goal']])
        if goal in ('best','polar','b0'):
            with (ROOT/('inner-'+goal+'.csv')).open('w',newline='') as file:
                write_trace(writer(file),best['id'],cases[best['id']])
    data=dict(rows=rows,seq=seq,targets=targets,dione=scan['d']['total'],tethys=scan['t']['total'],
              samples=target['samples'],shortlist=target['shortlist'])
    (ROOT/'inner-targets.json').write_text(json.dumps(target,allow_nan=False,indent=2)+'\n')
    (nb.ROOT/'dist/inner-data.js').write_text("const InnerData="+json.dumps(data,separators=(',',':'),allow_nan=False)+
        ";\nif(typeof module==='object')module.exports=InnerData;\n")

if __name__=='__main__':
    args=options()
    report(init(args),args.folder,args.names)
