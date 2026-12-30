"""Cross-check the reference screen with CSPICE and original kernels, with no JS fitting code in propagation."""
import json, subprocess, sys
from pathlib import Path
import numpy as np
import spiceypy as sp
root=Path(__file__).resolve().parents[1]
for name in ['leap.tls','lunar-de440s.bsp']:
    sp.furnsh(str(Path(sys.argv[1])/name))
cmd="""const m=require('./dist/mission'), a=m.evaluate(m.defaults,[1512,2256,6054.041566501488]);
console.log(JSON.stringify({a,gm:m.mu,states:a.times.map((t,i)=>m.planet(m.defaults.route[i],t))}));"""
model=json.loads(subprocess.check_output(['node','-e',cmd],cwd=root))
a=model['a']
times=sp.str2et('2027-01-01T00:00:00')+np.array(a['times'])*86400
truth=[sp.spkezr(name,et,'ECLIPJ2000','NONE','10')[0] for name,et in zip(['399','5','7'],times)]
for i,state in enumerate(model['states']):
    dr=np.linalg.norm(truth[i][:3]-state['r'])
    dv=np.linalg.norm(truth[i][3:]-state['v'])*1000
    print('Ephemeris check',i,round(dr,4),'km',round(dv,5),'m/s')
    assert dr<10 and dv<.2
for i,arc in enumerate(a['arcs']):
    state=np.r_[model['states'][i]['r'],arc['v']]
    final=sp.prop2b(model['gm'],state,times[i+1]-times[i])
    error=np.linalg.norm(final[:3]-truth[i+1][:3])
    print('CSPICE two-body endpoint vs DE440s',i,round(error,4),'km')
    assert error<10
