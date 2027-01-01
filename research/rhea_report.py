"""Assemble compatible burn vectors, verify costs and build the browser data."""
import csv
import json
import itertools
import subprocess
from rhea_refine import splice,np,norm,options,baseline,nb

ROOT=nb.ROOT/'research'
POLISH=['base','middle2','middle4','middle8','early2-middle4','middle6',
        'long-middle6','long-early1-middle6','long-early2-middle6','long-early3-middle6','long-base',
        'restart-long-early2-middle6','restart-long-early1-middle6']

def write_trace(f,name,d):
    for i,(t,y,dv,e) in enumerate(zip(d['t'],d['y'],d['dv'],d['events'])):
        f.writerow([name,i,e,t,*y,*(1000*dv),1000*norm(dv)])

def writer(file):
    f=csv.writer(file,lineterminator='\n')
    f.writerow('id node event tdb_s x_km y_km z_km vx_kms vy_kms vz_kms dx_ms dy_ms dz_ms cost_ms'.split())
    return f

def assemble(folder):
    base=baseline()
    seeds=json.loads(subprocess.check_output(['node',str(ROOT/'rhea-seeds.cjs')]))
    groups={}
    blocks={}
    sequences={}
    rows=[]
    def read(name):
        with np.load(folder/(name+'.npz')) as file:
            part=dict(file)
        assert part['safe'] and max(part['gap'])<1 and max(part['vel'])<.001
        events=np.full(len(part['t']),'Trim')
        events[part['j']]='Rhea'
        part['events']=events
        return part
    for key,group in seeds.items():
        sequences[key]=' '.join(group['original'])
        groups[key]=[key]
        for i in range(len(group['paths'])):
            tag=key+str(i)
            part=read('rhea-'+tag)
            blocks[tag]=part
            sequences[tag]=' '.join(part['seq'])
            groups[key].append(tag)
    def record(tags,parts,refit=None):
        d=splice(base,parts)
        cost=1000*norm(d['dv'],axis=1)
        name=refit or '-'.join(tags)
        rows.append(dict(id=name,blocks=tags,through=float(sum(cost)),burns=len(cost)-3,
                         refit=bool(refit),changed=any(sequences[t]!=sequences[g] for t,g in zip(tags,groups))))
        return d
    for tags in itertools.product(*groups.values()):
        record(tags,[blocks[t] for t in tags if t in blocks])
    for key in POLISH:
        tag='polish-'+key
        part=blocks[tag]=read(tag)
        tags=[next((s for s in key.split('-') if s.startswith(g)),g) for g in groups]
        record(tags,[part],tag)
    with (ROOT/'rhea-blocks.csv').open('w',newline='') as file:
        f=writer(file)
        for key,part in blocks.items():write_trace(f,key,part)
    ordered=sorted(rows,key=lambda r:r['through'])
    best=ordered[0]
    print('Top cases',[(r['id'],r['through']+905) for r in ordered[:7]])
    result=splice(base,[blocks[best['id']]] if best['refit'] else [blocks[t] for t in best['blocks'] if t in blocks])
    assert np.array_equal(result['y'][-5:],base['y'][-5:])
    with (ROOT/'rhea-best.csv').open('w',newline='') as file:write_trace(writer(file),'best',result)
    data=[json.loads((folder/('capture-'+i+'.json')).read_text()) for i in ['0','16','32','refine']]
    trials=sum((d['trials'] for d in data),[])
    links=sorted([q for q in trials if 'change' in q],key=lambda q:q['change'])
    for q in links:
        assert q['hours']==48 and q['low']>=10 and q['high']<=1250 and q['south']>=2 and q['incoming']>0>q['energy']
        assert abs(q['removed']-sum(norm(result['dv'][q['k']:],axis=1))*1000)<1e-7
    survey=dict(data[0],trials=trials)
    (ROOT/'ballistic.json').write_text(json.dumps(survey,indent=2,allow_nan=False)+'\n')
    compact=dict(sequences=sequences,rows=rows,stats=survey['stats'],direct=survey['direct'],tested=len(trials),
        insertion=1000*norm(base['dv'][-1]),links=links,patches=sum(r['links'] for r in links),
        candidates=sum(s['total'] for s in seeds.values()),fitted=sum(len(s['paths']) for s in seeds.values()))
    (nb.ROOT/'dist/rhea-data.js').write_text("const RheaData="+json.dumps(compact,separators=(',',':'),allow_nan=False)+
        ";\nif(typeof module==='object')module.exports=RheaData;\n")
    print('Original',rows[0]['through']+905,'linked',len(links),compact['patches'])

if __name__=='__main__':
    assemble(options().folder)
