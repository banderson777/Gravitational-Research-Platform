"""Build the browser summary and full vector histories from numerical runs."""
import argparse
import csv
import json
from pathlib import Path
import numpy as np
from numpy.linalg import norm
from saturn_tour import nb,unit

def package(args):
    folder=args.folder
    nb.load(args.kernels)
    text=(nb.ROOT/'dist/enceladus-spice.js').read_text(encoding='utf8')
    ref=json.loads(text[text.index('{"format"'):text.rindex('}')+1])
    ts=nb.sp.str2et(ref['epochs'][2][:-1])
    y=np.array(ref['cruise']['saturnState'])
    results=[]
    checks=[]
    trials=[]
    for name in args.names:
        base,_,extra=name.partition('r')
        data=json.loads((folder/('arrival'+base+'-check.json')).read_text())
        plan=data['plan']
        if not extra:
            for r in data['rows']:
                checks.append(dict(delay=plan['n'],**{k:r[k] for k in
                    ('lead','apoUTC','radius','capture','raiseBurn','first','total','safe','positionKm','velocityMS')}))
        entry=min((r for r in data['rows'] if r['safe']),key=lambda r:r['total'])
        path=folder/('arrival'+name)
        d=dict(np.load(str(path)+'-sparse.npz'))
        report=json.loads(path.with_suffix('.json').read_text())
        end=d['t'][-1]
        moon=nb.state(602,end,699)
        dv=d['dv'].copy()
        dv[0]=d['y'][0,3:]-entry['arrivalVelocity']
        assert abs(1000*norm(dv[0])-entry['first'])<1.e-6
        candidates=[]
        for q in report['rows']:
            z=np.array(q['patch'])
            assert abs(z[0]+q['lead']*3600-end)<.001
            assert abs(norm(z[10:13]-moon[:3])-277.1)<.0001
            speed=1000*norm(z[13:16]-z[16:19]-moon[3:])
            count=q['count']-1
            costs=np.r_[norm(dv[:count],axis=1),norm(z[7:10])]*1000
            tour=costs.sum()
            assert abs(tour-q['tour']+norm(d['dv'][0])*1000-entry['first'])<.00001
            ok=bool(q['hours']==48 and q['south']>=2 and q['velocity']<.001 and
                    q['gap']<1 and q['minimum'][1]>=10)
            trial=dict(id=name,lead_h=q['lead'],sign=q['sign'],apo_km=q['apo'],hours=q['hours'],
                       south=q['south'],speed_ms=speed,tour_ms=tour,insertion_ms=q['insertion'],screened=ok)
            trials.append(trial)
            if ok:candidates.append((tour+q['insertion'],speed,q,z,costs))
        if not candidates:
            print('No screened solution',name)
            continue
        _,speed,q,z,costs=min(candidates,key=lambda row:row[0])
        first=plan['steps']
        ratio='Direct' if not extra else extra+':'+str(int(extra)-1)
        titans=[r['ratio'] for r in first if r['to']=='Titan']
        last=len(costs)-1
        rows=[]
        def add(t,state,burn,label):
            rows.append([name,len(rows),label,t,*state,*(burn*1000),norm(burn)*1000])
        capture=-unit(y[3:])*entry['capture']/1000
        add(ts,np.r_[y[:3],y[3:]+capture],capture,'Saturn')
        raise_dv=np.array(entry['raiseVector'])
        apo=np.array(entry['apoState'])
        add(entry['apo'],np.r_[apo[:3],apo[3:]+raise_dv],raise_dv,'Raise')
        marks={i:(first[j]['moon'] if j<len(first) else 'Enceladus') for j,i in enumerate(d['j'])}
        for i in range(last):add(d['t'][i],d['y'][i],dv[i],marks.get(i,'Trim'))
        add(z[0],z[1:7],z[7:10],'Approach')
        add(end,z[10:16],z[16:19],'Insertion')
        assert np.all(np.diff([r[3] for r in rows])>0)
        with (folder/('arrival-'+name+'.csv')).open('w',newline='') as f:
            w=csv.writer(f,lineterminator='\n')
            w.writerow('id node event tdb_s x_km y_km z_km vx_kms vy_kms vz_kms dx_ms dy_ms dz_ms cost_ms'.split())
            w.writerows(rows)
        result=dict(id=name,delay=plan['n'],titan=' → '.join(titans),resonance=ratio,
            legs=report['legs'],first_utc=entry['firstUTC'],arrival_utc=report['utc'],
            raise_utc=entry['apoUTC'],apo_radius_km=entry['radius'],saturn_ms=entry['capture'],
            raise_ms=entry['raiseBurn'],first_ms=entry['first'],tour_ms=costs.sum(),
            insertion_ms=q['insertion'],speed_ms=speed,apo_km=q['apo'],inclination_deg=q['inc'],
            min_titan_km=min(entry['clearance'][5],q['minimum'][5]),min_orbit_km=q['low'],
            max_orbit_km=q['high'],south_visits=q['south'],burns=len(costs),
            large=int(sum(costs>=.1)),join_m=q['gap'],join_ms=q['velocity'],
            entry_m=entry['positionKm']*1000,entry_ms=entry['velocityMS'],
            retained=len(candidates),tested=len(report['rows']))
        print(name,ratio,'speed',speed,'cost',sum(r[-1] for r in rows)+905,'entry',result['entry_m'])
        results.append(result)
    for key,records in [('epochs',checks),('trials',trials)]:
        with (folder/('arrival-'+key+'.csv')).open('w',newline='') as f:
            writer=csv.DictWriter(f,fieldnames=list(records[0]),lineterminator='\n')
            writer.writeheader()
            writer.writerows(records)
    (folder/'arrival-data.js').write_text("'use strict';\n// Generated by research/pack_arrival.py\nconst ArrivalData="+
        json.dumps(results,allow_nan=False,separators=(',',':')).replace('},{','},\n{')+
        ";\nif(typeof module==='object')module.exports=ArrivalData;\n",encoding='utf8')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    for key in ['folder','kernels']:parser.add_argument('--'+key,type=Path,required=True)
    parser.add_argument('names',nargs='+')
    package(parser.parse_args())
