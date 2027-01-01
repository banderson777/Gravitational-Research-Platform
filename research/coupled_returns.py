"""Joint shooting from Dione through seven leveraged Enceladus passes."""
from leveraged import baseline,options,nb,Linked,D,Batch,unit,np,norm
from joint_fit import mesh,merge
from scipy import sparse as ss

def setup(args):
    t=baseline('returns-best.csv')['t'][-1]
    hashes=nb.load(args.kernels)
    return nb.Gravity(args.kernels,hashes,t-850*D,t+55*D,1800)

def excess(d,k):
    r,v=(d['y'][k]-nb.state(602,d['t'][k],699)).reshape(2,3)
    u=v-d['dv'][k]
    return 1000*np.sqrt(max(0,u@u-2*nb.GM[602]/norm(r)))

def fit(batch,folder,name):
    case=name
    early=name.startswith('early-')
    name=name.removeprefix('early-')
    final=name.startswith('final-')
    name=name.removeprefix('final-')
    dense=name.startswith('dense-')
    name=name.removeprefix('dense-')
    safe=name.startswith('safe-')
    name=name.removeprefix('safe-')
    polish=name.startswith('refit-')
    tag,goal=name.removeprefix('refit-').split('-')
    d=baseline('returns-'+tag+'.csv')
    i=d['events'].index('Dione')
    span={k:v[i:] for k,v in d.items()}
    if polish:
        with np.load(folder/('coupled-return-'+tag+'-0.npz')) as last:
            span={k:last[k] for k in span}
        span['events']=span['events'].tolist()
    grid,keep=mesh(batch,span)
    a=Linked(batch,dict(arrivalVelocity=span['y'][0,3:]-span['dv'][0]),grid,span)
    a.hours,a.fixed,a.lock_end=2.,False,True
    a.step_seconds=40.
    a.safety[a.b==602]=45.
    a.safety[-1]=0.
    a.coast=np.ones(len(a.t),bool)
    a.coast[keep]=False
    f=np.flatnonzero(a.b==602)[0]
    j=a.j
    a.north=unit(np.cross(a.axis,a.y[j,3:]-a.base[:,3:]))
    a.dz=ss.csr_matrix((a.north.ravel(),((j[:,None]*3+np.arange(3)).ravel(),np.repeat(np.arange(len(j)),3))),shape=(3*len(a.y),len(j)))
    prefix=905+1000*sum(norm(d['dv'][:i],axis=1))
    start=excess(d,d['events'].index('Enceladus'))
    print(name,len(a.t),start)
    freeze=155
    if polish:
        start=excess(span,span['events'].index('Enceladus'))
        a.safety[a.b==602]=35.
        a.safety[-1]=0.
        a.step_seconds=24.
        # Open new steering opportunities between the established impulses.
        a.coast[::10]=False
        freeze=210
    if int(goal):
        a.coast[j[f-1]:j[f]:8]=False
        a.max_offset=8.
    if final:
        # Use the whole approach leg, with trust bounds set by time and
        # velocity. Let the fit relax quickly for small speed reductions.
        if hasattr(a,'max_offset'):del a.max_offset
        a.coast[j[f-1]:j[f+1]]=False
        a.step_seconds=45.
    if dense:
        # Permit all targeting burns on the Tethys to Enceladus leg and
        # the first return so compression preserves the inbound speed.
        a.coast[j[f-1]:j[f+1]]=False
        freeze=180
    if early:freeze=116
    for it in range(freeze+55):
        out=batch(a.t,a.y,.24)
        dv,gap=a.stats(out)
        if it%40==0:print(name,it,round(prefix+1000*sum(norm(dv,axis=1)),3),max(gap),flush=True)
        if safe and it<freeze:
            # Encounter epochs can drift off periapsis. Track the sampled
            # altitude shortfall on both sides, with clearance headroom.
            for q,k in enumerate(j[1:-1],1):
                h=min(out[k-1:k+1,48+a.b[q]-601])-a.radii[q]
                needed=a.H[q]-a.low[q]+108.-h
                a.safety[q]=max(10.,.65*a.safety[q]+.35*needed)
        a.freeze=it>=freeze
        a.penalty=min(10.,.85*1.07**max(0,it-freeze))
        if int(goal):
            a.speed_goal=(f,(start+(float(goal)-start)*min(1.,(it+1)/115))/1000,.35)
        a.solve(out,max(2e-8,1.e-6*.976**it),max(1e-6,.00012*.965**it),True)
    tail=merge(a)
    events=np.full(len(tail['t']),'Trim',dtype='U12')
    events[tail['j']]=[e for e in span['events'] if e!='Trim']
    tail['events']=events
    minimum=tail['out'][:,48:].min(axis=0)-np.array(list(nb.RADII.values()))
    print('RESULT',name,prefix+1000*sum(norm(tail['dv'],axis=1)),excess(tail,tail['j'][f]),minimum[:5])
    np.savez(folder/('coupled-return-'+case+'.npz'),**tail)

if __name__=='__main__':
    args=options()
    batch=Batch(args.library,setup(args))
    for name in args.names:
        try:fit(batch,args.folder,name)
        except (ValueError,RuntimeError,np.linalg.LinAlgError) as exc:print('Rejected',name,exc)
