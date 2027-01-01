"""Retarget the first Enceladus encounter and all subsequent returns."""
from integrated_fit import *
from end_to_end import read_fit

def inner(batch,folder,name):
    mode,_,prior=name.partition('+')
    d=reference()
    m=np.flatnonzero(np.array(d['events'])=='Tethys')[-4]
    x={k:v[m:] for k,v in d.items()}
    if prior:
        p=read_fit(folder,prior)
        g=(p['t'],p['y'],p['j'],p['b'])
    else:
        g,_=mesh(batch,x)
    a=prepare(batch,g,x['y'][0,3:]-x['dv'][0])
    a.step_seconds=8.
    a.max_offset=3.
    if mode=='turn':a.step_seconds=18.
    if mode=='gentle':a.max_offset=1.
    out=solve(a,135,45,.7)
    assert norm(out['y'][-1]-d['y'][-1])<1e-7
    print('Inner savings',1000*(sum(norm(x['dv'],axis=1))-sum(norm(out['dv'],axis=1))),flush=True)
    np.savez(folder/('chain-'+name+'.npz'),**out,b=a.b)

if __name__=='__main__':
    args=options()
    batch=setup(args)
    for name in args.names:inner(batch,args.folder,name)
