"""Numerical free flight and feedback-controlled operations after capture."""
from resonance import np,nb,norm,R,setup,options,unit
from weak_returns import step,tail
import json

def source(folder,key):
    if key.startswith('weak-'):
        with np.load(folder/(key+'.npz')) as f:return dict(f)
    return tail(folder,key)

def predict(batch,t,y,r,v,resolution,horizon):
    # Linearize the predicted eccentricity vector with the integrated STM.
    # Use only radial and along-track corrections. Regularization penalizes
    # large burns and preserves the size of the near-circular orbit.
    n=len(t)
    dt=horizon*3600.
    out=step(batch,t,y,dt,resolution)
    end=out[:,:6]-np.array([nb.state(602,s+dt,699) for s in t])
    phi=out[:,6:42].reshape(-1,6,6).transpose(0,2,1)
    x=unit(r)
    basis=np.stack([x,unit(np.cross(np.cross(r,v),r))],axis=2)
    jac=phi[:,:,3:]@basis
    def error(z):
        p,u=z[:,:3],z[:,3:]
        return np.cross(u,np.cross(p,u))/nb.GM[602]-unit(p)
    e=error(end)
    diff=np.stack([(error(end+1e-8*g)-error(end-1e-8*g))/2.e-8 for g in jac.transpose(2,0,1)],axis=2)
    jt=diff.transpose(0,2,1)
    sol=np.linalg.solve(jt@diff+65*np.eye(2),-jt@e[:,:,None])
    return (basis@sol)[:,:,0]

