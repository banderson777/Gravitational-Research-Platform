"""Prescreen polar orbit orientations in the differential Saturn field."""
from boundary_fit import history,nb,np,norm,target,options
from inner_targets import coast

if __name__=='__main__':
    args=options()
    nb.load(args.kernels)
    d,_=history('J27')
    t=d['t'][-1]
    moon=nb.state(602,t,699)
    pole=nb.pole(40.59487211316282-.05446847585274508*.45,83.53435144537646-.006334596069891454*.45)
    tags=['_'.join(map(str,[a,b,h,p,c])) for a in range(-45,76,5) for b in range(0,46,5)
          for h in [25,40,65] for p in [250,400,500,600,700,800,900,1000,1100] for c in [-12,0,12]]
    x=np.array([target(t,q)-moon for q in tags])
    ids=coast(t,x,pole)
    # Direction and departure-position distance serve only to prioritize starts.
    u=d['y'][-1]-moon
    u[3:]-=d['dv'][-1]
    score=norm(x[:,3:]-u[3:],axis=1)*1000+.055*norm(x[:,:3]-u[:3],axis=1)
    best=ids[np.argsort(score[ids])]
    print(len(tags),len(best))
    (args.folder/'boundary-shortlist.txt').write_text('\n'.join(tags[k] for k in best))
    print([tags[k] for k in best[:30]])
