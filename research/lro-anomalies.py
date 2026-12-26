"""Reconstruct the flagged episodes from UTDF records in the surface study cache."""
import lro_common as lc
from lro_common import cache,np,predict,c
from pathlib import Path
from collections import defaultdict
cat=(cache/'stations.cat').read_text()
sites={}
for line in cat.splitlines():
 s=line.split()
 if len(s)==6 and s[1].isdigit() and s[0].startswith(('USN_','White_Sands')):
  sites[int(s[1])]=np.array(list(map(float,s[3:])))
import json, hashlib
manifest=json.loads(Path('research/lro-surface-sources.json').read_text())
groups=defaultdict(dict)
for day in range(2,9):
 for name in (cache/f'network-{day}.txt').read_text().splitlines():
  raw=(cache/Path(name).name).read_bytes()
  assert hashlib.sha256(raw).hexdigest()==manifest[Path(name).name]['sha256']
  for i in range(0,len(raw),75):
   r=raw[i:i+75]
   n=lambda i,j:int.from_bytes(r[i:j],"big")
   t=n(10,14)-92*86400+n(14,18)*1e-6
   if r[50]&65==1:groups[r[47]].setdefault(t,r)
def excess(k,t,r):
 lc.radio=sites[k]
 tb,dt,u=predict(t,True)
 return (int.from_bytes(r[26:32],'big')/512e9-dt)*c*1000

def count(r):return int.from_bytes(r[32:38],"big")
def delta(a,b,dt):
 return -(count(b)-count(a)-240000000*dt)*299792458/(2000*int.from_bytes(a[40:44],"big")*10*240/221)

def range_m(r):
 return int.from_bytes(r[26:32],"big")*299792458/512e9
# A range jump with continuous carrier counts provides a calibration that does
# not depend on the measured range after the next incident.
episodes=[]
for k,rows in groups.items():
 active=None
 for t,r in sorted(rows.items()):
  if not 0<=t<604800:continue
  if abs(excess(k,t,r))<=1000:
   active=None
   continue
  if active is None or t-active[2]>1200:
   active=[k,int(t),int(t)]
   episodes.append(active)
  active[2]=int(t)
print('Detected episodes',episodes,flush=True)
events=[]
shift=None
for k,start,end in sorted(episodes,key=lambda x:x[1]):
 rows=groups[k]
 samples={t:excess(k,t,r) for t,r in sorted(rows.items()) if start<=t<=end}
 assert all(v<-1000 for v in samples.values())
 if len(samples)==1:
  # A single invalid-Doppler spike has no defensible phase correction.
  assert not rows[start][50]&2
  lc.radio=sites[k]
  j=int(predict(start,True)[0]//300)
  other=[excess(k,t,r) for t,r in rows.items() if t!=start and abs(t-start)<301 and int(predict(t,True)[0]//300)==j]
  assert len(other)>=4
  diff=np.median(other)-np.median(other+list(samples.values()))
  events.append(dict(pad=k,start_s=start,end_s=end,records=1,range_slope_mm_s=None,doppler_mm_s=None,windows=0,
                     shift_m=0,bridge_valid=False,step_m=round(samples[start]-excess(k,start-5,rows[start-5]),4),
                     bins={j:round(float(diff),5)},one_s_max_m=None))
  continue
 # Compare range and carrier over complete contiguous 30 s windows.
 dop=[]
 for t,x in samples.items():
  if (t-start)%30 or not all(j in samples and rows[j][50]&3==3 for j in range(int(t),int(t)+31,5)):continue
  a,b=rows[t],rows[t+30]
  change=delta(a,b,30)-(range_m(b)-range_m(a))+samples[t+30]-x
  dop.append(change*1000/30)
 event=dict(pad=k,start_s=start,end_s=end,records=len(samples),range_slope_mm_s=round(np.polyfit(list(samples),list(samples.values()),1)[0]*1000,4),
            doppler_mm_s=round(float(np.median(dop)),4),windows=len(dop),shift_m=0,bins={})
 # Test whether one mis-tagged second could account for the discrepancy.
 # Use the largest absolute model displacement in either direction.
 lc.radio=sites[k]
 one_second=max(abs(predict(t+sign,True)[1]-predict(t,True)[1])*c*1000
                for t in samples for sign in (-1,1))
 event['one_s_max_m']=round(one_second,2)
 if k==119:
  a,b=rows[start-5],rows[start]
  if shift is None:
   assert a[50]&3==b[50]&3==3
   shift=delta(a,b,5)-(range_m(b)-range_m(a))
  event.update(shift_m=round(shift,5),bridge_valid=bool(rows[start-5][50]&2 and rows[start][50]&2),
               step_m=round(samples[start]-excess(k,start-5,rows[start-5]),4))
  bins=defaultdict(list)
  for t,r in sorted(rows.items()):
   if start-300<=t<=end:
    bounce=lc.predict(t,True)[0]
    bins[int(bounce//300)].append((excess(k,t,r),t>=start))
  for j,vals in bins.items():
   if not any(v[1] for v in vals):continue
   old=np.median([v for v,_ in vals])
   new=np.median([v+shift*flag for v,flag in vals])
   event['bins'][j]=round(float(new-old),5)
 events.append(event)
print(events)
Path('dist/lro-events.js').write_text("'use strict';\nconst LROEvents="+json.dumps(events,separators=(',',':'),allow_nan=False)+";\nif(typeof module==='object')module.exports=LROEvents;\n",encoding='utf8',newline='\n')
