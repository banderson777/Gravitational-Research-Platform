"""Independent SPICE-driven restricted N-body test of Enceladus optimizer exports.
Run from the repository root. See research/enceladus-nbody.md for inputs and limits.
Distances km, seconds TDB past J2000, ECLIPJ2000. No tracking observations.
"""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import numpy as np
from numpy.linalg import norm
from scipy.integrate import solve_ivp
from scipy.optimize import root, minimize_scalar
from scipy.spatial.transform import Rotation
import spiceypy as sp

ROOT = Path(__file__).resolve().parents[1]
D = 86400.
IDS = [10, 1, 2, 399, 301, 4, 599, 501, 502, 503, 504, 7, 8, 9,
       601, 602, 603, 604, 605, 606, 607, 608, 609, 699]
MOONS = dict(Titan=606, Rhea=605, Dione=604, Tethys=603, Enceladus=602)
RADII = {601:198.2, 602:252.1, 603:531.1, 604:561.4, 605:763.8, 606:2574.73,
         607:180., 608:734.5, 609:106.5, 699:60268.}
FRAME = 'ECLIPJ2000'
GM = {}
def unit(x):
    return x / norm(x)

def state(i,t,base=0):
    return sp.spkgeo(i,float(t),FRAME,base)[0]

def utc(t):
    return sp.et2utc(t,'ISOC',3)+'Z'

def load(folder):
    files = ['jup365.bsp','sat441.bsp','de440s.bsp','gm_de440.tpc','naif0012.tls']
    aliases = {'de440s.bsp':'lunar-de440s.bsp','naif0012.tls':'leap.tls'}
    checksums = {'jup365.bsp':'9dcee11a333945310db8b76eb695fc9c','sat441.bsp':'0d081d7e58504450cf2aa0b151a36b41'}
    hashes = {}
    for name in files:
        path = folder/name
        if not path.exists() and name in aliases:
            path = folder/aliases[name]
        with path.open('rb') as f:
            digest = hashlib.file_digest(f, 'md5').hexdigest()
        if name in checksums and digest != checksums[name]:
            raise ValueError('Incomplete or changed JPL file: '+name)
        hashes[name] = digest
        sp.furnsh(str(path))
    # DE440s loads last to set the system barycenters consistently.
    for i in IDS:
        GM[i] = sp.bodvcd(i,'GM',1)[1][0]
    return hashes

def pole(ra,dec):
    return sp.pxform('J2000',FRAME,0) @ sp.radrec(1.,np.radians(ra),np.radians(dec))

