"""Reduce multi-station two-way radio observations independent of the LOLA fit."""
import lro_common as lc
from lro_common import cache, obtain, rss, epoch, state, predict, sources, np, json, c, distance
from collections import defaultdict
import re
base=rss.removesuffix('data/')
cat=obtain(base+'catalog/inst.cat','stations.cat').read_text()
stations={}
for line in cat.splitlines():
    s=line.split()
    if len(s)==6 and s[1].isdigit() and s[0].startswith(('USN_','White_Sands')):
        stations[int(s[1])]=np.array(list(map(float,s[3:])))
print('Stations',list(stations),flush=True)
bins=defaultdict(list)
seen=set()
for day in range(2,9):
    for name in (cache/f'network-{day}.txt').read_text().splitlines():
        k=int(name.split('/')[-1].split('_')[2])
        lc.radio=stations[k]
        b=obtain(base+name).read_bytes()
        for i in range(0,len(b),75):
            r=b[i:i+75]
            if r[:3]!=bytes([13,10,1]) or r[5:10]!=bytes([12,0,59,0,1]) or r[47]!=k:
                raise ValueError(name)
            if r[50]&65!=1:
                continue
            sec=int.from_bytes(r[10:14],'big')-92*86400+int.from_bytes(r[14:18],'big')/1e6
            key=(k,sec)
            if key in seen or not 0<=sec<7*86400:
                continue
            seen.add(key)
            rt=int.from_bytes(r[26:32],'big')/256e9
            if not 2<rt<3:
                raise ValueError((name,rt))
            t,dt,u=predict(sec,True)
            if not 0<=t<7*86400:
                continue
            y=state(-85,epoch+t,301)
            radial=y[:3]/distance(y[:3])
            n=np.cross(radial,y[3:])
            n=n/distance(n)
            bins[(int(t//300),k)].append([t,(rt/2-dt)*c*1000,u@radial,u@np.cross(n,radial),u@n])
    print(day,len(seen),flush=True)
rows=[]
for (_,k),group in sorted(bins.items()):
    if len(group)<4:
        continue
    t,r,x,y,z=np.median(group,axis=0)
    rows.append([round(t,2),k,len(group),round(r,5),round(x,8),round(y,8),round(z,8)])
(cache/'network-reduced.json').write_text(json.dumps(dict(rows=rows,sources=sources)))
print('Bins',len(rows))
