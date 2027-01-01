"""Independent adaptive replay from the last two paid impulses."""
from ballistic_link import np,nb,json,options,init,energy,H,R,norm,screen,baseline

def replay(ref,q,base):
    m=ref.batch.m
    k=q['k']
    start,y,t,target,end=q['start'],np.array(q['y']),q['entry'],np.array(q['target']),q['epoch']
    assert start==base['t'][k]
    assert norm(y-base['y'][k]-np.r_[np.zeros(3),np.array(q['dv1'])/1000-base['dv'][k]])<1e-8
    match=m.arc(start,y,t,tol=8e-13,cap=600).y[:,-1]
    match[3:]+=np.array(q['dv2'])/1000
    gap=1000*norm(match[:3]-target[:3])
    dv=1000*norm(match[3:]-target[3:])
    x=match-nb.state(602,t,699)
    assert gap<1 and dv<.001 and energy(x)>0 and x[:3]@x[3:]<0
    # Do not reset the spacecraft state to the target after the match.
    arc=m.arc(t,match,end+48*H,tol=8e-13,cap=120)
    approach=arc.sol(end-t)
    test=screen(ref,end,approach)
    times=np.r_[np.arange(0,end-t,30),end-t+np.arange(0,48*H+1,30)]
    trajectory=arc.sol(times).T-np.array([nb.state(602,t+s,699) for s in times])
    h=norm(trajectory[:,:3],axis=1)-R
    ix=times>=end-t
    e=energy(trajectory[ix])
    print(q['id'],q['delay'],'join m, m/s',gap,dv,'polar miss m',1000*norm(approach[:3]-q['state'][:3]),
          'min altitude',min(h),'max post-pass altitude',max(h[ix]),'energy J/kg',min(e),max(e),test,flush=True)
    assert min(h)>10 and max(h[ix])<1250 and test['hours']==48 and test['south']>=2 and e[0]<0

if __name__=='__main__':
    args=options()
    ref=init(args)
    base=baseline()
    data=json.loads((nb.ROOT/'research/ballistic.json').read_text())
    for q in data['trials']:
        if 'change' in q:replay(ref,q,base)
