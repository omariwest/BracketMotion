"""BFP-1: dependent appliances (ties, steel, chains, coils, elastics) against crowns, bracket metal and the wire,
in scenes exported from the live viewer. Penetration depth in uncalibrated model units; both directions sampled.
  python measure_dependents.py <out.json> <scene.json>...
"""
import json, sys, os, time
t0 = time.time()
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from measure import load, scene, dense, T as ten
sd = lambda s, p: s.compute_signed_distance(ten(p), nsamples=3).numpy()
cache = {}  # crowns and attachments do not change between states of one case
def target(k2, i, m):
    if k2 == 'wire': return dense(m['v'], m['f'], .06), scene(m['v'], m['f'])
    if (k2, i) not in cache: cache[k2, i] = (np.unique(dense(m['v'], m['f'], .12).round(3), axis=0), scene(m['v'], m['f']))
    return cache[k2, i]
def depth(pa, sa, pb, sb, both=True):
    lo, hi = np.maximum(pa.min(0), pb.min(0)) - .15, np.minimum(pa.max(0), pb.max(0)) + .15
    if (lo > hi).any(): return None
    best = 9.
    for p, s in ((pa, sb), (pb, sa))[:2 if both else 1]:
        q = p[((p > lo) & (p < hi)).all(1)]
        if len(q): best = min(best, float(sd(s, q).min()))
    return best
out = {}
for path in sys.argv[2:]:
    S = load(path); R = {}
    targets = [(k2, i, m) for k2 in ("crown", "appliance", "wire") for i, m in S[k2].items()]
    T = [(k2, i, *target(k2, i, m)) for k2, i, m in targets]; ties = [("tie", i, *target("wire", i, m)) for i, m in S.get("tie", {}).items() if m["shown"]] if "coil" in S else []
    for kind in [k for k in ("tie", "chain", "coil", "elastic") if not (k == "tie" and "coil" in S)]:  # ties are measured in their own states
        for i, m in S.get(kind, {}).items():
            if not m["shown"] or not len(m["v"]): continue
            p, s = np.unique(dense(m["v"], m["f"], .06).round(3), axis=0), scene(m["v"], m["f"])
            for k2, j, q, t in T + (ties if kind == "coil" else []):
                d = depth(p, s, q, t, kind != 'chain')  # a chain mesh is overlapping parts: it has no reliable inside
                if d is not None and d < .1: R.setdefault(f"{kind}:{i}", {})[f"{k2}:{j}"] = round(d, 4)
    print(os.path.basename(path), round(time.time() - t0, 1), flush=True)
    out[os.path.basename(path)] = R
json.dump(out, open(sys.argv[1], "w"), indent=1)
