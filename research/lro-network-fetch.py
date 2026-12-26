"""Cache PDS low-rate tracking files for April 2–8 and station coordinates."""
import re, sys, concurrent.futures, time, urllib.request
from pathlib import Path
cache=Path(sys.argv[1])
cache.mkdir(parents=True,exist_ok=True)
root='https://pds-geosciences.wustl.edu/lro/lro-l-rss-1-tracking-v1/lrors_0001/'
def read(path):
    for i in range(4):
        try:
            with urllib.request.urlopen(root+path,timeout=40) as response:
                return response.read()
        except OSError:
            if i==3:
                raise
            time.sleep(2**i)
def fetch(path):
    file=cache/path.split('/')[-1]
    b=file.read_bytes() if file.exists() else read(path)
    if not b or len(b)%75:
        raise ValueError(path)
    if not file.exists():
        file.write_bytes(b)
if __name__=='__main__':
    (cache/'stations.cat').write_bytes(read('catalog/inst.cat'))
    with concurrent.futures.ThreadPoolExecutor(5) as pool:
        for day in range(2,9):
            folder=f'data/trk/lro_sm_21/2012{day+91:03}/'
            listing=read(folder).decode()
            names=sorted(set(re.findall(r'lsutdf_005901_(?:103|119|126|127|128|129|105|115)_2012_\d{3}_\d{4}\.trk',listing)))
            paths=[folder+s for s in names]
            print(day,len(paths),flush=True)
            list(pool.map(fetch,paths))
            (cache/f'network-{day}.txt').write_text('\n'.join(paths))
