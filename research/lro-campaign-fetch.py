"""Download the April 2–8 PDS tracking campaign to the cache used by lro-tracking.py."""
import concurrent.futures, re, sys, time, urllib.request
from pathlib import Path

cache = Path(sys.argv[1])
cache.mkdir(parents=True, exist_ok=True)
root = 'https://pds-geosciences.wustl.edu/lro/lro-l-rss-1-tracking-v1/lrors_0001/data/'
laser = 'range/full_rate/lro_sm_21/'

def fetch(path):
    f = cache/path.split('/')[-1]
    if not path.endswith('/') and f.is_file() and f.stat().st_size:
        return f.read_bytes()
    for retry in range(4):
        try:
            with urllib.request.urlopen(root+path,timeout=45) as r:
                data = r.read()
            if not path.endswith('/'):
                if path.endswith('.fr') and b'H9' not in data:
                    raise ValueError(path)
                if path.endswith('.trk') and (not data or len(data)%75):
                    raise ValueError(path)
                f.write_bytes(data)
            return data
        except Exception:
            if retry == 3:
                raise
            time.sleep(2**retry)

if __name__=='__main__':
    listing = fetch(laser).decode()
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        for day in range(2,9):
            folder = f'trk/lro_sm_21/2012{day+91:03}/'
            names = sorted(set(re.findall(r'lsutdf_005901_103_2012_\d{3}_\d{4}\.trk',fetch(folder).decode())))
            shots = sorted(set(re.findall(rf'7090_201204{day:02}\d{{4}}\.fr',listing)))
            assert names and shots, day
            paths = [folder+s for s in names]+[laser+s for s in shots]
            print(day,len(names),len(shots),flush=True)
            list(pool.map(fetch,paths))
            (cache/f'campaign-{day}.txt').write_text('\n'.join(paths))
