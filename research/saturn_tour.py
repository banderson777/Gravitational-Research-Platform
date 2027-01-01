"""Coupled finite-encounter multiple shooting for the 2038 Saturn tour.
See saturn-tour.md. Use the JPL files from enceladus-nbody.md. Units km, s.
"""
import argparse
import ctypes as ct
import json
import time
from pathlib import Path
import numpy as np
from numpy.linalg import norm
from scipy import sparse as ss
from scipy.sparse.linalg import spsolve
from scipy.integrate import DOP853
import spiceypy as sp
import enceladus_nbody as nb

ROOT = Path(__file__).resolve().parents[1]
D = 86400.
NAMES = ['Titan','Rhea','Dione','Tethys','Enceladus']
PERIOD = dict(zip(NAMES,[15.94542,4.517503,2.736916,1.887802,1.370218]))
def unit(a):
    return a/norm(a,axis=-1,keepdims=True)
def mv(A,x):
    return np.einsum('ijk,ik->ij',A,x)

class Batch:
    def __init__(self,path,m):
        self.lib = ct.CDLL(str(path.resolve()))
        self.shoot = self.lib.shoot
        ptr = np.ctypeslib.ndpointer(np.float64,flags='C_CONTIGUOUS')
        self.shoot.argtypes = [ptr,ct.c_int,ct.c_double,ptr,ptr,ptr,ptr,ptr,ct.c_double,ct.c_int,ptr,ptr]
        self.m = m
        self.table = np.ascontiguousarray(m.tab-m.tab[:, -1:, :])
        self.coeffs = [np.ascontiguousarray(x) for x in (m.mu,m.zs,DOP853.A,DOP853.B,DOP853.C)]
    def __call__(self,t,y,step):
        inputs = np.ascontiguousarray(np.column_stack([t[:-1]-self.m.t0,np.diff(t),y[:-1]]))
        out = np.empty((len(inputs),58))
        if self.shoot(self.table,len(self.table),self.m.h,*self.coeffs,step,len(inputs),inputs,out):
            raise ValueError('Invalid segment duration, singular state or uncovered ephemeris')
        return out

def orbit(plan,ts,boundaries=None):
    # Build bounded Kepler arcs for initial guesses only, matching each end
    # to its finite periapsis in the real instantaneous moon frame.
    epochs,states,marks,bodies = [],[],[],[]
    for j,s in enumerate(plan['steps']):
        t,i,initial,kick = nb.encounter(plan,ts,j)
        end,k,target,_ = nb.encounter(plan,ts,j+1)
        if boundaries is not None:
            if j==0:initial[:3]=boundaries[0][:3]
            if j+1==len(plan['steps']):target=boundaries[1].copy()
        marks.append(len(epochs))
        bodies.append(i)
        b = nb.state(i,t,699)
        X = unit(b[:3])
        Z = unit(np.cross(X,b[3:]))
        Y = np.cross(Z,X)
        mu = nb.GM[699]
        R = np.cbrt(mu*(PERIOD[s['moon']]*D/(2*np.pi))**2)
        v = (np.sqrt(mu/R)+s['out']*np.cos(s['exit']))*Y-s['out']*np.sin(s['exit'])*X
        seed = np.r_[R*X,v]
        T = end-t
        # A uniform mesh plus short segments around the fast close passes.
        n = max(7,7*(s['cycles']+int(s['moon']!=s['to'])))
        dt = T/n
        ds = np.arange(n+1)*dt
        for rev,moon in enumerate((i,k)):
            close = np.array([900.,4500.,18000.,53000.])*(3 if moon==606 else 1)
            close = close[close<.71*dt]
            ds = np.r_[ds,T-close if rev else close]
        ds.sort()
        arc = np.array([sp.prop2b(mu,seed,x) for x in ds])
        offsets = np.array([initial[:3]-arc[0,:3],target[:3]-arc[-1,:3]])
        arc[:,:3] += offsets[0]+(ds/T)[:,None]*(offsets[1]-offsets[0])
        arc[:,3:] += (offsets[1]-offsets[0])/T
        arc[0] = initial+kick
        epochs.extend(t+ds[:-1])
        states.extend(arc[:-1])
    marks.append(len(epochs))
    bodies.append(k)
    epochs.append(end)
    states.append(target)
    return np.array(epochs),np.array(states),np.array(marks),np.array(bodies)

