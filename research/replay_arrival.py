"""Independent adaptive arc replay from the packaged ephemeris and burn histories."""
from pathlib import Path
import argparse
import csv
import numpy as np
from numpy.linalg import norm
from saturn_tour import nb
from saturn_capture import screen
from types import SimpleNamespace

def replay(m,key,path,prefix='arrival'):
    with (path/(prefix+'-'+key+'.csv')).open() as f:
        rows=list(csv.DictReader(f))
    z=np.array([[float(r[k]) for k in 'tdb_s x_km y_km z_km vx_kms vy_kms vz_kms dx_ms dy_ms dz_ms'.split()] for r in rows])
    def arc(t,y,end):
        return m.arc(t,y,end,tol=8e-13,cap=5400).y[:,-1]
    t,y=z[:,0],z[:,1:7]
    incoming=y.copy()
    incoming[:,3:]-=z[:,7:]*.001
    # Match to the same interior point used by the entry solve.
    mid=t[1]+.55*(t[2]-t[1])
    checks=[arc(t[0],y[0],t[1])-incoming[1],arc(t[1],y[1],mid)-arc(t[2],incoming[2],mid)]
    for i in range(2,len(z)-1):
        checks.append(arc(t[i],y[i],t[i+1])-incoming[i+1])
    checks=np.array(checks)
    print(key,'entry (m, m/s)',norm(checks[:2,:3],axis=1)*1000,norm(checks[:2,3:],axis=1)*1000)
    print(key,'tour max (m, m/s)',norm(checks[2:,:3],axis=1).max()*1000,norm(checks[2:,3:],axis=1).max()*1000)
    print('Terminal speed',1000*norm(incoming[-1,3:]-nb.state(602,t[-1],699)[3:]))
    # Continue the final arc from its independently propagated endpoint.
    actual=y[-1]+checks[-1]
    end=t[-1]
    if rows[-1]['event']=='Match':
        from inner_fit import branches
        q=branches()[0]
        assert q['entry']==end
        actual=m.arc(end,actual,q['epoch'],tol=8e-13,cap=120).y[:,-1]
        end=q['epoch']
        print('Polar position difference (m)',1000*norm(actual[:3]-q['state'][:3]))
    test=screen(SimpleNamespace(batch=SimpleNamespace(m=m)),end,actual if prefix=='inner' else y[-1])
    print(test)
    if prefix=='inner':
        assert test['hours']==48 and test['south']>=2

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--kernels',type=Path,required=True)
    p.add_argument('--folder',type=Path,default=nb.ROOT/'research')
    p.add_argument('--prefix',choices=['arrival','joint','rhea','inner'],default='arrival')
    p.add_argument('ids',nargs='+')
    args=p.parse_args()
    args.input,args.grid=None,1800
    m=nb.setup(args)[-1]
    for key in args.ids:replay(m,key,args.folder,args.prefix)
