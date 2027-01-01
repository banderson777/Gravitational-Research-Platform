"""Search the capture, raise and initial Titan resonances before full refitting."""
from integrated_fit import *

def tune(batch,folder,name):
    key,lead=name.split('_')
    d=reference()
    stop=np.flatnonzero(np.array(d['events'])=='Rhea')[0]
    sat,g,v,keep=start(batch,d,key,int(lead),stop)
    a=prepare(batch,g,v)
    a.step_seconds=65.
    a.coast[:]=False
    a.coast[:a.j[1]-7]=True
    a.coast[:a.j[1]:8]=False
    a.floor[-1]=100.
    a.low[-1]=a.floor[-1]+a.radii[-1]
    res=solve(a,160,65,1.0)
    save(folder,'first_'+name,sat,a,res)

if __name__=='__main__':
    args=options()
    batch=setup(args)
    for name in args.names:
        try:tune(batch,args.folder,name)
        except (ValueError,RuntimeError,np.linalg.LinAlgError) as exc:print('Rejected',name,exc)
