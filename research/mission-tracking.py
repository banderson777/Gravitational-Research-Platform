"""Build compact Voyager 2 radio samples and initial states. See mission-design.md."""
import hashlib
import json
from pathlib import Path
import sys
import numpy as np
import spiceypy as sp

base = Path(sys.argv[1])
data = {"sources": {}, "radio": [], "systems": {}}


def load(name, sha):
    path = base / name
    if hashlib.sha256(path.read_bytes()).hexdigest() != sha:
        raise ValueError(f"Source mismatch for {name}")
    data["sources"][name] = sha
    if not name.endswith((".tab", ".xml")):
        sp.furnsh(str(path))
    return path


load("leap.tls", "678e32bdb5a744117a467cd9601cd6b373f0e9bc9bbde1371d5eee39600a039b")
load("gm_de440.tpc", "924ddf4fb9ead9fe8a1aa55780bcabde40b09d00065d58226e24b68d8092f140")
load("earth_620120_260806.bpc", "652b02c0b3a5a283d393497f7f96e1fe4aa47ee6dcc035a089eb9e6b5df86643")
load("earthstns_itrf93_260814.bsp", "007eb0aad5dd022c6d61bdbfb2395680bd1eb31c49a8637d0b0a1cfbea737c6b")
load("jup230.bsp", "858d5530be82eef3364c816d4b04f943ae676f8bf5b4451499836358ec016b2e")
load("pck00011.tpc", "3dff7b1dbeceaa01f25467767d3fa25816051c85d162d1edf04acb310ee28bb1")
load("vgr2.ura182.bsp", "22d012ab426273ffb22710238cfe4f7d0c63850225cc9e46b1f5aa40308cd880")
load("vgr2_jup230.bsp", "9c00be3c83915f6c1fd8448d9266420e3c462e9d78e4c32b17145dac81529d5a")
# Prefer DE440s to older, embedded planetary ephemerides.
load("lunar-de440s.bsp", "c1c7feeab882263fc493a9d5a5b2ddd71b54826cdf65d8d17a76126b260a49f2")
load("vg2_radio_ing.xml", "df240cb18a3f5d999128096143ee9a170053490add68dc21e6b48432668fdcbf")
radio = load("vg2_radio_ing.tab", "a3b6221feb9e3e4e455b6ea9c36e9a5c07874b1300f24c951e17af6717623c9d")
ids = [10, *range(1, 10)]
data["gm"] = [float(sp.bodvcd(i, "GM", 1)[1][0]) for i in ids]


def state(target, et, center=0):
    return sp.spkezr(str(target), et, "ECLIPJ2000", "NONE", str(center))[0]


def system(et):
    return [state(i, et).tolist() for i in ids]


start = sp.str2et("2027-01-01T00:00:00")
data["case"] = system(start + 2256*86400)
data["checkpoints"] = [state(i, start + day*86400, 10).tolist()
                       for i, day in [(3, 1527), (7, 6024.041566501488)]]
jupiter = sp.str2et("1979-07-09T22:00:00")
uranus = sp.str2et("1986-01-24T18:00:00")
for name, epoch in [("Jupiter", jupiter), ("Uranus", uranus)]:
    data["systems"][name] = {h: system(epoch - h*3600) for h in (-6, 6, 24, 48, 72)}
data["local"] = {}
for name, epoch, i, count, j2 in [("Jupiter", jupiter, 5, 4, .01469657),
                                  ("Uranus", uranus, 7, 5, .00334129)]:
    parent = i*100 + 99
    moons = list(range(i*100+1, i*100+1+count))
    masses = [float(sp.bodvcd(m, "GM", 1)[1][0]) for m in moons]
    pole = sp.pxform("IAU_" + name.upper(), "ECLIPJ2000", epoch)[:, 2]
    local = {"parent": data["gm"][i] - sum(masses), "moons": masses, "pole": pole.tolist(),
             "radius": float(sp.bodvcd(parent, "RADII", 3)[1][0]), "j2": j2, "states": {}}
    for h in (-6, 6, 24, 48, 72):
        relative = [state(m, epoch-h*3600, parent) for m in moons]
        origin = -np.dot(masses, relative)/data["gm"][i]
        local["states"][h] = [origin.tolist()] + [(s+origin).tolist() for s in relative]
    data["local"][name] = local
# Uranus SPK track uses center 799. Convert to the 7 system barycenter.
data["offset"] = [state(799, uranus + h*3600, 7).round(9).tolist() for h in range(-72, 73)]
header, *rows = radio.read_text("ascii").splitlines()
assert len(rows) == 2781 and int(header[90:100]) == 14 and int(header[100:110]) == 1
data["sHz"] = float(header[186:212])
# First 40 minutes of ingress, one sample every 30 s. Keep the measured frequencies,
# never the team's precomputed residuals. Use the SPK to seed retarded time.
for i in range(0, 800, 10):
    s = rows[i]
    sec = float(s[7:19])
    assert s.startswith("79  191") and sec == 73501.5 + i*3
    rx = sp.str2et("1979-07-10T" + f"{int(sec//3600):02}:{int(sec//60%60):02}:{sec%60:06.3f}")
    station = state(399014, rx)
    tx = rx
    for _ in range(5):
        lt = np.linalg.norm(state(-32, tx)[:3] - station[:3])/sp.clight()
        tx = rx - lt
    earth = state(399, rx)
    data["radio"].append([sec, float(s[19:45]), float(s[99:125]), tx-jupiter, lt,
                          station.tolist(), state(5, tx).tolist(), state(10, tx).tolist(),
                          state(10, rx).tolist(), state(5, rx).tolist(),
                          float(np.linalg.norm((station-earth)[:3])), state(-32, tx, 5).tolist()])
out = Path(__file__).resolve().parents[1] / "dist" / "mission-tracking.js"
out.write_text("const MissionTracking=" + json.dumps(data, separators=(",", ":")) +
               ";\nif(typeof module==='object')module.exports=MissionTracking;\n", encoding="utf-8")