class Gravity:
    """Interpolate SPICE positions on a uniform grid, then sum the moving masses."""
    def __init__(self, folder, hashes, t0, t1, step):
        self.h = step
        self.t0 = np.floor(t0/D)*D-10*step
        ts = np.arange(self.t0, t1+12*step, step)
        tag = hashlib.sha256(str((hashes,IDS,self.t0,len(ts),step,FRAME)).encode()).hexdigest()[:20]
        cache = folder/('ephem-'+tag+'.npy')
        if not cache.exists():
            table = np.empty((len(ts),len(IDS),3))
            for i,k in enumerate(IDS):
                table[:,i] = sp.spkpos(str(k),ts,FRAME,'NONE','0')[0]
            np.save(cache,table)
        self.tab = np.load(cache)
        self.mu = np.array([GM[i] for i in IDS])
        self.nodes = np.arange(-5,7)
        self.w = np.array([1,-11,55,-165,330,-462,462,-330,165,-55,11,-1])
        self.zs = pole(40.59487211316282-.05446847585274508*.45,83.53435144537646-.006334596069891454*.45)
        self.ze = pole(0,90)
        self.zj = pole(268.056595,64.495303)
        rng = np.random.default_rng(2038)
        errors = []
        for t in rng.uniform(t0,t1,64):
            ref = np.array([state(i,t)[:3] for i in IDS])
            errors.append(norm(self.xyz(t)-ref,axis=1))
        self.error = float(np.max(errors))
        print('Maximum sampled interpolation discrepancy (km)',self.error,flush=True)
        if self.error > .02:
            raise ValueError('Refine ephemeris grid')

    def xyz(self,t):
        f = (t-self.t0)/self.h
        i = int(f)
        x = f-i
        if i < 5 or i+6 >= len(self.tab):
            raise ValueError('Ephemeris cache does not cover this arc')
        if x == 0:
            return self.tab[i]
        a = self.w/(x-self.nodes)
        return ((a/a.sum()) @ self.tab[i-5:i+7].reshape(12,-1)).reshape(-1,3)

    @staticmethod
    def zonal(r,axis,gm,R,j2,j4,j6):
        rr = r@r
        d = np.sqrt(rr)
        u,s,b = r/d,(r@axis)/d,R*R/rr
        q = s*s
        # grad[-GM/r sum Jn (R/r)^n Pn(s)]
        f = j2*b*1.5*(5*q-1) + j4*b*b*15/8*(21*q*q-14*q+1) + j6*b**3*7/16*(429*q**3-495*q*q+135*q-5)
        g = j2*b*3*s + j4*b*b*2.5*s*(7*q-3) + j6*b**3*21/8*s*(33*q*q-30*q+5)
        return (gm/rr)*(f*u-g*axis)

    def acceleration(self,t,y,local):
        p = self.xyz(t)
        if local:
            p = p-p[-1]
        r = p-y[:3]
        d2 = np.einsum('ij,ij->i',r,r)
        a = (self.mu/(d2*np.sqrt(d2))) @ r
        if local:
            # Indirect acceleration of Saturn. No system GM in addition to moons.
            q = p[:-1]
            b = np.einsum('ij,ij->i',q,q)
            a -= (self.mu[:-1]/(b*np.sqrt(b))) @ q
        if d2[-1] < 1e15:
            a += self.zonal(-r[-1],self.zs,GM[699],60330.,.01629061510215236,-.0009351185734877162,.00008676367491774098)
        if d2[3] < 1e12:
            a += self.zonal(-r[3],self.ze,GM[399],6378.137,.00108262539,0.,0.)
        if d2[6] < 1e15:
            a += self.zonal(-r[6],self.zj,GM[599],71492.,.0146965063,-.0005866085,.0000342007)
        return np.concatenate((y[3:],a))

    def arc(self,t,y,end,local=True,tol=2e-11,cap=21600,events=None):
        sol = solve_ivp(lambda s,z:self.acceleration(t+s,z,local),(0.,end-t),y,
            method='DOP853',rtol=tol,atol=np.array([1e-7]*3+[1e-12]*3),
            max_step=cap,dense_output=local,events=events)
        if not sol.success:
            raise RuntimeError(sol.message)
        return sol


def seed(path):
    args = ['node',str(ROOT/'research/enceladus-seed.cjs')]
    if path:
        args.append(str(path))
    return json.loads(subprocess.check_output(args))

def setup(a):
    hashes = load(a.kernels)
    plan = seed(a.input)
    times = [sp.str2et(t[:-1]) for t in plan['epochs']]
    leg = plan['steps'][-1]
    end = times[2]+(leg['t']+leg['days']+3)*D
    model = Gravity(a.kernels,hashes,times[0]-D,end,a.grid)
    return hashes,plan,times,model

def options():
    p = argparse.ArgumentParser()
    p.add_argument('--kernels',type=Path, required=True)
    p.add_argument('--input',type=Path)
    p.add_argument('--grid',type=int,default=1800)
    p.add_argument('--output',type=Path,default=Path('validation.json'))
    return p.parse_args()


