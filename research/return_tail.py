"""Reopen the final transfer while charging the velocity jump at flyby seven."""
from return_fit import FreeArrival,target
from leveraged import np,norm,options,setup,sparse_fit,screen,nb

def fit(ref,folder,tag):
    case,goal=tag.split('@')
    key='return-joint-'+case[5:]+'@25_30_25_650_13'
    head=np.load(folder/(key+'.npz'))
    seed=np.load(folder/(key+'-fit.npz'))
    i,k=seed['j'][-2],head['j'][-2]
    t,y=seed['t'][i:],seed['y'][i:]
    y[-1]=target(t[-1],goal)
    y[0,:3]=head['y'][k,:3]
    a=FreeArrival(ref.batch,dict(arrivalVelocity=head['y'][k,3:]-head['dv'][k]),
                  (t,y,np.array([0,len(y)-1]),np.array([602,602])),dict(y=y[[0,-1]]))
    a.hours,a.fixed,a.return_bound=12.,False,43200.
    a.step_seconds=100.
    path=folder/('return-'+tag+'-fit.npz')
    for it in range(407):
        moving=it<400
        out=a.batch(a.t,a.y,.245 if moving else .1)
        dv,gap=a.stats(out)
        if it%100==0:print(tag,it,1000*sum(norm(dv,axis=1)),a.t[-1]-a.t0[-1],max(gap),flush=True)
        if not moving and max(gap)<1e-4:
            np.savez(path,Z=a.Z,y=a.y,t=a.t,H=a.H,j=a.j,out=out,dv=dv)
            break
        eps=max(2e-6,.0003*.98**it,.005*.8**it)
        a.freeze=it>=345
        a.solve(out,max(2e-8,6e-7*.976**it),eps,moving)
    else:raise ValueError('Position fit')
    tail=sparse_fit(a,path,9)
    d={key:np.concatenate([head[key][:k],tail[key]]) for key in ('t','y','dv','gap','vel','out')}
    d['j']=np.r_[head['j'][:-1],len(d['t'])-1]
    test=screen(ref,d['t'][-1],d['y'][-1])
    minimum=d['out'][:,48:].min(axis=0)-np.array(list(nb.RADII.values()))
    print('RESULT',tag,sum(norm(d['dv'],axis=1))*1000,norm(d['dv'][-1])*1000,test)
    np.savez(folder/('return-'+tag+'.npz'),**d,minimum=minimum,ladder=head['ladder'],**test)

if __name__=='__main__':
    args=options()
    base,ref=setup(args)
    for name in args.names:fit(ref,args.folder,name)
