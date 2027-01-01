"""Export individual trials so the browser can reprice and audit every run."""
import json
import numpy as np
from p15_trials import SEED,CASES,design,trajectory,options,ROOT

def report(args):
    folder=args.folder
    m=design(folder)
    t,y,dv,names=trajectory()
    trials={}
    stages={}
    reasons=['complete','schedule','control','envelope','clearance','orbit']
    labels=['Saturn capture','Approach to Titan','Titan','Rhea','Dione','Tethys','Enceladus','Insertion','Science orbit']
    marks=[0,1]+[int(np.flatnonzero(names==s)[0]) for s in labels[2:7]]+[len(names)-1]
    ids=np.r_[m['idx'],len(names)-1,np.full(359,len(names))]
    for key in CASES:
        with np.load(folder/f'p15-result-{key}.npz') as src:q=dict(src)
        assert len(q['tour'])==2000 and np.all(q['retry']<=q['miss'])
        rows=[]
        for i,status in enumerate(q['reason']):
            k=int(q['gate'][i])
            assert (k==len(ids))==(status=='complete')
            if k<len(ids):
                phase=8 if k>m['split'] else int(np.searchsorted(marks,ids[k],side='right')-1)
                stages[k]=[labels[phase],str(m['events'][k]),round(float(m['t'][k]-t[0])/86400,6)]
            # Milli-m/s encoded as integers for compact, deterministic exports.
            rows.append([round(q[x][i]*1000) for x in ('tour','keep','eq')]+
                        [int(q['miss'][i]),int(q['retry'][i]),reasons.index(status),k])
        trials[key]=rows
    burns=[]
    for thrust in (445,890,1290):
        with np.load(folder/f'p15-burn-{thrust}.npz') as src:
            for i in np.flatnonzero(np.linalg.norm(dv,axis=1)>.3):
                a=src['adjusted'][i]
                burns.append(dict(thrust_n=thrust,node=int(i),event=str(names[i]),tdb_s=t[i],
                     planned_ms=np.linalg.norm(dv[i]),corrected_ms=np.linalg.norm(src['cmd'][i]),
                     duration_s=a[6],position_offset_m=np.linalg.norm(a[:3]),
                     raw_velocity_error_ms=np.linalg.norm(src['raw'][i,3:6]),
                     corrected_velocity_error_ms=np.linalg.norm(a[3:6])))
    data=dict(replay=json.loads((folder/'p15-capture.json').read_text()),seed=SEED,scenarios=CASES,burns=burns,trials=trials,reasons=reasons,stops=stages)
    (ROOT/'dist/p15-data.js').write_text('const P15Data='+json.dumps(data,separators=(',',':'),allow_nan=False)+
        ";\nif(typeof module==='object')module.exports=P15Data;\n")
if __name__=='__main__':report(options())
