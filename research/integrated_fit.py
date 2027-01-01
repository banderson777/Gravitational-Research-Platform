"""Link a paid Saturn arrival to the complete F21b tour and R01-plan orbit."""
import json
from resonance import read,np,nb,unit,Batch,D,options,norm,ss,mesh,merge
from joint_fit import Linked
from weak_returns import step
from saturn_tour import ROOT

def setup(args):
    hashes,_,_,m=nb.setup(args)
    bounds=json.loads((ROOT/'research/joint-boundaries.json').read_text())
    if any(cr['hashes']!=hashes for cr in bounds['cruises'].values()):
        raise ValueError('Cruise kernel mismatch')
    return Batch(args.library,m)

def reference():
    d=read('F21b')
    p={k:v.copy() for k,v in d.items()}
    data=json.loads((ROOT/'dist/resonance-data.js').read_text().split('=',1)[1].split(';')[0])
    plan=next(r for r in data['rows'] if r['id']=='R01-plan')
    v=np.array([plan['insert_'+k+'_ms'] for k in 'xyz'])/1000
    p['y'][-1,3:]+=v-p['dv'][-1]
    p['dv'][-1]=v
    return p

def entry(batch,base,key,lead):
    data=json.loads((ROOT/'research/joint-boundaries.json').read_text())
    cruise=data['cruises'][key]
    r=next(x for x in data['links'] if x['key']==key and x['tag']=='12' and x['lead']==lead)
    assert r['safe'] and cruise['converged'] and cruise['c3']<=100 and cruise['clearance']>=100000
    t0=cruise['epoch']
    y0=np.array(cruise['saturnState'])
    kick=-unit(y0[3:])*r['capture']/1000
    y0[3:]+=kick
    end=base['t'][2]
    apo=r['apo']
    # Integrate back from first Titan, preserving the two original boundary
    # states. Dense nodes allow the incoming asymptote to change in the fit.
    times=np.unique(np.r_[np.linspace(apo,end,62),end-np.array([3e3,1e4,3e4,7e4,150000])])
    state=np.r_[base['y'][2,:3],r['arrivalVelocity']]
    ys=[state]
    for a,b in zip(times[::-1],times[-2::-1]):
        state=step(batch,np.array([a]),state[None,:],b-a,.17)[0,:6]
        ys.append(state)
    ys[-1]=np.array(r['apoState'])
    ys[-1][3:]+=r['raiseVector']
    return dict(t=t0,y=y0,dv=kick),times,np.array(ys[::-1]),np.array(r['apoState'][3:])

def start(batch,base,key,lead,stop):
    sat,t,y,incoming=entry(batch,base,key,lead)
    d={k:v[2:stop+1] for k,v in base.items()}
    (ts,ys,j,b),keep=mesh(batch,d,base['events'][stop] if stop<len(base['t'])-1 else 'Enceladus')
    offset=len(t)-1
    # Index zero is the fixed apoapsis, using a placeholder body for
    # the existing moon-based mesh. Never count it as a Titan encounter.
    g=(np.r_[t[:-1],ts],np.vstack([y[:-1],ys]),np.r_[0,j+offset],np.r_[606,b])
    return sat,g,incoming,keep+offset

def prepare(batch,g,incoming):
    t,y,j,b=g
    a=Linked(batch,dict(arrivalVelocity=incoming),g,dict(y=y[[0,-1]]))
    a.hours,a.fixed,a.lock_end=5.,False,True
    a.north=unit(np.cross(a.axis,a.y[j,3:]-a.base[:,3:]))
    a.dz=ss.csr_matrix((a.north.ravel(),((j[:,None]*3+np.arange(3)).ravel(),np.repeat(np.arange(len(j)),3))),shape=(3*len(t),len(j)))
    a.safety[1:-1]=np.where(a.b[1:-1]==606,40.,9.)
    a.coast=np.zeros(len(t),bool)
    a.step_seconds=50.
    a.penalty=1.
    return a

def solve(a,freeze,tail,scale=1.):
    for it in range(freeze+tail):
        out=a.batch(a.t,a.y,.32)
        dv,gap=a.stats(out)
        if it%30==0:print(it,len(a.t),round(sum(norm(dv,axis=1))*1000,2),round(max(gap),4),
            np.round(np.min(out[:,48:54],axis=0)[1:]-np.array(list(nb.RADII.values()))[1:6],1),flush=True)
        a.freeze=it>=freeze
        a.penalty=min(10.,.85*1.07**max(0,it-freeze))
        if not a.freeze:
            for q,k in enumerate(a.j[1:-1],1):
                h=min(out[k-1:k+1,48+a.b[q]-601])-a.radii[q]
                pad=25. if a.b[q]==606 else 6.
                required=a.H[q]-a.low[q]+a.floor[q]+pad-h
                a.safety[q]=np.clip(.5*a.safety[q]+.5*required,pad,.48*a.h0[q])
        eps=max(1.e-6,.00024*.96**it)
        a.solve(out,max(1e-9,scale*1.e-7*.976**it),eps,True)
    return merge(a)

def save(folder,name,sat,a,res):
    m=np.min(res['out'][:,48:],axis=0)-np.array(list(nb.RADII.values()))
    cost=1000*(norm(sat['dv'])+sum(norm(res['dv'],axis=1)))
    print('RESULT',name,cost,m[1:6],m[-1],flush=True)
    np.savez(folder/('chain-'+name+'.npz'),**res,b=a.b,ts=sat['t'],ys=sat['y'],kick=sat['dv'])
