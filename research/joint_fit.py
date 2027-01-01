"""Refine the linked moon flybys, keeping the chosen cruise and orbit boundaries."""
import json
import numpy as np
from joint_entry import history,options,GRID
from saturn_tour import Tour,init,nb,norm,D
from saturn_options import merge

def joins(folder,tag):
    return [q for key in GRID for q in json.loads((folder/('joins-'+key+'.json')).read_text())
            if q['tag']==tag and q['safe']]

def mesh(batch,d,terminal='Enceladus'):
    # Insert integration nodes on long coasts. Preserve every original impulse.
    t,y=d['t'],d['y']
    events=d['events'].copy()
    events[-1]=terminal
    idx=np.array([i for i,name in enumerate(events) if name in nb.MOONS])
    bodies=np.array([nb.MOONS[events[i]] for i in idx])
    spacing=np.repeat(np.diff(t[idx])/np.maximum(8,np.ceil(np.diff(t[idx])/
        np.array([{'Titan':3.,'Rhea':.5,'Dione':.3,'Tethys':.22,'Enceladus':.22}[events[i]]*D for i in idx[:-1]]))),np.diff(idx))
    count=np.ceil(np.diff(t)/spacing).astype(int)
    count=np.maximum(count,1)
    first=np.r_[0,count.cumsum()]
    ids=np.repeat(np.arange(len(count)),count)
    times=np.r_[t[ids]+(np.arange(len(ids))-first[ids])*np.diff(t)[ids]/count[ids],t[-1]]
    states=np.empty((len(times),6))
    states[first]=y
    # March along all original arcs together.
    for step in range(1,max(count)):
        k=first[:-1][count>step]+step
        args=np.column_stack((times[k-1]-batch.m.t0,times[k]-times[k-1],states[k-1]))
        out=np.empty((len(args),58))
        if batch.shoot(batch.table,len(batch.table),batch.m.h,*batch.coeffs,.14,len(args),args,out):
            raise ValueError('Invalid coast')
        states[k]=out[:,:6]
    return (times,states,first[idx],bodies),first

class Linked(Tour):
    def __init__(self,batch,entry,grid,d):
        self.initial,self.target=d['y'][0,:3],d['y'][-1]
        super().__init__(None,None,batch,dict(entry=entry),grid)
    def definitions(self):
        moon=self.ephem(self.t)
        self.y[self.j,:3]=moon[:,:3]+self.H[:,None]*self.axis+self.Z[:,None]*self.north
        # Keep initial Titan and final post-insertion state and dates locked.
        self.y[0,:3]=self.initial
        self.y[-1]=self.target
        return moon

def fit(ref,folder,tag):
    suffix=tag[-1] if tag[-1] in ('s','p') else ''
    sparse=bool(suffix)
    tag=tag.removesuffix(suffix)
    d=history(tag)
    grid,keep=mesh(ref.batch,d)
    candidates=joins(folder,tag)
    entry=min(candidates,key=lambda r:r['total'])
    a=Linked(ref.batch,entry,grid,d)
    a.fixed=False
    a.lock_end=True
    a.hours=4.
    a.safety[1:-1]=np.where(a.b[1:-1]==606,60.,20.)
    a.coast=np.ones(len(a.t),bool)
    a.coast[keep]=False
    if sparse:
        # Disallow small mid-course corrections while retaining the strongest
        # one or two interior controls in each leg as a minimum.
        limit=.002 if suffix=='p' else .0008
        a.coast[keep[norm(d['dv'],axis=1)<limit]]=True
        a.coast[a.j]=False
        for l,r in zip(a.j,a.j[1:]):
            ids=np.flatnonzero((keep>l)&(keep<r))
            best=ids[np.argsort(-norm(d['dv'][ids],axis=1))[:1 if suffix=='p' else 2]]
            a.coast[keep[best]]=False
    print(tag,len(a.t),'seed',entry['key'],entry['lead'],entry['full'])
    for it in range(180):
        # Re-select the entry against the current first powered departure.
        def objective(q):
            return q['capture']+q['raiseBurn']+1000*norm(a.y[0,3:]-q['arrivalVelocity'])
        entry=min(candidates,key=objective)
        a.arrival=np.array(entry['arrivalVelocity'])
        out=a.batch(a.t,a.y,.24)
        dv,gap=a.stats(out)
        eps=max(2.e-6,.00012*.96**it)
        a.freeze=it>=120
        a.penalty=min(10.,.85*1.07**max(0,it-120))
        if not it%15:
            print(it,entry['key'],entry['lead'],round(norm(dv,axis=1).sum()*1000+entry['capture']+entry['raiseBurn']+905,2),
                  'gap',round(max(gap),4),'min',round(min(out[:,53])-2574.73,2),flush=True)
        a.solve(out,max(2e-8,1.e-6*.976**it),eps,True)
    final=merge(a)
    final['b']=a.b
    minimum=np.min(final['out'][:,48:],axis=0)-np.array(list(nb.RADII.values()))
    print(tag,entry['key'],entry['lead'],minimum,'total',norm(final['dv'],axis=1).sum()*1000+entry['capture']+entry['raiseBurn']+905)
    np.savez(folder/('linked-'+tag+suffix+'.npz'),**final)

if __name__=='__main__':
    args=options()
    ref=init(args)
    for name in args.names:fit(ref,args.folder,name)
