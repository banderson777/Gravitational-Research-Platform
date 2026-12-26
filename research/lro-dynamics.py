"""Reference coefficients for linearized LRO dynamics. Use the LRO SPK from lro-network.py."""
from lro_common import state, epoch, sources, np, json, distance
from pathlib import Path
rows=[]
for sec in range(0,7*86400+1,900):
    y=state(-85,epoch+sec,301)
    r=distance(y[:3])
    h=distance(np.cross(y[:3],y[3:]))
    rows.append([round((r-1850)*1000),round(1e6*(y[:3]@y[3:])/r),round((h-3010)*10000)])
spk=sources['lrorg_2012076_2012169_v01.bsp']
data=json.dumps(dict(spk=spk,samples=rows),separators=(',',':'))
Path('dist/lro-reference.js').write_text("'use strict';\nconst LROReference="+data+";\nif(typeof module==='object')module.exports=LROReference;\n",encoding='utf8',newline='\n')
