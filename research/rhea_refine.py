"""Optimize across the joins and adjacent Rhea encounters."""
from rhea_fit import np,norm,init,options,baseline,Linked,nb
from joint_fit import mesh,merge

def splice(base,parts):
    """Work backwards. The shared node takes the next block's outgoing velocity."""
    d={k:np.array(v) for k,v in base.items()}
    last=len(d['t'])
    for p in reversed(parts):
        i,h=int(p['i']),int(p['h'])
        assert h<=last and p['safe'] and p['t'][0]==d['t'][i] and p['t'][-1]==d['t'][h]
        assert norm(p['y'][0,:3]-d['y'][i,:3])<1e-7 and norm(p['y'][-1,:3]-d['y'][h,:3])<1e-7
        last=i
        extra=p['dv'][-1]-base['dv'][h]
        d['dv'][h]+=extra
        for k in ['t','y','dv']:
            d[k]=np.concatenate((d[k][:i],p[k][:-1],d[k][h:]))
        events=np.full(len(p['t']),'Trim',dtype='U10')
        events[p['j']]=base['events'][i]
        d['events']=np.r_[d['events'][:i],events[:-1],d['events'][h:]]
    assert np.all(np.diff(d['t'])>0)
    return d

def refine(ref,folder,base,name):
    key=name.removeprefix('restart-')
    freeze=440 if key.startswith('long-') else 160
    if name.startswith('restart-'):
        parts=[np.load(folder/('polish-'+key+'.npz'))]
    else:
        keys=[] if key.removeprefix('long-')=='base' else key.removeprefix('long-').split('-')
        parts=[np.load(folder/('rhea-'+tag+'.npz')) for tag in keys]
    d=splice(base,parts)
    i,h=np.flatnonzero(np.array(base['events'])=='Rhea')[[0,16]]
    j=h+len(d['t'])-len(base['t'])
    span={k:v[i:j+1] for k,v in d.items()}
    grid,keep=mesh(ref.batch,span,'Rhea')
    a=Linked(ref.batch,dict(arrivalVelocity=span['y'][0,3:]-span['dv'][0]),grid,span)
    a.hours,a.fixed,a.lock_end=2.,False,True
    a.coast=np.ones(len(a.t),bool)
    a.coast[keep]=False
    for it in range(freeze+55):
        out=a.batch(a.t,a.y,.24)
        dv,gap=a.stats(out)
        if it%50==0:print(name,it,norm(dv,axis=1).sum()*1000,max(gap),flush=True)
        a.freeze=it>=freeze
        a.penalty=min(10.,.85*1.07**max(0,it-freeze))
        a.solve(out,max(2e-8,1.e-6*.976**it),max(1e-6,.00012*.965**it),True)
    out=merge(a)
    minimum=out['out'][:,48:].min(axis=0)-np.array(list(nb.RADII.values()))
    safe=(min(minimum)>0 and min(minimum[2:5])>=100 and minimum[5]>=1500 and minimum[9]>=90000)
    cost=1000*norm(out['dv'],axis=1).sum()
    original=1000*norm(base['dv'][i:h+1],axis=1).sum()
    print('RESULT',name,cost,original-cost,minimum[4],safe,flush=True)
    np.savez(folder/('polish-'+name+'.npz'),**out,i=i,h=h,safe=safe,minimum=minimum)

if __name__=='__main__':
    args=options()
    ref=init(args)
    for name in args.names:
        refine(ref,args.folder,baseline(),name)
