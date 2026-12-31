"""Adaptive replay of the lowest-cost screened tour from exported vectors."""
import argparse
import csv
from pathlib import Path
import numpy as np
from numpy.linalg import norm
import saturn_tour as st
from saturn_tour import nb
from saturn_capture import screen

def main():
    p = argparse.ArgumentParser()
    for key in ['kernels','library','folder']:
        p.add_argument('--'+key,required=True,type=Path)
    args = p.parse_args()
    args.input,args.grid = None,1800
    a = st.init(args)
    with (args.folder/'options-captures.csv').open() as f:
        valid = [q for q in csv.DictReader(f) if float(q['hours'])==48 and int(q['south'])>=2
                 and float(q['gap'])<1 and float(q['velocity'])<.001]
    q = min(valid,key=lambda r:float(r['tour'])+float(r['insertion']))
    with (args.folder/('options-'+q['key']+'.csv')).open() as f:
        shots = [list(map(float,r[4:])) for r in list(csv.reader(f))[1:int(q['count'])]]
    end = nb.sp.str2et(q['utc'][:-1])
    def extract(names):
        return [float(q[k]) for k in names.split()]
    shots.append(extract('trim_tdb_s x y z vx vy vz dx dy dz'))
    shots.append([end,*extract('final_x final_y final_z final_vx final_vy final_vz insert_dx insert_dy insert_dz')])
    s = np.array(shots)
    assert norm(s[0,4:7]-s[0,7:]-a.arrival)<1e-8
    # CSV UTC is rounded to milliseconds. Recover the original final epoch
    # using the exact trim epoch and its integer-hour offset.
    t = s[-2,0]+3600*int(q['lead'])
    assert abs(t-end)<.001
    s[-1,0] = t
    checks = []
    for left,right in zip(s,s[1:]):
        sol = a.batch.m.arc(left[0],left[1:7],right[0],tol=5e-14,cap=2400)
        diff = sol.y[:,-1]-right[1:7]
        checks.append([norm(diff[:3])*1000,norm(diff[3:]+right[7:])*1000])
    print('Worst segment',int(np.argmax(np.array(checks)[:,0])))
    print('Maximum disagreement in m and m/s',np.max(checks,axis=0))
    print('Post-insertion',screen(a,t,s[-1,1:7]))

if __name__=='__main__':
    main()
