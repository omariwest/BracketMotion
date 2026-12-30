"""V1-02a: everything that touches or nearly touches a chain in scenes exported from the live viewer, V1-01 against V1-02a.
Signed clearance in uncalibrated model units (a bracket is about 2.8 tall): positive clear, negative inside.
Chain surface sampled every .06 against crowns, bracket metal, wires, gums, pads and springs; elastics sampled against the chain.
  python chain_contacts.py <before dir> <after dir> <case>"""
import sys, glob, os, numpy as np
from measure import load, scene, dense, T as ten
before, after, case = sys.argv[1:4]; only = sys.argv[4:]
sd = lambda s, p: s.compute_signed_distance(ten(p), nsamples=7).numpy()
NEAR = .1; cache = {}
def rows(path):
    S = load(path); R = {}
    for arch, m in S.get("chain", {}).items():
        if not m["shown"] or not len(m["v"]): continue
        used, idx = np.unique(m["f"], return_inverse=True); m = {**m, "v": np.asarray(m["v"])[used], "f": idx.reshape(-1, 3).astype(np.asarray(m["f"]).dtype)}  # only points a face uses
        p = np.unique(dense(m["v"], m["f"], .06).round(3), axis=0); own = scene(m["v"], m["f"])
        for kind in ("crown", "appliance", "wire", "gum", "raiser", "coil", "elastic"):
            for i, o in S.get(kind, {}).items():
                if not o["shown"] or not len(o["v"]): continue
                lo, hi = o["v"].min(0) - NEAR, o["v"].max(0) + NEAR
                q = p[((p > lo) & (p < hi)).all(1)]
                if kind == "elastic":
                    e = np.unique(dense(o["v"], o["f"], .06).round(3), axis=0); a, b = p.min(0) - NEAR, p.max(0) + NEAR; e = e[((e > a) & (e < b)).all(1)]
                    d = float(own.compute_distance(ten(e)).numpy().min()) if len(e) else 9.; n = 0
                elif len(q):
                    x = sd(scene(o["v"], o["f"]), q); d = float(x.min()); n = float((x < -.01).mean() * 100) if d < 0 else 0
                else: continue
                if d < NEAR: R[f"{arch} chain / {kind} {i}"] = d
    return R
for a in sorted(glob.glob(f"{before}/case{case}-*.json")):
    if only and os.path.basename(a)[6:-5] not in only: continue
    b = f"{after}/{os.path.basename(a)}"
    if not os.path.exists(b): print("missing", b); continue
    A, B = rows(a), rows(b); inside = [sum(v < -.01 for v in X.values()) for X in (A, B)]
    print(f"{os.path.basename(a)[:-5]}: parts entered by a chain {inside[0]} -> {inside[1]}", flush=True)
    for k in sorted(set(A) | set(B)):
        x, y = A.get(k), B.get(k)
        if min(v for v in (x, y) if v is not None) < -.01 and abs((x if x is not None else NEAR) - (y if y is not None else NEAR)) > .01 or ("elastic" in k): print(f"   {k}: {'clear' if x is None else f'{x:+.3f}'} -> {'clear' if y is None else f'{y:+.3f}'}")