def run(batch,folder,keys,resolution=5.,suffix='',forecast=False,planned=False):
    plans=[]
    # Each route gets a no-thrust control, a delayed settling option, and
    # two directly targeted low orbits. Ballistic arrivals keep their coast.
    cases=[]
    mu=nb.GM[602]
    for name in keys:
        d=source(folder,name)
        et,v=d['t'][-1],d['y'][-1]
        moon=nb.state(602,et,699)
        rad,vel=(v-moon).reshape(2,3)
        axis=unit(rad)
        tangent=unit(vel-axis*(axis@vel))
        before=vel-d['dv'][-1]
        modes=['free','settle','delay'] if name.startswith('weak-') else ['free','settle','low','wide']
        if forecast:modes=['lead12','lead24']
        if planned:
            modes=['plan']
            with np.load(folder/('plan-'+name+'.npz')) as z:
                plans.append(z['y'])
                assert np.array_equal(z['t'],et+np.arange(361)*7200.) and norm(z['y'][0,:3]-v[:3])<1.e-8
        for mode in modes:
            state=v.copy()
            if forecast and not name.startswith('weak-'):
                state[3:]=moon[3:]+np.sqrt(mu/norm(rad))*tangent
            if mode in ('low','wide'):
                # A single replacement insertion at the same position.
                apo=38. if mode=='low' else 65.
                speed=np.sqrt(mu*(2/norm(rad)-2/(norm(rad)+R+apo)))
                state[3:]=moon[3:]+speed*tangent
            dv=state[3:]-moon[3:]-before
            cases.append(dict(name=name,mode=mode,et=et,state=state.tolist(),insertion_ms=1000*norm(dv),
                insert_vector_ms=(1000*dv).tolist(),hours=0.,low_km=norm(rad)-R,high_km=norm(rad)-R,
                visits=0,first48=0,burns=[],days=[],settle_ms=0.,keep_ms=0.))
    t=np.array([c['et'] for c in cases])
    y=np.array([c['state'] for c in cases])
    active=np.arange(len(cases))
    south=np.zeros(len(y),bool)
    for k in range(8641):
        if not len(active):break
        moon=np.array([nb.state(602,t[i],699) for i in active])
        rel=y[active]-moon
        radius=norm(rel[:,:3],axis=1)
        lat=rel[:,:3]@batch.m.zs/radius
        now=lat<-np.sin(np.radians(75))
        for local in np.flatnonzero(now&~south[active]):
            c=cases[active[local]]
            c['visits']+=1
            if k<=576:c['first48']+=1
        south[active]=now
        if planned and k%24==0 and k<8640:
            # Differential correction to the next two-hour waypoint.
            # Never reset position or velocity to a planned value.
            h=k//24
            trial=y[active].copy()
            trial[:,3:]=np.array([plans[i][h,3:] for i in active])
            target=np.array([plans[i][h+1,:3] for i in active])
            for iteration in range(2):
                check=step(batch,t[active],trial,7200.,resolution)
                error=target-check[:,:3]
                if norm(error,axis=1).max()<1e-6:break
                phi=check[:,6:42].reshape(-1,6,6).transpose(0,2,1)
                j=phi[:,:3,3:]
                jt=j.transpose(0,2,1)
                trial[:,3:]+=np.linalg.solve(jt@j+150.**2*np.eye(3),jt@error[:,:,None])[:,:,0]
            for i,delta,r in zip(active,trial[:,3:]-y[active,3:],radius):
                c=cases[i]
                if h==0:
                    dv=delta*1000+c['insert_vector_ms']
                    c.update(insertion_ms=norm(dv),insert_vector_ms=dv.tolist())
                    c['state'][3:]=(y[i,3:]+delta).tolist()
                else:
                    cost=norm(delta)*1000
                    c['keep_ms']+=cost
                    c['burns'].append(dict(hour=k//12,kind='keep',alt_km=r-R,cost_ms=cost,
                                         dx_ms=delta[0]*1000,dy_ms=delta[1]*1000,dz_ms=delta[2]*1000))
            y[active,3:]=trial[:,3:]
        if forecast and k%72==0 and k>0 and k<8640:
            for horizon in (12,24):
                sel=np.array([cases[i]['mode']=='lead'+str(horizon) and
                    (not cases[i]['name'].startswith('weak-') or cases[i]['settle_ms']>0)
                    for i in active])
                if not sel.any():continue
                ids=active[sel]
                corr=predict(batch,t[ids],y[ids],rel[sel,:3],rel[sel,3:],resolution,horizon)
                for i,delta,h in zip(ids,corr,radius[sel]-R):
                    c=cases[i]
                    delta*=min(1.,.003/max(norm(delta),1e-10))
                    cost=1000*norm(delta)
                    c['keep_ms']+=cost
                    c['burns'].append(dict(hour=k//12,kind='keep',alt_km=h,cost_ms=cost,
                                         dx_ms=delta[0]*1000,dy_ms=delta[1]*1000,dz_ms=delta[2]*1000))
                    y[i,3:]+=delta
        if k%12==0:
            for i,s,r in zip(active,rel,radius):
                c=cases[i]
                if k%288==0:
                    c['days'].append(dict(day=k//288,alt_km=r-R,visits=c['visits'],keep_ms=c['keep_ms'],
                                          settle_ms=c['settle_ms'],low_km=c['low_km'],high_km=c['high_km']))
                if forecast and (not c['name'].startswith('weak-') or c['settle_ms']>0):continue
                if planned or c['mode']=='free' or k==0 or k==8640:continue
                if c['name'].startswith('weak-') and k<(576 if c['mode']=='delay' else 144):continue
                # Each hour inspect the osculating apses. At low altitude
                # restore a near-circular orbit in the current orbital plane.
                v=s[3:]
                axis=s[:3]/r
                sma=1/(2/r-v@v/mu)
                ecc=norm(np.cross(v,np.cross(s[:3],v))/mu-axis)
                low=sma*(1-ecc)-R
                high=sma*(1+ecc)-R
                if r-R>135 or (low>=18 and high<=85 and sma>0):continue
                tangent=unit(v-axis*(axis@v))
                goal=42.
                delta=tangent*np.sqrt(mu*(2/r-2/(r+R+goal)))-v
                cost=1000*norm(delta)
                kind='settle' if not c['burns'] and (high>150 or sma<0) else 'keep'
                c[kind+'_ms']+=cost
                c['burns'].append(dict(hour=k//12,kind=kind,alt_km=r-R,cost_ms=cost,
                                     dx_ms=delta[0]*1000,dy_ms=delta[1]*1000,dz_ms=delta[2]*1000))
                y[i,3:]+=delta
        if k==8640:break
        out=step(batch,t[active],y[active],300.,resolution)
        y[active]=out[:,:6]
        t[active]+=300.
        alt=norm(out[:,:3]-np.array([nb.state(602,t[i],699)[:3] for i in active]),axis=1)-R
        low=out[:,49]-R
        for i,l,h in zip(active,low,alt):
            c=cases[i]
            c['low_km']=min(c['low_km'],l,h)
            c['high_km']=max(c['high_km'],h)
            c['hours']=(k+1)/12
        active=active[(low>=10)&(alt>=10)&(alt<=1250)]
    for name in keys:
        rows=[c for c in cases if c['name']==name]
        print(name,[(c['mode'],round(c['hours'],1),c['visits'],round(float(c['keep_ms']),1),round(float(c['settle_ms']),1)) for c in rows])
        (folder/('month-'+name+suffix+'.json')).write_text(json.dumps(rows,allow_nan=False))

if __name__=='__main__':
    args=options()
    names=args.names
    forecast=names[0] in ('forecast','verify')
    planned=names[0] in ('plan','repeat')
    fine=names[0] in ('fine','verify','repeat')
    run(setup(args),args.folder,names[1:] if fine or forecast or planned else names,2.5 if fine else 5.,
        ('-forecast' if forecast else '-plan' if planned else '')+('-fine' if fine else ''),forecast,planned)