def cruise(plan,times,m,tol=3e-11,roll_deg=0.):
    """Four legs and twelve unknowns. Solve two six-state continuity conditions."""
    te,tj,ts = times
    ta,tb = .5*(te+tj),.5*(tj+ts)
    vi,vo = map(np.array,(plan['incoming'],plan['outgoing']))
    jrad,jtan = unit(vi-vo),unit(vi+vo)
    rj = plan['r']['clearance']+71492.
    re,rs = 6678.137,62668.
    z = unit(np.cross(*state(606,ts,699).reshape(2,3)))
    def unpack(w):
        # Free Earth excess vector with a prograde parking plane through it.
        e = np.array(plan['start'])+w[:3]
        c = 1/(1+re*(e@e)/GM[399])
        u = unit(e)
        er = -c*u+np.sqrt(1-c*c)*unit(np.cross(u,[0,0,1]))
        et = unit(u+c*er)
        earth = np.r_[er*re,et*np.sqrt(e@e+2*GM[399]/re)]
        rot = Rotation.from_rotvec(w[3:6])
        r = rj*np.exp(w[6])
        j = tj+w[8]*D
        speed = norm(vi)+w[7]
        jupiter = np.r_[r*rot.apply(jrad),rot.apply(jtan)*np.sqrt(speed**2+2*GM[599]/r)]
        # Start at the Titan node, optionally roll about the trial approach.
        s = np.array(plan['r']['incoming'])+w[9:]
        u = unit(s)
        base = unit(u-z*(u@z))
        c = 1/(1+rs*(s@s)/GM[699])
        q = c/(base@u)
        if abs(q)>=1:
            raise ValueError('No Saturn node at this approach angle '+str(w))
        sr = q*base-np.sqrt(1-q*q)*np.cross(z,base)
        if roll_deg:
            sr = Rotation.from_rotvec(np.radians(roll_deg)*u).apply(sr)
        st = unit(u-c*sr)
        saturn = np.r_[sr*rs,st*np.sqrt(s@s+2*GM[699]/rs)]
        return earth,jupiter,saturn,j

    def coast(i,t,y,end,eps):
        # Integrate in a translated inertial frame. Positions stay small at periapsis.
        ref = state(i,t)
        def rhs(dt,b):
            sc = b+ref
            sc[:3] += dt*ref[3:]
            a = m.acceleration(t+dt,sc,False)
            a[:3] = b[3:]
            return a
        sol = solve_ivp(rhs,(0.,end-t),y,method='DOP853',rtol=eps,
                        atol=1e-12,max_step=7*D)
        if not sol.success:
            raise RuntimeError(sol.message)
        out = sol.y[:,-1]+ref
        out[:3] += (end-t)*ref[3:]
        return out
    cache = {}
    def gaps(w,eps=tol):
        e,j,s,t = unpack(w)
        def leg(i,start,y,end):
            key = i,start,tuple(y),end,eps
            if key not in cache:
                cache[key] = coast(i,start,y,end,eps)
            return cache[key]
        return np.array([leg(399,te,e,ta)-leg(599,t,j,ta),
                         leg(599,t,j,tb)-leg(699,ts,s,tb)])
    def residual(w):
        return (gaps(w)/np.array([1e8]*3+[1.]*3)).ravel()
    def report(a):
        return [[float(norm(d[:3])),float(norm(d[3:])*1000)] for d in a]
    before = report(gaps(np.zeros(12)))
    print('Initial',before); fit = root(residual,np.zeros(12),options={'factor':0.01,'eps':1e-9,'xtol':1e-9,'maxfev':90})
    w = fit.x
    after = report(gaps(w))
    refined = report(gaps(w,tol/10))
    print('Cruise',fit.message,fit.nfev,before,after,refined)
    e,j,s,t = unpack(w)
    c3 = e[3:]@e[3:]-2*GM[399]/re
    return dict(c3=c3,injection=1000*(norm(e[3:])-np.sqrt(GM[399]/re)),
                jupiter=utc(t),clearance=norm(j[:3])-71492.,
                osculatingSaturn=np.sqrt(s[3:]@s[3:]-2*GM[699]/rs),
                earthState=e.tolist(),jupiterState=j.tolist(),saturnState=s.tolist(),
                initial=before,matched=after,refined=refined,rtol=tol,
                converged=bool(all(r<10 and v<.001 for r,v in after+refined)))


def encounter(plan,ts,k):
    """Independent finite periapses, oriented in each actual local moon plane."""
    final = k == len(plan['steps'])
    s = plan['steps'][-1 if final else k]
    time = ts+D*(s['t']+(s['days'] if final else 0))
    body = MOONS[s['to'] if final else s['moon']]
    b = state(body,time,699)
    radial = unit(b[:3])
    normal = unit(np.cross(b[:3],b[3:]))
    tangent = np.cross(normal,radial)
    if final:
        # A target point at the science radius, not a polar orbit insertion solve.
        h,vi,alpha,turn = plan['alt'],plan['excess'],0.,1.
    else:
        h,vi,alpha,turn = s['height'],s['u'],s['alpha'],s['turn']
    r = h+RADII[body]
    g = GM[body]/r
    sign = np.sign(turn)
    beta = alpha+sign*np.arcsin(1/(1+vi*vi/g))
    rp = sign*r*(np.cos(beta)*radial+np.sin(beta)*tangent)
    def velocity(angle,v):
        return np.sqrt(v*v+2*g)*(np.cos(angle)*tangent-np.sin(angle)*radial)
    inbound = velocity(beta,vi)
    # Apply the planned asymptotic vector trim in the frozen local frame.
    # At periapsis this is a specific physical realization, not a unique mapping.
    impulse = np.zeros(3)
    if not final:
        out = s['exit']
        pre = alpha+np.radians(turn)
        impulse = (s['out']*np.cos(out)-vi*np.cos(pre))*tangent - (s['out']*np.sin(out)-vi*np.sin(pre))*radial
    return time,body,b+np.r_[rp,inbound],np.r_[np.zeros(3),impulse]

