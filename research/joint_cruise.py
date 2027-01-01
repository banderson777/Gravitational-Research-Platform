"""Re-solve the unpowered Jupiter passage and Saturn arrival for each boundary."""
import argparse
import json
from pathlib import Path
import enceladus_nbody as nb

# Saturn epoch offsets in days, approach-axis rotations in degrees
GRID = {'early':(-30,0),'late':(30,0),'long':(60,0),'north':(30,1.5),
        'south':(30,-1.5),'extended':(90,0),'tilted':(0,-1.5)}

def options():
    p=argparse.ArgumentParser()
    for k in ['folder','kernels','library']:
        p.add_argument('--'+k,type=Path,required=k!='library')
    p.add_argument('names',nargs='+')
    args=p.parse_args()
    args.input,args.grid=None,1800
    return args

if __name__=='__main__':
    args=options()
    hashes,seed,times,m=nb.setup(args)
    for key in args.names:
        delay,roll=GRID[key]
        t=[*times[:2],times[2]+delay*nb.D]
        result=nb.cruise(seed,t,m,roll_deg=roll)
        result.update(roll=roll,delay=delay,saturn=nb.utc(t[2]),epoch=t[2],hashes=hashes)
        print(key,result['converged'],result['c3'],result['jupiter'],result['clearance'])
        (args.folder/('cruise-'+key+'.json')).write_text(json.dumps(result,allow_nan=False))
