"""V1-01: what the opening changes, measured on the scenes the viewer really draws (export-v1.mjs).
Signed distances by Embree ray casting (Open3D), independent of the check in src/biteRaisers.ts. Model units, uncalibrated.
Positive = clear, negative = inside.
  python before_after.py <data dir> <case>
"""
import sys, numpy as np
from measure import load, scene, sd, dense
d, c = sys.argv[1:3]; A, B = (load(f"{d}/case{c}-{s}.json") for s in ("plain", "raised"))
up = lambda k: k[0] in "12"
print(f"CASE {c}")
def rigid(P, Q):
    a, b = P.mean(0), Q.mean(0); U, S, V = np.linalg.svd((P - a).T @ (Q - b)); R = (V.T * [1, 1, np.sign(np.linalg.det(V.T @ U.T))]) @ U.T; return R, b - R @ a
low = np.vstack([A["crown"][k]["v"] for k in A["crown"] if not up(k)]); low2 = np.vstack([B["crown"][k]["v"] for k in A["crown"] if not up(k)]); R, t = rigid(low, low2)
lowerkey = lambda kind, k: k == "lower" or (kind in ("crown", "appliance") and not up(k)); worst = {"lower": 0., "upper": 0.}
for kind in ("crown", "appliance", "wire", "gum"):
    for k, m in A[kind].items():
        l = lowerkey(kind, k); q = m["v"] @ R.T + t if l else m["v"]; e = np.abs(q - B[kind][k]["v"]).max(); worst["lower" if l else "upper"] = max(worst["lower" if l else "upper"], e)
print(f"  one rigid turn of {np.degrees(np.arccos((np.trace(R) - 1) / 2)):.3f} deg about X carries lower crowns, gum, wire, brackets and tubes; largest departure {worst['lower']:.6f}; upper arch moved {worst['upper']:.6f}")
drop = lambda f: A["crown"][f]["v"].mean(0) - B["crown"][f]["v"].mean(0)
print("  drop / backward travel of the crown centre: " + ", ".join(f"{f} {drop(f)[1]:.2f}/{drop(f)[2]:.2f}" for f in ("41", "43", "44", "46", "47")))
def table(S):
    C = S["crown"]; sc = {k: scene(m["v"], m["f"]) for k, m in C.items()}; out = {}
    def near(p, k): lo, hi = C[k]["v"].min(0) - 4, C[k]["v"].max(0) + 4; q = p[((p > lo) & (p < hi)).all(1)]; return float(sd(sc[k], q).min()) if len(q) else 9.
    cr = {f"{a}/{b}": min(near(C[a]["v"], b), near(C[b]["v"], a)) for a in C for b in C if not up(a) and up(b) and abs(C[a]["v"].mean(0)[0] - C[b]["v"].mean(0)[0]) < 12}
    pts = {k: dense(a["v"], a["f"], .25) for k, a in S["appliance"].items()}
    at = {f"{k} in {b}": near(p, b) for k, p in pts.items() for b in C if up(b) != up(k) and abs(p.mean(0)[0] - C[b]["v"].mean(0)[0]) < 12}
    w = {k: dense(x["v"], x["f"], .1) for k, x in S["wire"].items()}
    wo = {f"{k} wire in {b}": near(w[k], b) for k in w for b in C if up(b) != (k == "upper")}; ws = {f"{k} wire in {b}": near(w[k], b) for k in w for b in C if up(b) == (k == "upper")}
    return cr, at, wo, ws, sc, pts, w
a, b = table(A), table(B)
def metal(S, pts):
    s = {k: scene(m["v"], m["f"]) for k, m in S["appliance"].items() if up(k)}
    return {f"{k}/{u}": float(sd(s[u], p).min()) for k, p in pts.items() if not up(k) for u in s if abs(p.mean(0)[0] - pts[u].mean(0)[0]) < 12}
def show(name, x, y, limit=.0):
    keys = sorted([k for k in x if min(x[k], y[k]) < limit], key=lambda k: x[k]); print(f"  {name}: " + (", ".join(f"{k} {x[k]:+.2f} -> {y[k]:+.2f}" for k in keys) or "none in either bite") + f"   | closest: {min(x, key=x.get)} {min(x.values()):+.2f} -> {min(y, key=y.get)} {min(y.values()):+.2f}")
show("opposing crowns", a[0], b[0], -.005); show("bracket or tube to opposing crown", a[1], b[1], -.005); show("bracket or tube to opposing bracket or tube", metal(A, a[5]), metal(B, b[5]), .3); show("wire to opposing crown", a[2], b[2], -.005); show("wire to crown of its own arch", a[3], b[3], -.005)
C = B["crown"]; sc = b[4]
for f, m in sorted(B["raiser"].items()):
    p = dense(m["v"], m["f"], .1); own = sd(sc[f], p); opp = {k: float(sd(sc[k], p).min()) for k in C if up(k) and k[1] in "4567" and (k[0] == ("1" if f[0] == "4" else "2"))}
    side = {k: float(sd(sc[k], p).min()) for k in C if not up(k) and k != f and k[0] == f[0] and k[1] in "567"}; s = scene(m["v"], m["f"]); app = {k: float(sd(s, q).min()) for k, q in b[1 + 4].items() if (k[0] == f[0] or k[0] == ("1" if f[0] == "4" else "2")) and k[1] in "567"}; wires = {k: float(sd(s, w).min()) for k, w in b[6].items()}
    print(f"  pad {f}: opposing crowns " + ", ".join(f"{k} {v:+.3f}" for k, v in opp.items() if v < 1.5) + " | neighbours " + ", ".join(f"{k} {v:+.2f}" for k, v in side.items()) + " | nearest metal " + ", ".join(f"{k} {v:+.2f}" for k, v in sorted(app.items(), key=lambda x: x[1])[:3]) + " | wires " + ", ".join(f"{k} {v:+.2f}" for k, v in wires.items()))
    top = m["v"][:1 + 26 * 84]; rim = top[-84:]; r = sd(sc[f], rim); prev = sd(sc[f], top[-168:-84]); print(f"    rim inside enamel {(-r).min():.3f} to {(-r).max():.3f}; last ring before it {prev.min():+.3f} to {prev.max():+.3f}; tallest above enamel {sd(sc[f], top).max():.2f}; upper surface below enamel away from the rim: {int((sd(sc[f], top[:-168]) < 0).sum())} of {len(top) - 168}")
    e = {k: sd(sc[k], top) for k in opp}; print("    area of the table within 0.05 / 0.15 of an opposing cusp (points): " + ", ".join(f"{k} {int((v < .05).sum())}/{int((v < .15).sum())}" for k, v in e.items() if (v < .15).any()))
