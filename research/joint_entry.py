"""Connect solved cruise boundaries to time-tagged JPL moon tour seeds."""
from joint_cruise import options,GRID
from saturn_arrival import approach
from check_arrival import validate
from saturn_tour import init,nb,unit,norm,D
from types import SimpleNamespace
import numpy as np
import json
import csv

def history(tag):
    with (nb.ROOT/'research'/('arrival-'+tag+'.csv')).open() as f:
        rows=list(csv.reader(f))[1:]
    z=np.array([[float(x) for x in row[3:]] for row in rows])
    return dict(t=z[2:,0],y=z[2:,1:7],dv=z[2:,7:10]/1000,events=[r[2] for r in rows[2:]])

def search(args,ref,key,tag,d):
    cruise=json.loads((args.folder/('cruise-'+key+'.json')).read_text())
    if (not cruise['converged'] or cruise['clearance']<100000 or cruise['c3']>100
            or cruise['hashes']!=ref.ref['hashes']):
        return []
    ts=cruise['epoch']
    t0=nb.sp.str2et(ref.ref['epochs'][2][:-1])
    # The same physical Titan position must be hit, at its original epoch.
    # Vary capture duration with Saturn arrival time and raise date.
    period=152.0750452052016+int(tag.rstrip('b'))*15.94542-(ts-t0)/D
    aim=d['y'][0].copy()
    aim[3:]-=d['dv'][0]
    context=SimpleNamespace(batch=ref.batch,ref={'cruise':cruise})
    results=[]
    for lead in [1.,-3.,4.]:
        try:
            r=approach(context,ts,dict(period=period),lead,.12,target=(d['t'][0],aim))
            validate(context,ts,d,r)
            rest=1000*norm(d['dv'][1:],axis=1).sum()
            r.update(key=key,tag=tag,full=r['total']+rest+905)
            results.append(r)
            print(key,tag,lead,round(r['full'],1),r['safe'],flush=True)
        except (ValueError,np.linalg.LinAlgError) as exc:print('Rejected',key,tag,lead,str(exc)[:50])
    return results

if __name__=='__main__':
    args=options()
    ref=init(args)
    for key in args.names:
        rows=[]
        for tag in ['12','15b','11','7']:
            rows+=search(args,ref,key,tag,history(tag))
        (args.folder/('joins-'+key+'.json')).write_text(json.dumps(rows,allow_nan=False))
