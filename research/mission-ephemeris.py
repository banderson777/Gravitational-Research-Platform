"""Rebuild the mission lab's offline ephemerides with NumPy, SpiceyPy and a kernel directory."""
from pathlib import Path
import hashlib, sys, json
import numpy as np
import spiceypy as sp
base=Path(sys.argv[1])
data={'sources':{},'planets':{},'tracks':{}}
def load(name,sha):
    path=base/name
    assert hashlib.sha256(path.read_bytes()).hexdigest()==sha
    data['sources'][name]=sha
    sp.furnsh(str(path))
load('leap.tls','678e32bdb5a744117a467cd9601cd6b373f0e9bc9bbde1371d5eee39600a039b')
load('lunar-de440s.bsp','c1c7feeab882263fc493a9d5a5b2ddd71b54826cdf65d8d17a76126b260a49f2')
start=sp.str2et('2027-01-01T00:00:00')
data['startET']=start
def states(target,center,et):
    return sp.spkezr(str(target),et,'ECLIPJ2000','NONE',str(center))[0]
# Heliocentric system barycenters. Use EMB and the analytic Moon offset in the browser.
for i,(name,span,n) in enumerate([('Mercury',16,14),('Venus',64,14),('Earth',64,12),('Mars',96,13),
    ('Jupiter',192,14),('Saturn',192,14),('Uranus',192,14),('Neptune',192,14),('Pluto',192,14)],1):
    count=int(np.ceil(47*365.25/span))
    def times(nodes):
        return start+86400*span*(np.arange(count)[:,None]+(1+nodes)/2)
    x=np.cos(np.pi*(np.arange(n)+.5)/n)
    y=states(i,10,times(x).ravel())[:,:3].reshape(count,n,3)
    c=np.einsum('ab,nbc->nca',np.linalg.inv(np.polynomial.chebyshev.chebvander(x,n-1)),y)
    c=np.rint(c*10).astype('int64')
    test=np.linspace(-1,1,25)
    truth=states(i,10,times(test).ravel())
    def err(coefs,scale,indices):
        approx=np.polynomial.chebyshev.chebval(test,coefs.transpose(2,0,1)).transpose(0,2,1).reshape(-1,3)*scale
        return round(float(np.max(np.linalg.norm(approx-truth[:,indices],axis=1))),6)
    errors=[err(c,.1,slice(3)),err(np.polynomial.chebyshev.chebder(c,axis=2),.2/(span*86400),slice(3,6))*1000]
    print(name,errors,flush=True)
    data['planets'][name]=[span,n,errors,c.ravel().tolist()]
for name,kernel,sha,epoch,center in [
  ('Jupiter','vgr2_jup230.bsp','9c00be3c83915f6c1fd8448d9266420e3c462e9d78e4c32b17145dac81529d5a','1979-07-09T22:00:00',5),
  ('Uranus','vgr2.ura182.bsp','22d012ab426273ffb22710238cfe4f7d0c63850225cc9e46b1f5aa40308cd880','1986-01-24T18:00:00',799)]:
    load(kernel,sha)
    ts=np.arange(-72,73)*3600
    rows=states(-32,center,sp.str2et(epoch)+ts)
    data['tracks'][name]={'epoch':epoch+'Z','kernel':kernel,'center':center,'states':np.round(rows,7).tolist()}
out=Path(__file__).resolve().parents[1]/'dist'/'mission-data.js'
out.write_text("const MissionData="+json.dumps(data,separators=(',',':'))+";\nif(typeof module==='object')module.exports=MissionData;\n",encoding='utf-8')