def safety(m,epoch):
    radii = np.array(list(RADII.values()))
    def collision(dt,y):
        p = m.xyz(epoch+dt)
        d = p[-10:]-p[-1]-y[:3]
        return np.min(np.sqrt(np.einsum('ij,ij->i',d,d))-radii)
    collision.terminal = True
    collision.direction = -1
    return collision

def measure(m,start,sol,end,i,target):
    """Report fixed-time errors separately from the nearest pass in a local window."""
    last = sol.t[-1]
    ok = abs(last-(end-start))<.001
    if not ok:
        p = m.xyz(start+last)
        distance = norm(p[-10:]-p[-1]-sol.y[:3,-1],axis=1)
        hit = int(IDS[-10+np.argmin(distance-np.array(list(RADII.values())))])
        return dict(collision=hit,stopUTC=utc(start+last),miss=None,dv=None,altitude=None,offset=None)
    def d(dt):
        p = m.xyz(start+dt)
        return norm(sol.sol(dt)[:3]-(p[IDS.index(i)]-p[-1]))
    window = min(6*3600.,last*.25)
    ts = np.linspace(last-window,last,81)
    vals = [d(x) for x in ts]
    j = int(np.argmin(vals))
    best = minimize_scalar(d,bounds=(ts[max(0,j-1)],ts[min(80,j+1)]),method='bounded')
    closest,dt = min((best.fun,best.x),(vals[j],ts[j]))
    diff = sol.y[:,-1]-target
    return dict(collision=None,miss=norm(diff[:3]),dv=1000*norm(diff[3:]),
                altitude=closest-RADII[i],offset=dt-last,
                separation=norm(sol.y[:3,-1]-state(i,end,699)[:3]))

def leg(plan,ts,m,k,refined=False):
    t,i,y,kick = encounter(plan,ts,k)
    end,b,target,_ = encounter(plan,ts,k+1)
    sol = m.arc(t,y+kick,end,events=safety(m,t),
                tol=2e-12 if refined else 2e-11,cap=10800 if refined else 21600)
    s = plan['steps'][k]
    return dict(leg=k+1,moon=s['moon'],to=s['to'],utc=utc(end),height=s['height'],
                trim=1000*norm(kick[3:]),ratio=s['ratio'],**measure(m,t,sol,end,b,target))

def tour(plan,ts,m):
    rows = []
    for k,s in enumerate(plan['steps']):
        result = leg(plan,ts,m,k)
        rows.append(result)
        if k==0 or s['to']!=s['moon']:
            print('Encounter',result,flush=True)
    return rows


