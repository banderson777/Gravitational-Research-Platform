"""Project the GRGM1200A perturbation field onto the continuous estimator quadrature."""
from pathlib import Path
import json, hashlib
from lro_common import cache, state, epoch, sp, np, obtain

root=Path(__file__).resolve().parents[1]
def data(name):
    return json.loads((root/'dist'/name).read_text().split('=',1)[1].split(';',1)[0])
model=data('afs-grail-data.js')['models']['grgm1200a']
pck=obtain('https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/moon_pa_de421_1900-2050.bpc','moon421.bpc')
assert hashlib.sha256(pck.read_bytes()).hexdigest()==data('afs-spice-index.js')['pck']['sha256']
sp.furnsh(str(pck))
sp.furnsh(str(obtain('https://naif.jpl.nasa.gov/pub/naif/generic_kernels/fk/satellites/moon_080317.tf')))
degree=model['degree']
assert degree==180
def potential(X):
    # Fully normalized real harmonics, no Condon-Shortley phase, degrees 2..180.
    x,y,z=X.T
    rho=np.hypot(x,y)
    r=np.hypot(rho,z)
    u=z/r
    lam=np.arctan2(y,x)
    q=1738/r
    cl=np.cos(lam)
    sl=np.sin(lam)
    C,S=np.ones_like(x),np.zeros_like(x)
    P=np.ones_like(x)
    total=np.zeros_like(x)
    coeff=model['coeff']
    for m in range(degree+1):
        if m:
            P=P*(rho/r)*q*np.sqrt(3 if m==1 else (2*m+1)/(2*m))
            C,S=C*cl-S*sl,S*cl+C*sl
        prev,a=0,P
        for l in range(m,degree+1):
            if l>m:
                f=np.sqrt((4*l*l-1)/(l*l-m*m))
                b=f*np.sqrt(((l-1)**2-m*m)/(4*(l-1)**2-1)) if l>m+1 else 0
                prev,a=a,q*(f*u*a-b*q*prev)
            if l>=2:
                k=l*(l+1)+2*m-6
                total+=a*(C*coeff[k]+S*coeff[k+1])
    return model['gm']*total/r

def sample(cadence):
    for j in range(672):
        for t in range(0,900,cadence):
            et=epoch+900*j+t+.5*cadence
            y=state(-85,et,301)
            rot=sp.pxform('J2000','MOON_PA_DE421',et)
            r=rot@y[:3]
            R=r/np.linalg.norm(r)
            N=np.cross(R,rot@y[3:])
            N/=np.linalg.norm(N)
            yield r,[R,np.cross(N,R),N]
def evaluate(pts,basis,h):
    a,b,c=basis.transpose(1,0,2)
    directions=np.array([a,b,c,a+b,a+c,b+c])
    n=len(pts)
    vals=potential(np.concatenate([pts[None],pts+h*directions,pts-h*directions]).reshape(-1,3)).reshape(13,n)
    grad=(vals[1:4]-vals[7:10])/(2*h)
    x,y,z,xy,xz,yz=(vals[1:7]+vals[7:]-2*vals[0])/h**2
    # Trace zero in free space. Use as a stencil and normalization sanity check.
    assert np.max(abs(x+y+z))<2e-12
    return np.array([x,y,(xy-x-y)/2,(xz-x-z)/2,(yz-y-z)/2,*grad]).T
def project(cadence):
    pts,basis=map(np.array,zip(*sample(cadence)))
    # Subdivide for cache locality. Retain the mean and first moment, avoiding
    # aliasing short-wavelength harmonics from two isolated point samples.
    f=np.vstack([evaluate(pts[j:j+1344],basis[j:j+1344],.1) for j in range(0,len(pts),1344)])
    assert np.max(abs((f[::509]-evaluate(pts[::509],basis[::509],.05))*scale))<.5
    f=f.reshape(672,-1,8)
    w=((np.arange(0,900,cadence)+cadence/2)/900-.5)*np.sqrt(12)
    mean=f.mean(axis=1)
    moment=(f*w[None,:,None]).mean(axis=1)
    return np.stack([mean-moment,mean+moment],axis=1).reshape(-1,8)
scale=np.array([1e11]*5+[1e8]*3)
values=project(15)
rows=np.rint(values*scale).astype(int)
print(rows.shape,rows.min(axis=0),rows.max(axis=0))
path=root/'dist/lro-gradients.js'
path.write_text("'use strict';\nconst LROGradients="+json.dumps(rows.tolist(),separators=(',',':'))+";\nif(typeof module==='object')module.exports=LROGradients;\n",encoding='utf8',newline='\n')