def blocks(a):
    n = len(a)
    return ss.bsr_matrix((a,np.arange(n),np.arange(n+1)),shape=(3*n,3*n)).tocsr()

def columns(v):
    n = len(v)
    return ss.csr_matrix((v.ravel(),(np.arange(n*3),np.repeat(np.arange(n),3))),shape=(3*n,n))

class Tour:
    def __init__(self,plan,ts,batch,reference,mesh=None):
        self.ref = reference
        self.batch = batch
        t,y,j,b = orbit(plan,ts) if mesh is None else mesh
        self.t0,self.t,self.y,self.j,self.b = t.copy(),t,y,j,b
        self.arrival = np.array(reference['entry']['arrivalVelocity'])
        self.base = self.ephem(t)
        self.r0 = y[j,:3]-self.base[:,:3]
        self.h0 = norm(self.r0,axis=1)
        self.radii = np.array([nb.RADII[i] for i in b])
        self.floor = np.where(b==606,1500.,100.)
        self.floor[-1] = 25
        self.safety = np.full(len(j),20.)
        self.safety[[0,-1]] = 0
        self.Z = np.zeros(len(j))
        self.north = unit(np.cross(self.base[:,:3],self.base[:,3:]))
        self.low = self.radii+self.floor
        self.H = np.maximum(self.h0,self.low)
        self.axis = unit(self.r0)
        # Each date change is distributed through the intervening mesh.
        n = len(t)
        k = np.minimum(np.searchsorted(j,np.arange(n),side='right')-1,len(j)-2)
        f = (t-t[j[k]])/(t[j[k+1]]-t[j[k]])
        self.epoch = ss.csr_matrix((np.r_[1-f,f],(np.tile(np.arange(n),2),np.r_[k,k+1])),shape=(n,len(j)))
        self.free = np.setdiff1d(np.arange(n),j)
        self.dr = ss.eye(3*n,format='csr')[:,(self.free[:,None]*3+np.arange(3)).ravel()]
        self.dh = ss.csr_matrix((self.axis.ravel(),((j[:,None]*3+np.arange(3)).ravel(),np.repeat(np.arange(len(j)),3))),shape=(3*n,len(j)))
        self.dz = ss.csr_matrix((self.north.ravel(),((j[:,None]*3+np.arange(3)).ravel(),np.repeat(np.arange(len(j)),3))),shape=(3*n,len(j)))
        self.definitions()
    def ephem(self,t):
        return np.array([nb.state(int(i),et,699) for i,et in zip(self.b,t[self.j])])
    def definitions(self):
        moon = self.ephem(self.t)
        self.y[self.j,:3] = moon[:,:3]+self.H[:,None]*self.axis+self.Z[:,None]*self.north
        # Instantaneous 25 km polar circular target, normal to the local radial.
        axis = self.batch.m.zs
        north = unit(axis-(axis@self.axis[-1])*self.axis[-1])
        self.y[-1,3:] = moon[-1,3:]+north*np.sqrt(nb.GM[602]/self.H[-1])
        return moon

    def solve(self,out,damping,eps,moving):
        y,j,t = self.y,self.j,self.t
        n,l = len(y),len(j)
        yf = out[:,:6]
        phi = out[:,6:42].reshape(-1,6,6).transpose(0,2,1)
        inv = np.linalg.inv(phi[:,:3,3:])
        # Eliminate each starting velocity with the integrated transition
        # matrix. The remaining global least squares minimizes velocity jumps.
        U = -inv@phi[:,:3,:3]
        V = phi[:,3:,3:]@inv
        W = phi[:,3:,:3]+phi[:,3:,3:]@U
        defect = y[1:,:3]-yf[:,:3]
        left = y[:-1,3:]+mv(inv,defect)
        right = yf[:,3:]+mv(V,defect)
        jump = np.vstack((left,y[-1,3:]))-np.vstack((self.arrival,right))
        if not moving:
            y[:-1,3:] = left
            return
        moon = self.ephem(t)
        flow = y[:,3:].copy()
        # Interior nodes shift along the instantaneous velocity.
        flow[j] = moon[:,3:]
        L = self.epoch
        # Frozen-time position increments in the two endpoint frames.
        delta0 = columns(flow[:-1]-y[:-1,3:])@L[:-1]
        delta1 = columns(flow[1:]-yf[:,3:])@L[1:]
        space = ss.hstack((self.dr,self.dz,self.dh),format='csr')
        dx = ss.hstack([space[:-3],delta0],format='csr')
        dz = ss.hstack([space[3:],delta1],format='csr')
        a = blocks(U)@dx+blocks(inv)@dz
        b = blocks(W)@dx+blocks(V)@dz
        acc = y[-1,:3]*0
        acc[:] = (nb.state(602,t[-1]+1,699)[3:]-nb.state(602,t[-1]-1,699)[3:])/2
        at = ss.vstack([columns(out[:,42:45])@L[:-1],columns(acc[None,:])@L[-1:]])
        bt = ss.vstack([ss.csr_matrix((3,l)),columns(out[:,45:48])@L[1:]])
        zero = ss.csr_matrix((3,a.shape[1]))
        J = ss.vstack([a,zero])-ss.vstack([zero,b])+ss.hstack([ss.csr_matrix((3*n,space.shape[1])),at-bt])
        weights = (eps/np.hypot(norm(jump,axis=1),eps))**.5
        weights[-1] *= .98
        if hasattr(self,'coast'):
            weights[self.coast] = self.penalty
        reg = np.r_[np.full(self.dr.shape[1],damping),np.full(l,10*damping),np.full(l,10*damping),np.full(l,damping*2)]
        reg[-3*l] = reg[-2*l-1] = reg[-2*l] = reg[-l-1] = reg[-l] = 1.e3
        weights = weights.repeat(3)
        A = ss.diags(weights)@J
        rhs = -A.T@(weights*jump.ravel())
        mat = A.T@A+ss.diags(reg**2)
        if hasattr(self,'speed_goal'):
            # Soft constraint on the pre-impulse, moon-relative two-body
            # specific energy. Include moving-endpoint and moon acceleration.
            q,goal,strength = self.speed_goal
            k = j[q]
            body = int(self.b[q])
            mu = nb.GM[body]
            r = y[k,:3]-moon[q,:3]
            u = right[k-1]-moon[q,3:]
            acc = (nb.state(body,t[k]+1,699)[3:]-nb.state(body,t[k]-1,699)[3:])/2
            rows = slice(3*k,3*k+3)
            du = b[3*k-3:3*k]+ss.hstack([ss.csr_matrix((3,space.shape[1])),
                bt.tocsr()[rows]-columns(acc[None,:])@L[k:k+1]])
            dr = ss.hstack([space[rows],ss.csr_matrix((3,l))])
            scale = strength/max(.25,norm(u))
            residual = scale*(.5*(u@u-goal**2)-mu/norm(r))
            jac = scale*(ss.csr_matrix(u[None,:])@du+
                         mu/norm(r)**3*(ss.csr_matrix(r[None,:])@dr))
            mat += jac.T@jac
            rhs -= residual*jac.toarray().ravel()
        sol = spsolve(mat.tocsc(),rhs) if not self.freeze else np.r_[spsolve(mat.tocsc()[:-3*l,:-3*l],rhs[:-3*l]),np.zeros(3*l)]
        # Fix active altitude and time bounds before applying a trial step.
        bound = np.minimum(self.hours*3600, np.array([21600. if i==606 else getattr(self,'return_bound',7200.) if i==602 else 7200. for i in self.b]))
        lo = np.r_[-.5*self.h0-self.Z,self.low+self.safety-self.H,-bound-(t[j]-self.t0[j])]
        hi = np.r_[.5*self.h0-self.Z,self.h0*1.5-self.H,bound-(t[j]-self.t0[j])]
        lo[[0,l-1,l,2*l-1,2*l]]=hi[[0,l-1,l,2*l-1,2*l]]=0
        if getattr(self,'lock_end',False):lo[-1]=hi[-1]=0
        if self.fixed:
            lo[:] = hi[:] = 0.
        elif self.freeze:
            lo[:] = hi[:] = 0.
        elif damping<2.e-6:
            lo[-l:] = np.maximum(lo[-l:],-180.)
            hi[-l:] = np.minimum(hi[-l:],180.)
        mask = np.zeros(3*l,dtype=bool)
        for _ in range(7):
            old = sol[-3*l:]
            fixed = np.clip(old,lo,hi)
            new = np.abs(old-fixed)>1.e-7
            if not (new & ~mask).any():break
            mask |= new
            ids = np.flatnonzero(mask)+len(sol)-3*l
            diag = np.zeros(len(sol))
            diag[ids] = 1.e5
            rr = rhs.copy()
            rr[ids] += 1.e5*fixed[mask]
            sol = spsolve((mat+ss.diags(diag)).tocsc(),rr)
        sol[-3*l:] = np.clip(sol[-3*l:],lo,hi)
        dtime = L@sol[-l:]
        dx0 = (space@sol[:-l]).reshape(n,3)
        dvel = (a@sol).reshape(-1,3)+out[:,42:45]*dtime[:-1,None]
        fraction = min(1.,getattr(self,'step_seconds',600)/max(1.,abs(dtime).max()),.1/max(1e-5,norm(dvel,axis=1).max())) if norm(defect,axis=1).max()<50000 else .8
        if hasattr(self,'max_offset'):
            fraction=min(fraction,self.max_offset/max(1.,abs(sol[-3*l:-l]).max()),
                         .003/max(.003,norm(dvel,axis=1).max()))
        sol *= fraction
        dtime *= fraction
        dvel *= fraction
        dx0 *= fraction
        self.Z += sol[-3*l:-2*l]
        self.H += sol[-2*l:-l]
        self.t = t+dtime
        self.y[:-1,3:] = left+dvel
        self.y[:-1,:3] += dx0[:-1]+(flow[:-1]+.5*dvel)*dtime[:-1,None]
        self.definitions()

    def stats(self,out):
        dv = np.vstack([self.y[0,3:]-self.arrival,self.y[1:,3:]-out[:,3:6]])
        miss = norm(self.y[1:,:3]-out[:,:3],axis=1)
        return dv,miss