def saturn(plan,ts,m,cr):
    """Compare scheduled capture with retimed capture + six-state Titan targeting."""
    from scipy.optimize import brentq
    y = np.array(cr['saturnState'])
    s = plan['entry']
    t,_,target,trim = encounter(plan,ts,0)
    apo = ts+s['P']*D/2
    it = unit(y[3:])
    def outbound(burn,tol=2e-11):
        return m.arc(ts,y-np.r_[np.zeros(3),burn*it],apo,tol=tol,events=safety(m,ts))
    raw = outbound(s['soi'])
    rawY = raw.y[:,-1]
    desired = np.sqrt(GM[699]*(2/s['ra']-2/(s['ra']+s['per'])))
    normal = unit(np.cross(*state(606,ts,699).reshape(2,3)))
    radial = unit(y[:3])
    # Burn from the original two-body geometry, expressed in the targeted frame.
    raise0 = -desired*np.cross(normal,radial)+it*np.sqrt(GM[699]*(2/s['ra']-2/(s['ra']+62668.)))
    def result(v):
        return m.arc(apo,v,t,events=safety(m,apo))
    if raw.status==1:
        baseline = measure(m,ts,raw,t,606,target)
    else:
        baseline = measure(m,apo,result(rawY+np.r_[np.zeros(3),raise0]),t,606,target)
    print('Scheduled capture',baseline,flush=True)
    report = dict(scheduled=baseline,rawApoRadius=norm(rawY[:3]),plannedApoRadius=s['ra'])
    # Vary retrograde impulse until the outbound leg is at apoapsis on schedule.
    def f(b):
        sol = outbound(b)
        r,v = sol.y[:,-1].reshape(2,3)
        return -100 if sol.status else unit(r)@v
    lo,hi = s['soi']-.035,s['soi']+.035
    if f(lo)*f(hi)>=0:
        return dict(report,solved=False)
    burn = brentq(f,lo,hi,xtol=1e-12)
    a = outbound(burn).y[:,-1]
    print('Capture m/s, apoapsis',1000*burn,norm(a[:3]))
    # Solve for the apoapsis burn and the velocity at the fixed Titan passage.
    # The required arrival impulse is charged, never silently reset.
    mid = .5*(apo+t)
    def both(w,tol=2e-11,full=False):
        left = a+np.r_[np.zeros(3),raise0+w[:3]]
        right = target+np.r_[np.zeros(3),w[3:]]
        pre = m.arc(apo,left,mid,tol=tol,events=safety(m,apo))
        post = m.arc(t,right,mid,tol=tol,events=safety(m,t))
        if full:
            return pre,post
        diff = pre.y[:,-1]-post.y[:,-1]
        return diff/np.array([5e6]*3+[1]*3)
    fit = root(both,np.zeros(6),options={'factor':.05,'eps':1e-10,'maxfev':70})
    w = fit.x
    pre,post = both(w,2e-12,True)
    gap = pre.y[:,-1]-post.y[:,-1]
    adjust = norm(w[3:]-trim[3:])*1000
    solved = pre.status==post.status==0 and norm(gap[:3])<10 and norm(gap[3:])<1e-6
    report.update(solved=bool(solved),capture=burn*1000,raiseBurn=1000*norm(raise0+w[:3]),
                  reconnect=adjust,positionGap=norm(gap[:3]),velocityGap=1000*norm(gap[3:]),
                  apoState=a.tolist(),raiseVector=(raise0+w[:3]).tolist(),arrivalVelocity=(target[3:]+w[3:]).tolist())
    print('Titan targeting',report,flush=True)
    return report


