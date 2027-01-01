"""Check the common Rhea boundary and archive both capture choices for each fit."""
import json
from boundary_fit import history,nb,norm,options,setup,np,R
from coupled_report import encounters,excess,writer,write_trace,ROOT

def variants(folder,name):
    with np.load(folder/('boundary-'+name+'.npz')) as data:tail=dict(data)
    with np.load(folder/('orbit-'+name+'.npz')) as data:post=dict(data)
    yield 'a',tail,post
    with np.load(folder/('orbit-week-'+name+'.npz')) as data:week=dict(data)
    for tag,source in [('b',post),('c',week)]:
        if 'y' not in source:continue
        post=source
        # Replacing the terminal impulse must preserve the incoming state.
        y,dv=tail['y'].copy(),tail['dv'].copy()
        y[-1],dv[-1]=post['y'],post['dv']
        assert norm(y[-1,:3]-tail['y'][-1,:3])<1e-7
        assert norm(y[-1,3:]-dv[-1]-tail['y'][-1,3:]+tail['dv'][-1])<1e-9
        yield tag,dict(tail,**{k:post[k] for k in ('low','high','south','hours')},y=y,dv=dv),post

def audit(name,key,d,i,tail,post):
    y,t,dv,j,events,out=(tail[k] for k in ('y','t','dv','j','events','out'))
    assert list(events[j])==['Rhea']*3+['Dione']*16+['Tethys']*12+['Enceladus']*7+['Insertion']
    assert np.all(np.diff(t)>0) and t[0]==d['t'][i] and norm(y[0,:3]-d['y'][i,:3])<1e-7
    assert norm(y[0,3:]-dv[0]-d['y'][i,3:]+d['dv'][i])<1e-8
    legs=encounters(tail,key,[(605,0,3),(604,3,19),(603,19,31),(602,31,38)])
    v=1000*norm(dv,axis=1)
    prefix=1000*sum(norm(d['dv'][:i],axis=1))
    m=out[:,48:].min(axis=0)-np.array(list(nb.RADII.values()))
    r,u=(y[-1]-nb.state(602,t[-1],699)).reshape(2,3)
    mu=nb.GM[602]
    h=np.cross(r,u)
    a=1/(2/norm(r)-u@u/mu)
    e=norm(np.cross(u,h)/mu-r/norm(r))
    issues=[]
    fly=[q['altitude_km'] for q in legs[-7:]]
    if max(tail['gap'])>=1 or max(tail['vel'])>=.001:issues.append('Continuity')
    if min(fly)<100 or max(fly)+R>950:issues.append('Flyby altitude')
    if min(m)<=0 or m[1]<10 or min(m[2:5])<100 or m[5]<1500 or m[9]<90000:issues.append('Clearance')
    if a<=0 or tail['hours']<48 or tail['south']<2:issues.append('Capture')
    row=dict(id=key,fit=name,choice={'a':'Joint','b':'Retuned','c':'Week search'}[key[-1]],passed=not issues,reason=', '.join(issues),
        prefix_ms=prefix,rhea_ms=sum(v[:j[2]]),handoff_ms=sum(v[j[2]:j[3]]),dione_ms=sum(v[j[3]:j[19]]),
        tethys_ms=sum(v[j[19]:j[31]]),returns_ms=sum(v[j[31]:-1]),insertion_ms=v[-1],through_ms=prefix+sum(v),
        rhea_utc=legs[2]['utc'],dione_utc=legs[3]['utc'],transfer_days=legs[2]['days'],dione_excess_ms=legs[3]['excess_ms'],
        arrival_utc=nb.utc(t[-1]),shift_s=t[-1]-d['t'][-1],first_excess_ms=excess(tail,j[31]),final_excess_ms=excess(tail,-1),
        peri_km=a*(1-e)-R,apo_km=a*(1+e)-R,low_km=float(tail['low']),high_km=float(tail['high']),
        hours=float(tail['hours']),visits=int(tail['south']),min_flyby_km=min(fly),min_rhea_km=m[4],min_dione_km=m[3],
        min_tethys_km=m[2],gap_m=max(tail['gap']),vel_ms=max(tail['vel']),samples=int(post['samples']),retained=int(post['retained']))
    full={k:np.concatenate([d[k][:i],tail[k]]) for k in d}
    return row,legs,full

def extend(batch,rows,traces):
    # Seven-day free flight from each passing capture. Stop each history
    # on the first sampled breach of the same altitude envelope.
    for row in rows:row['week_hours']=0.
    live=[row for row in rows if row['passed']]
    t=np.array([traces[r['id']]['t'][-1] for r in live])
    y=np.array([traces[r['id']]['y'][-1] for r in live])
    for k in range(7*288):
        if not live:break
        args=np.column_stack((t-batch.m.t0,np.full(len(t),300.),y))
        out=np.empty((len(args),58))
        if batch.shoot(batch.table,len(batch.table),batch.m.h,*batch.coeffs,.8,len(args),args,out):
            raise ValueError('Residence propagation failed')
        t+=300.
        h=norm(out[:,:3]-np.array([nb.state(602,s,699)[:3] for s in t]),axis=1)-R
        ok=(out[:,49]>=R+10)&(h<=1250)
        t,y=t[ok],out[ok,:6]
        live=[r for r,yes in zip(live,ok) if yes]
        for r in live:r['week_hours']=(k+1)/12

def report(args):
    from boundary_fit import Batch
    batch=Batch(args.library,setup(args))
    rows,legs,traces=[],[],{}
    for n,name in enumerate(args.names,1):
        d,i=history(name.split('@')[0].split('+')[-1])
        for tag,tail,post in variants(args.folder,name):
            key='F%02d%s'%(n,tag)
            row,passes,traces[key]=audit(name,key,d,i,tail,post)
            rows.append(row)
            legs.extend(passes)
            print(key,round(row['through_ms']+905,2),round(row['insertion_ms'],2),row['visits'],row['reason'])
    extend(batch,rows,traces)
    with (ROOT/'boundary-arcs.csv').open('w',newline='') as file:
        w=writer(file)
        for key,d in traces.items():write_trace(w,key,d)
    data=dict(rows=rows,legs=legs)
    (nb.ROOT/'dist/boundary-data.js').write_text("const BoundaryData="+json.dumps(data,separators=(',',':'),allow_nan=False)+
        ";\nif(typeof module==='object')module.exports=BoundaryData;\n")

if __name__=='__main__':report(options())
