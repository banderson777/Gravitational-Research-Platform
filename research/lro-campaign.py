"""Reduce the seven-day tracking acquisition to paired 60-second bins and clock grid."""
from lro_common import cache, obtain, rss, c, epoch, state, predict, sources, np, json, sp, distance

def radio_records(b, day):
    if len(b)%75:
        raise ValueError("Partial UTDF")
    for i in range(0,len(b),75):
        row=b[i:i+75]
        if row[:3]!=bytes([13,10,1]) or row[5:10]!=bytes([12,0,59,0,1]) or row[47]!=103:
            raise ValueError("Invalid UTDF station or record")
        if not row[50]&1 or row[50]&64:
            continue
        sec=int.from_bytes(row[10:14],'big')-(day+90)*86400+int.from_bytes(row[14:18],'big')/1e6
        rt=int.from_bytes(row[26:32],'big')/256e9
        if not (0<=sec<86400 and 2<rt<3):
            raise ValueError((day,sec,rt))
        yield sec,rt/2

def laser_records(data):
    for line in data.decode().splitlines():
        if line.startswith('10 '):
            tx,rx=map(float,line.split()[1:3])
            yield tx,rx-tx

def project(t,u):
    y=state(-85,epoch+t,301)
    r=y[:3]/distance(y[:3])
    n=np.cross(r,y[3:])
    n=n/distance(n)
    return [u@r,u@np.cross(n,r),u@n]

start=epoch
days=[]
for day in range(2,9):
    offset=(day-2)*86400
    # predict() converts UTC seconds of day using its own UTC midnight.
    import lro_common
    lro_common.epoch=sp.str2et(f'2012-04-{day:02}T00:00:00')
    delta=sp.deltet(lro_common.epoch,'ET')-sp.deltet(start,'ET')
    bins=[{},{}]
    for path in (cache/f'campaign-{day}.txt').read_text().splitlines():
        laser=int(path.endswith('.fr'))
        data=obtain(rss+path).read_bytes()
        for sec,tof in (laser_records(data) if laser else radio_records(data,day)):
            t,dt,u=predict(sec,not laser)
            # Put laser measurements on the same TDB-UTC convention across midnight.
            row=[offset+t+delta,(tof-dt-laser*delta)*c*1000,*u]
            bins[laser].setdefault(int(t//60),[]).append(row)
    rows=[]
    for k in sorted(bins[0].keys() & bins[1].keys()):
        a,b=bins[0][k],bins[1][k]
        if len(a)<2 or len(b)<5:
            continue
        row=[len(a),len(b)]
        for group in (a,b):
            t,value,*u=np.median(group,axis=0)
            row.extend([t,value,*project(t,np.array(u))])
        rows.append(row)
    days.append(dict(day=day,radio=sum(map(len,bins[0].values())),laser=sum(map(len,bins[1].values())),rows=rows))
    print(day,days[-1]['radio'],days[-1]['laser'],len(rows),flush=True)
grid=[]
for t in range(0,7*86400+21,20):
    et=start+t
    sc=state(-85,et)
    y=state(-85,et,301)
    ext=-132712440041.28/distance(state(-85,et,10)[:3])-398600.4355/distance(state(-85,et,399)[:3])
    grid.append([*y.tolist(),ext,-.5*(sc[3:]@sc[3:])])
(cache/'campaign-reduced.json').write_text(json.dumps(dict(epoch=start,days=days,grid=grid,sources=sources)))