def init(args):
    hashes,p,t,m = nb.setup(args)
    data = (ROOT/'dist/enceladus-spice.js').read_text(encoding='utf8')
    ref = json.loads(data[data.index('{"format"'):data.rindex('}')+1])
    if ref['hashes']!=hashes or p['epochs']!=ref['epochs']:
        raise ValueError('Wrong kernel set or seed')
    return Tour(p,t[2],Batch(args.library,m),ref)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--kernels',required=True,type=Path)
    parser.add_argument('--library',required=True,type=Path)
    parser.add_argument('--grid',type=int,default=1800)
    parser.add_argument('--iterations',type=int,default=145)
    parser.add_argument('--freeze',type=int,default=52,help='Fix the encounter geometry after these joint iterations')
    parser.add_argument('--hours',type=float,default=6.,help='Date freedom in hours, capped at 6 for Titan and 2 elsewhere')
    parser.add_argument('--fixed',action='store_true',help='Retain original dates and target offsets except for the clearance buffer')
    parser.add_argument('--output',type=Path,default=Path('tour.npz'))
    args = parser.parse_args()
    args.input = None
    a = init(args)
    if args.hours<0 or args.iterations<1 or args.freeze<0:
        parser.error('Invalid optimizer limits')
    a.fixed = args.fixed
    a.hours = min(args.hours,6.)
    if args.fixed:
        a.H = np.maximum(a.low+a.safety,a.H)
        a.definitions()
    print(len(a.t),'nodes')
    for it in range(args.iterations+5):
        start = time.time()
        moving = it<args.iterations
        out = a.batch(a.t,a.y,.26 if moving else .10)
        dv,miss = a.stats(out)
        v = norm(dv,axis=1)*1000
        if it%10==0 or not moving:print(it,'sum',round(v.sum(),2),'max',round(v.max(),2),'miss',round(miss.max(),6),'min',round(out[:,57].min()),'dt',round(abs(a.t-a.t0).max()),'wall',round(time.time()-start,3),flush=True)
        if not moving and miss.max()<1e-4:
            np.savez(args.output,Z=a.Z,y=a.y,t=a.t,H=a.H,j=a.j,out=out,dv=dv)
            return
        eps = max(1.e-6,.001*.90**max(0,it-45),.1*.75**it)
        damp = max(4.5e-7,4.e-6*.81**it,8.e-7*.95**max(0,it-32))*min(1.,np.sqrt(eps/.001))
        a.freeze = args.fixed or it>=args.freeze
        a.solve(out,damp,eps,moving)
    raise RuntimeError('No converged point-to-point trajectory')

if __name__=='__main__':
    main()
