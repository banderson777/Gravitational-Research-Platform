"""Optimize a connected Dione–Tethys–Enceladus trajectory for each terminal state."""
import json
from rhea_refine import splice,np,norm,options,baseline,nb,init,mesh,Linked,merge

def original():
    return baseline('rhea-best.csv')

def branches():
    trials=json.loads((nb.ROOT/'research/ballistic.json').read_text())['trials']
    return sorted([r for r in trials if 'change' in r],key=lambda s:s['change'])

def history(folder,dtag,ttag,goal):
    base=original()
    parts=[np.load(folder/('inner-'+s+'.npz')) for s in (dtag,ttag) if s[1]!='x']
    d=splice(base,parts)
    if goal.startswith('b'):
        q=branches()[int(goal[1])]
        k=q['k']
        d=dict(t=np.r_[d['t'][:k],q['start'],q['entry']],
               y=np.vstack([d['y'][:k],q['y'],q['target']]),
               dv=np.vstack([d['dv'][:k],np.array([q['dv1'],q['dv2']])/1000]),
               events=np.concatenate([d['events'][:k],['Trim','Match']]))
    elif goal!='polar':
        p=json.loads((folder/'targets.json').read_text())[goal]
        d['y'][-2:]=p['states']
        d['dv'][-2:]=p['dv']
    return d

def charges(d):
    return 1000*norm(d['dv'],axis=1)

def solve(ref,folder,name):
    key=name.removeprefix('full-')
    dtag,ttag,goal=key.split('-')
    if name==key:
        d=history(folder,dtag,ttag,goal)
        i=np.flatnonzero(d['events']=='Dione')[7]
    else:
        # Reopen the first seven Dione returns as well.
        with np.load(folder/('coupled-'+key+'.npz')) as data:
            assert data['safe']
            d={k:data[k] for k in ('events','t','y','dv')}
        i=np.flatnonzero(d['events']=='Dione')[0]
    span={k:v[i:] for k,v in d.items()}
    grid,keep=mesh(ref.batch,span)
    a=Linked(ref.batch,dict(arrivalVelocity=span['y'][0,3:]-span['dv'][0]),grid,span)
    a.hours,a.fixed,a.lock_end=2.,False,True
    a.coast=np.ones(len(a.t),bool)
    a.coast[keep]=False
    # Permit an extra mid-leg trim on the last transfer to a weak approach.
    if goal.startswith('b') and name==key:
        a.coast[a.j[-2]:a.j[-1]:8]=False
    start=sum(charges(d))+905
    prefix=sum(charges(d)[:i])+905
    print(name,'seed',start,len(a.t),flush=True)
    for it in range(235):
        out=a.batch(a.t,a.y,.24)
        dv,gap=a.stats(out)
        if it%60==0:print(name,it,round(prefix+1000*sum(norm(dv,axis=1)),3),max(gap),flush=True)
        a.freeze=it>=180
        a.penalty=min(10.,.85*1.07**max(0,it-180))
        a.solve(out,max(2e-8,1.e-6*.976**it),max(1e-6,.00012*.965**it),True)
    tail=merge(a)
    minimum=tail['out'][:,48:].min(axis=0)-np.array(list(nb.RADII.values()))
    safe=min(minimum)>0 and minimum[1]>=10 and min(minimum[2:5])>=100 and minimum[5]>=1500 and minimum[9]>=90000
    tail_events=np.full(len(tail['t']),'Trim',dtype='U10')
    tail_events[tail['j']]=span['events'][[j for j,e in enumerate(span['events']) if e!='Trim']]
    tail['events']=tail_events
    final={k:np.concatenate([v[:i],tail[k]]) for k,v in d.items()}
    print('RESULT',name,sum(charges(final))+905,charges(final)[-1],minimum[:4],safe,flush=True)
    np.savez(folder/('coupled-'+name+'.npz'),**final,seed=start,minimum=minimum,safe=safe,
             gap=max(tail['gap']),vel=max(tail['vel']))

if __name__=='__main__':
    args=options()
    ref=init(args)
    for name in args.names:
        try:solve(ref,args.folder,name)
        except (RuntimeError,ValueError,np.linalg.LinAlgError,AssertionError) as exc:print('Rejected',name,exc)
