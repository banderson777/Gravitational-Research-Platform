"""Retarget the last leg, then propagate each paid capture for 48 hours."""
import argparse
import csv
import json
from pathlib import Path
import numpy as np
from numpy.linalg import norm
import saturn_options as so
from saturn_tour import nb, unit

R = nb.RADII[602]

def target(a,d,lead):
    t,y,dv = d['t'],d['y'],d['dv']
    end = t[-1]
    moon = nb.state(602,end,699)
    # Cut at a chosen lead time before arrival, after the final encounter.
    # Keep all earlier impulses. Pay the complete replacement trim.
    start = max(end-lead*3600,t[d['j'][-2]]+600)
    k = np.searchsorted(t,start)
    coast = a.batch(np.array([t[k-1],start]),y[k-1:k+1],.045)[0]
    state = coast[:6]
    coarse = a.batch(np.array([t[k-1],start]),y[k-1:k+1],.09)[0]
    before = norm(coarse[:3]-state[:3])*1000
    change = norm(coarse[3:6]-state[3:])*1000
    v = y[-1,3:]-dv[-1]-moon[3:]
    pole = a.batch.m.zs
    axis = unit(pole-(pole@unit(v))*unit(v))
    radial = unit(y[-1,:3]-moon[:3])
    # Continue a differential correction from the original to a polar aim point.
    for sign in [-1,1]:
        trial = state.copy()
        for u in np.linspace(0.,1.,11):
            point = moon[:3]+(R+25)*unit((1-u)*radial+u*sign*axis)
            for _ in range(10):
                o = a.batch(np.array([start,end]),np.array([trial,trial]),.12)[0]
                err = point-o[:3]
                if norm(err)<1.e-4:break
                trial[3:] += np.linalg.solve(o[6:42].reshape(6,6).T[:3,3:],err)
            else:
                print('aim error',u,norm(err))
                break
        else:
            fine = a.batch(np.array([start,end]),np.array([trial,trial]),.045)[0]
            gap = max(before,norm(fine[:3]-point)*1000)
            vel = max(change,norm(fine[3:6]-o[3:6])*1000)
            print('arrival',gap,vel,fine[49]-R)
            if gap>=1 or vel>=.001 or fine[49]-R<10:continue
            u = fine[3:6]-moon[3:]
            tangent = unit(u-axis*(axis@u))
            inc = np.degrees(np.arccos(np.clip(np.cross(sign*axis,tangent)@pole,-1,1)))
            if not 76.3<=inc<=128.1:continue
            approach = np.minimum(coast[48:],fine[48:])
            yield sign,approach,k,start,trial,trial[3:]-state[3:],point,fine[3:6],tangent,inc,gap,vel

def screen(a,end,y):
    def stop(s,z):
        h = norm(z[:3]-nb.state(602,end+s,699)[:3])-R
        return min(h-10,1250-h)
    stop.terminal = True
    sol = a.batch.m.arc(end,y,end+172800,cap=240,events=stop)
    tm = np.linspace(0,sol.t[-1],int(sol.t[-1]/60)+2)
    r = sol.sol(tm)[:3].T-np.array([nb.state(602,end+s,699)[:3] for s in tm])
    h = norm(r,axis=1)-R
    lat = np.degrees(np.arcsin(np.clip(unit(r)@a.batch.m.zs,-1,1)))
    south = int(np.sum((lat[:-1]>-75)&(lat[1:]<=-75)))+int(lat[0]<=-75)
    return dict(hours=sol.t[-1]/3600,low=min(h),high=max(h),south=south)

def report(a,d,plan,name,folder,leads=None):
    t,y,j,dv = (d[key] for key in ('t','y','j','dv'))
    end = t[-1]
    moon = nb.state(602,end,699)
    rows = []
    if leads is None:
        leads = [6,8,10,12,14,16,18,20,22,24,26] if name.startswith('short') else [8,14,20]
    trials = ((lead,*shot) for lead in leads for shot in target(a,d,lead))
    for lead,sign,approach,k,start,state,trim,point,incoming,tangent,inc,gap,vel in trials:
        burns = np.r_[norm(dv[:k],axis=1),norm(trim)]*1000
        minimum = np.minimum(approach,d['out'][:k-1,48:].min(axis=0))-np.array(list(nb.RADII.values()))
        if not (all(minimum>0) and all(minimum[2:5]>=100) and minimum[5]>=1500 and minimum[9]>=90000):continue
        for apo in [25,35,40,45,50,75,100,200,350,600,1000]:
            speed = np.sqrt(nb.GM[602]*(2/(R+25)-2/(2*R+25+apo)))
            post = np.r_[point,moon[3:]+speed*tangent]
            insert = post[3:]-incoming
            q = screen(a,end,post)
            rows.append(dict(**q,sign=sign,lead=lead,minimum=minimum.tolist(),apo=apo,inc=inc,trim=1000*norm(trim),tour=sum(burns),
                insertion=1000*norm(insert),count=len(burns),large=int(sum(burns>=.1)),
                gap=max(max(d['gap'][:k-1]),gap),velocity=max(max(d['vel'][:k-1]),vel),
                patch=[start,*state,*trim,*post,*insert]))
    if not rows:raise ValueError('No corrected terminal aim point')
    minimum = np.min([r['minimum'] for r in rows],axis=0)
    ss = plan['steps']
    summary = dict(utc=nb.utc(end),legs=len(ss),clear=True,minimum=minimum.tolist(),
        encounters=[sum(s['moon']==m for s in ss) for m in so.st.NAMES[:-1]],
        original=sum(norm(dv,axis=1))*1000,rows=rows)
    print(name,summary['clear'],summary['encounters'],minimum.round(1))
    for r in rows:
        if r['hours']==48:print(round(r['inc'],1),r['apo'],round(r['hours'],1),r['south'],round(r['tour'],1),round(r['insertion'],1),r['large'])
    (folder/(name+'.json')).write_text(json.dumps(summary,allow_nan=False),encoding='utf8')
    with (folder/('options-'+name+'.csv')).open('w',newline='',encoding='utf8') as f:
        w = csv.writer(f,lineterminator='\n')
        w.writerow('node leg from to tdb_s x_km y_km z_km vx_kms vy_kms vz_kms dx_kms dy_kms dz_kms'.split())
        for i in range(max(r['count'] for r in rows)-1):
            l = np.searchsorted(j,i,side='right')
            s = ss[l-1]
            w.writerow([i,l,s['moon'],s['to'],t[i],*y[i],*dv[i]])

if __name__=='__main__':
    p = argparse.ArgumentParser()
    for key in ['kernels','library','folder']:
        p.add_argument('--'+key,required=True,type=Path)
    p.add_argument('case')
    p.add_argument('--keep',type=int,default=4)
    args = p.parse_args()
    a,plan = so.prepare(args)
    name = args.case+str(args.keep)
    report(a,np.load(args.folder/(name+'.npz')),plan,name,args.folder)
