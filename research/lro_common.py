from pathlib import Path
import hashlib, sys, json, urllib.request, math
import numpy as np
import spiceypy as sp

cache = Path(sys.argv[1]).resolve()
cache.mkdir(parents=True, exist_ok=True)
rss = 'https://pds-geosciences.wustl.edu/lro/lro-l-rss-1-tracking-v1/lrors_0001/data/'
naif = 'https://naif.jpl.nasa.gov/pub/naif/'
sources = {}
def obtain(url, name=None):
    name = name or url.split('/')[-1]
    f = cache/name
    if not f.exists() and '--fetch' in sys.argv:
        urllib.request.urlretrieve(url, f)
    sources[name] = dict(url=url,sha256=hashlib.sha256(f.read_bytes()).hexdigest())
    return f

for key,name in [('lsk/naif0012.tls','leap.tls'),('spk/planets/de440s.bsp','lunar-de440s.bsp'),
                 ('pck/earth_620120_260806.bpc',None)]:
    sp.furnsh(str(obtain(naif+'generic_kernels/'+key,name)))
sp.furnsh(str(obtain(naif+'pds/data/lro-l-spice-6-v1.0/lrosp_1000/data/spk/lrorg_2012076_2012169_v01.bsp')))
radio=sp.georec(math.radians(115+20/60+55.2395/3600),math.radians(-29-2/60-44.7798/3600),.25047,6378.137,1/298.257223563)
laser=np.array([-2389.008,5043.332,-3078.526])
epoch=sp.str2et('2012-04-02T00:00:00')
c=sp.clight()
def state(body,t,origin=0):
    return sp.spkgeo(body,t,'J2000',origin)[0]
def station(site,t):
    offset=sp.pxform('ITRF93','J2000',t)@site
    return state(399,t)[:3]+offset,offset
def distance(x):
    return math.sqrt(x@x)
def light(ground,offset,sat,t):
    line=sat-ground
    r=distance(line)
    # Approximate neutral atmosphere and first-order static monopole path delays.
    excess=.0023/max(.1,line@offset/(r*distance(offset)))
    for body,gm in [(10,132712440041.28),(399,398600.4355),(301,4902.8)]:
        center=state(body,t)[:3]
        s=distance(ground-center)+distance(sat-center)
        excess+=2*gm/c**2*math.log((s+r)/(s-r))
    return (r+excess)/c

def predict(sec,down):
    # TDB-UTC variation evaluated apart from the large epoch to preserve precision.
    delta=sp.deltet(epoch+sec,'ET')-sp.deltet(epoch,'ET')
    et=epoch+sec+delta
    station0=radio if down else laser
    a,u=station(station0,et)
    lag=1.25
    sign=-1 if down else 1
    for _ in range(4):
        bounce=et+sign*lag
        sat=state(-85,bounce)[:3]
        lag=light(a,u,sat,bounce)
    los=(sat-a)/distance(sat-a)
    if down:
        up=lag
        for _ in range(4):
            b,w=station(radio,bounce-up)
            up=light(b,w,sat,bounce)
        los=.5*(los+(sat-b)/distance(sat-b))
        lag=.5*(lag+up-(sp.deltet(et,'ET')-sp.deltet(bounce-up,'ET')))
    else:
        lag+=delta
    return bounce-epoch,lag,los.tolist()
