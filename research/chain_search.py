"""Refine branches jointly from the raise maneuver to the month-long orbit."""
from integrated_fit import *

def search(batch,folder,name):
    mode,key,lead=name.split('_')
    d=reference()
    if mode!='all':raise ValueError('Expected all')
    stop=len(d['t'])-1
    sat,g,v,keep=start(batch,d,key,int(lead),stop)
    a=prepare(batch,g,v)
    a.coast[:]=True
    a.coast[keep]=False
    a.coast[:a.j[4]]=False
    a.coast[a.j[4]::8]=False
    a.step_seconds=18.
    a.max_offset=16.
    res=solve(a,175,45,.28)
    save(folder,name,sat,a,res)

if __name__=='__main__':
    args=options()
    batch=setup(args)
    for name in args.names:
        try:search(batch,args.folder,name)
        except (ValueError,RuntimeError,np.linalg.LinAlgError) as exc:print('Rejected',name,exc)
