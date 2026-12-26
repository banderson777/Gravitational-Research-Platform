"""Generate per-track heights and genuine intersecting-track observations, in meters."""
from lro_common import cache, state, sp, np, json, epoch, hashlib
from pathlib import Path
import math,itertools
root='https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/'
index=json.loads((cache/'network-reduced.json').read_text())
sources=index['sources']
def product(file,relpath,slice_bounds=None):
    path=cache/file
    ref=dict(url=root+relpath,sha256=hashlib.sha256(path.read_bytes()).hexdigest())
    if slice_bounds:
        ref['byte_range_inclusive']=slice_bounds
    sources[file]=ref
    return path
product('lolardr.fmt','label/lolardr.fmt')
for suffix in ['lbl','img']:
    name='ldem_875s_20m.'+suffix
    demfile=product(name,'data/lola_gdr/polar/img/'+name)
dem=np.memmap(demfile,dtype='<i2',mode='r',shape=(7584,7584))
def terrain(x,y):
    i,j=3791.5+x/20,3791.5-y/20
    k,l=np.floor(i).astype(int),np.floor(j).astype(int)
    u,v=i-k,j-l
    return .5*((1-v)*((1-u)*dem[l,k]+u*dem[l,k+1])+v*((1-u)*dem[l+1,k]+u*dem[l+1,k+1]))

def norm(v):
    return np.sqrt(np.sum(v*v))
def make_track(name):
    path=product('pole-'+name,'data/lola_rdr/lro_sm_21/'+name,[150000*256,156000*256-1])
    a=np.fromfile(path,'<i4').reshape(6000,64)
    tt=a[:,2].astype(float)+a[:,3].astype(np.uint32)/2**32
    valid_time=(tt>epoch)&(tt<epoch+604800)&(a[:,8]>1.7e9)&(a[:,8]<2.0e9)
    if not np.any(valid_time):
        return
    et=tt+(sp.unitim(float(np.median(tt[valid_time])),'TDT','TDB')-np.median(tt[valid_time]))
    start,end=np.min(et[valid_time]),np.max(et[valid_time])
    if end-start>300:
        raise ValueError('Unexpected time span '+name)
    grid=np.arange(start,end+0.6,0.5)
    radii=[1000*norm(state(-85,t,301)[:3]) for t in grid]
    # First-order radial re-reference from the RDR orbit to the radio fit SPK.
    dr=np.interp(et,grid,radii)-.001*a[:,8]
    tracks=[]
    residual=[]
    for k in range(10,60,10):
        mask=valid_time&((a[:,k+9]&1279)==0)&(a[:,k+2]>1.70e9)&(a[:,k+2]<1.77e9)
        mask&=(a[:,k+1]<-876000000)&(a[:,k+1]>=-900000000)&(np.abs(a[:,k].astype(float))<=1800000000)
        lon,lat=np.deg2rad(a[mask,k:k+2].T*1e-7)
        radius=2*1737400*np.tan(np.pi/4+lat*.5)
        x,y=radius*np.sin(lon),radius*np.cos(lon)
        h=.001*a[mask,k+2]-1737400+dr[mask]
        if len(x)<20:
            continue
        tracks.append(np.column_stack([x,y,h]))
        residual.extend(terrain(x,y)-h)
    if len(residual)<100:
        return
    best=max(tracks,key=len)
    if norm(best[-1,:2]-best[0,:2])<5000:
        return
    t=float(np.median(et[valid_time])-epoch)
    r=np.median(residual)
    return dict(name=name,id=name[8:17],t=round(t,2),day=int(t//86400)+2,n=len(residual),dh=round(float(r),5),
                mad=round(float(np.median(np.abs(residual-r))),4),dr=round(float(np.median(dr[valid_time])),4),tracks=tracks)

def cross(a,b):
    return a[0]*b[1]-a[1]*b[0]
def segment(track,dirn,pos):
    i=np.searchsorted(track[:,3],pos@dirn)
    if not 0<i<len(track):
        return None
    return track[i-1,:3],track[i,:3]-track[i-1,:3]
def prepare(beam):
    v=beam[-1,:2]-beam[0,:2]
    u=v/norm(v)
    tags=beam[:,:2]@u
    if np.any(np.diff(tags)<=0):
        return None
    return np.column_stack([beam,tags]),u
def intersect(first,second):
    a,u=first
    b,v=second
    den=cross(u,v)
    if abs(den)<math.sin(math.radians(10)):
        return
    p=a[0,:2]+u*cross(b[0,:2]-a[0,:2],v)/den
    # Converge to the local line segments, then insist on an actual intersection.
    for _ in range(8):
        x,y=segment(a,u,p),segment(b,v,p)
        if x is None or y is None:
            return
        c,s=x
        d,t=y
        det=cross(s,t)
        if abs(det)<1e-8:
            return
        f,g=cross(d-c,t)/det,cross(d-c,s)/det
        p=c[:2]+f*s[:2]
        if 0<=f<=1 and 0<=g<=1:
            if max(norm(s[:2]),norm(t[:2]))>140:
                return
            return [*p,d[2]+g*t[2]-c[2]-f*s[2]]
passes=[]
for name in (cache/'pole-files.txt').read_text().splitlines():
    a=make_track(name)
    if a:
        a['tracks']=[p for beam in a['tracks'] if (p:=prepare(beam)) is not None]
        passes.append(a)
pairs=[]
for a,b in itertools.combinations(passes,2):
    if a['day']==b['day']:
        continue
    hits=[r for x in a['tracks'] for y in b['tracks'] if (r:=intersect(x,y)) is not None]
    if len(hits)<3:
        continue
    x,y,z=np.median(hits,axis=0)
    pairs.append([a['id'],b['id'],len(hits),round(float(x),1),round(float(y),1),round(float(z),5)])
for a in passes:
    del a['tracks']
print(len(passes),'passes',sum(a['n'] for a in passes),'shots',len(pairs),'pairs')
for day in range(2,9):
    rows=[p for p in passes if p['day']==day]
    print(day,len(rows),[(p['id'],p['n'],p['dh'],p['mad'],p['dr']) for p in rows[:2]])
print('Crossovers',pairs[:4])
(cache/'combined.json').write_text(json.dumps(dict(network=index['rows'],passes=passes,pairs=pairs,sources=sources)))