def first_return(plan,ts,m,entry):
    """Free both endpoint velocities, constrain both encounter positions and times."""
    if not entry['solved'] or len(plan['steps'])<2:
        return None
    a,_,start,kick = encounter(plan,ts,0)
    b,_,end,exit_kick = encounter(plan,ts,1)
    start = start+kick
    mid = (a+b)/2
    def both(w,refine=False):
        opts = dict(tol=2e-12,cap=10800) if refine else {}
        l = m.arc(a,start+np.r_[np.zeros(3),w[:3]],mid,events=safety(m,a),**opts)
        r = m.arc(b,end+np.r_[np.zeros(3),w[3:]],mid,events=safety(m,b),**opts)
        return l,r
    def miss(w):
        l,r = both(w)
        return (l.y[:,-1]-r.y[:,-1])/np.array([1e6]*3+[1]*3)
    fit = root(miss,np.zeros(6),options={'eps':1e-12,'maxfev':160,'factor':.1})
    print('Return targeting',fit.nfev,fit.message)
    w = fit.x
    l,r = both(w,True)
    gap = l.y[:,-1]-r.y[:,-1]
    solved = l.status==r.status==0 and norm(gap[:3])<10 and norm(gap[3:])<1e-6
    report = dict(solved=bool(solved),positionGap=norm(gap[:3]),velocityGap=1000*norm(gap[3:]),
                departureChange=norm(w[:3])*1000,
                firstImpulse=norm(start[3:]+w[:3]-np.array(entry['arrivalVelocity']))*1000,
                secondImpulse=norm(w[3:]-exit_kick[3:])*1000,
                postFirst=(start[3:]+w[:3]).tolist(),preSecond=(end[3:]+w[3:]).tolist())
    if not solved:
        # Alternative powered case. Minimize the endpoint velocity changes at
        # each Newton iteration subject to closing just the midpoint position.
        # An explicit midcourse burn must then absorb the velocity discontinuity.
        w = np.zeros(6)
        for n in range(12):
            l,r = both(w)
            if l.status or r.status:
                break
            gap = l.y[:,-1]-r.y[:,-1]
            if norm(gap[:3])<.1:
                break
            jac = []
            for col in range(6):
                delta = w.copy()
                delta[col] += 1e-6
                if col<3:
                    v = m.arc(a,start+np.r_[np.zeros(3),delta[:3]],mid)
                    jac.append((v.y[:3,-1]-l.y[:3,-1])*1e6)
                else:
                    v = m.arc(b,end+np.r_[np.zeros(3),delta[3:]],mid)
                    jac.append((r.y[:3,-1]-v.y[:3,-1])*1e6)
            update = np.linalg.lstsq(np.array(jac).T,-gap[:3],rcond=None)[0]
            w += update*min(1.,.2/max(norm(update),1e-12))
        l,r = both(w,True)
        gap = l.y[:,-1]-r.y[:,-1]
        first = norm(start[3:]+w[:3]-np.array(entry['arrivalVelocity']))*1000
        second = norm(w[3:]-exit_kick[3:])*1000
        midburn = norm(gap[3:])*1000
        report['powered'] = dict(solved=bool(l.status==r.status==0 and norm(gap[:3])<10),
            positionGap=norm(gap[:3]),first=first,second=second,midburn=midburn,midpoint=utc(mid),
            total=first+second+midburn,postFirst=(start[3:]+w[:3]).tolist(),
            preSecond=(end[3:]+w[3:]).tolist(),midBurnVector=(-gap[3:]).tolist())
    return report


def bundle(hashes,plan,times,m,cr,entry,revisit,legs,refined):
    ts = times[2]
    for k,(row,fine) in enumerate(zip(legs,refined,strict=True)):
        s = plan['steps'][k]
        et,body,y,impulse = encounter(plan,ts,k)
        # Pack the nine states at the instant of the encounter for the browser.
        row.update(day=s['t'],duration=s['days'],alpha=s['alpha'],u=s['u'],
                   turn=s['turn'],exit=s['exit'],out=s['out'],start=utc(et),
                   states=[[round(x,8) for x in state(i,et,699)] for i in range(601,610)],
                   fineMiss=fine['miss'],fineDv=fine['dv'],fineCollision=fine['collision'])
        # Independent full-force reference for the one-hour local demonstrator.
        check = m.arc(et,y,et+3600,tol=1e-12,cap=120)
        row['reference'] = (check.y[:3,-1]-state(body,et+3600,699)[:3]).tolist()
    return dict(format=1,epochs=plan['epochs'],scienceAltitude=plan['alt'],
                protected=plan['protected'],hashes=hashes,gridSeconds=m.h,
                sampledError=m.error,gravity=GM,pole=m.zs.tolist(),radii=RADII,
                cruise=cr,entry=entry,revisit=revisit,legs=legs)

def write(data,path):
    value = json.dumps(data,separators=(',',':'),allow_nan=False)
    if path.suffix == '.js':
        value = ("'use strict';\n// Generated by research/enceladus_nbody.py from NASA/JPL SPICE.\n"
                 +"const EnceladusSpice="+value.replace('},{"leg":','},\n{"leg":')
                 +";\nif(typeof module==='object')module.exports=EnceladusSpice;\n")
    path.write_text(value,encoding='utf8')

def main():
    a = options()
    hashes,plan,times,m = setup(a)
    ts = times[2]
    cr = cruise(plan,times,m)
    entry = saturn(plan,ts,m,cr)
    revisit = first_return(plan,ts,m,entry)
    rows = tour(plan,ts,m)
    refined = [leg(plan,ts,m,k,True) for k in range(len(rows))]
    report = bundle(hashes,plan,times,m,cr,entry,revisit,rows,refined)
    write(report,a.output)
    print('Saved',a.output,'with',len(rows),'independent encounter tests.')

if __name__ == '__main__':
    main()
