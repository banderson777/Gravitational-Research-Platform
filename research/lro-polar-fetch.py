"""Retrieve public NASA LOLA south-polar RDR record slices and polar height reference."""
from pathlib import Path
import sys,re,time,urllib.request,concurrent.futures
cache=Path(sys.argv[1])
cache.mkdir(parents=True,exist_ok=True)
root='https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/'
folder='data/lola_rdr/lro_sm_21/'
dem='data/lola_gdr/polar/img/ldem_875s_20m'
first,last=150000,156000
def fetch(path,start=None,end=None):
    for retry in range(5):
        try:
            req=urllib.request.Request(root+path)
            if start is not None:
                req.add_header('Range',f'bytes={start}-{end-1}')
            with urllib.request.urlopen(req,timeout=65) as r:
                if start is not None and not r.headers.get('Content-Range','').startswith(f'bytes {start}-{end-1}/'):
                    raise ValueError('Unexpected range for '+path)
                data=r.read()
                if start is not None and len(data)!=end-start:
                    raise ValueError('Short range')
                return data
        except (OSError,ValueError):
            if retry==4:
                raise
            time.sleep(2**retry)
def slice_file(name):
    f=cache/('pole-'+name)
    if not f.exists() or f.stat().st_size!=(last-first)*256:
        f.write_bytes(fetch(folder+name,first*256,last*256))
if __name__=='__main__':
    for path in [dem+'.lbl','label/lolardr.fmt']:
        (cache/path.split('/')[-1]).write_bytes(fetch(path))
    names=sorted(set(re.findall(r'lolardr_1209[2-9]\d{4}\.dat',fetch(folder).decode())))
    names=[n for n in names if 'lolardr_120922230'<n<'lolardr_120992230']
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        for i,_ in enumerate(pool.map(slice_file,names)):
            if i%10==0:
                print('LOLA',i+1,len(names),flush=True)
        (cache/'pole-files.txt').write_text('\n'.join(names))
        size=7584*7584*2
        def tile(start):
            f=cache/f'polar-block-{start}'
            end=min(size,start+4000000)
            if not f.exists() or f.stat().st_size!=end-start:
                f.write_bytes(fetch(dem+'.img',start,end))
            return f
        blocks=list(pool.map(tile,range(0,size,4000000)))
        with (cache/'ldem_875s_20m.img').open('wb') as out:
            for f in blocks:
                out.write(f.read_bytes())
