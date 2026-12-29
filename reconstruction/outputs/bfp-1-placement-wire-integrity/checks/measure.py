"""BFP-1: world-space interference in scenes exported from the live viewer (export-scene.mjs).
Signed distances use Embree ray casting (Open3D), sign by majority of 5 rays. Model units, uncalibrated.
  python measure.py <scene.json> [--json out.json]
"""
import base64, json, re, sys
import numpy as np, open3d as o3d
T = lambda a: o3d.core.Tensor(np.ascontiguousarray(a, dtype=np.float32))
Q = {"upper-right": "1", "upper-left": "2", "lower-left": "3", "lower-right": "4"}
K = {"central-incisor": "1", "lateral-incisor": "2", "canine": "3", "first-premolar": "4", "second-premolar": "5", "first-molar": "6", "second-molar": "7"}
def fdi(n):
    m = re.match(r"((?:upper|lower)-(?:right|left))-(.+)", n); return Q[m[1]] + K[m[2]]
def load(path):
    out = {}
    for it in json.load(open(path)):
        v = np.frombuffer(base64.b64decode(it["positions"]), np.float32).reshape(-1, 3).astype(float); f = np.frombuffer(base64.b64decode(it["index"]), np.uint32).reshape(-1, 3)
        i = fdi(it["id"]) if it["kind"] == "crown" else it["id"].split("_")[-1] if it["kind"] == "appliance" else re.sub("Gingiva_|_case.", "", it["id"])
        d = out.setdefault(it["kind"], {}); key = i
        if key in d: d[key]["f"] = np.vstack([d[key]["f"], f + len(d[key]["v"])]); d[key]["v"] = np.vstack([d[key]["v"], v])
        else: d[key] = dict(v=v, f=f, m=np.array(it["matrix"]).reshape(4, 4).T if it["matrix"] else None, shown=it["shown"], family=it["id"].split("_")[0])
    return out
def scene(v, f):
    s = o3d.t.geometry.RaycastingScene(); s.add_triangles(T(v), o3d.core.Tensor(f.astype(np.uint32))); return s
def sd(s, p): return s.compute_signed_distance(T(p), nsamples=5).numpy()
def dense(v, f, step=0.12):
    """vertices plus points on large faces, so long thin triangles are not missed"""
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; L = np.max([np.linalg.norm(b - a, axis=1), np.linalg.norm(c - a, axis=1), np.linalg.norm(c - b, axis=1)], axis=0); out = [v]
    for n in range(2, 13):
        k = np.minimum(np.ceil(L / step), 12) == n
        if k.any():
            for i in range(n + 1):
                for j in range(n + 1 - i): out.append(a[k] + (b[k] - a[k]) * i / n + (c[k] - a[k]) * j / n)
    return np.vstack(out)
def report(path):
    S = load(path); C = S["crown"]; cs = {k: scene(c["v"], c["f"]) for k, c in C.items()}; box = {k: (c["v"].min(0) - .4, c["v"].max(0) + .4) for k, c in C.items()}; R = {"file": path.split("/")[-1].split("\\")[-1]}
    def versus(p, own=()):
        rows = {}
        for k in C:
            q = p[((p > box[k][0]) & (p < box[k][1])).all(1)]
            if len(q): d = sd(cs[k], q); rows[k] = dict(min=float(d.min()), inside=int((d < 0).sum()), at=q[d.argmin()].round(2).tolist())
        return rows
    R["appliance_crown"] = {k: versus(dense(a["v"], a["f"], .25)) for k, a in S["appliance"].items()}
    ap = {k: dense(a["v"], a["f"], .2) for k, a in S["appliance"].items()}; R["appliance_appliance"] = {}
    keys = list(ap); asc = {k: scene(S["appliance"][k]["v"], S["appliance"][k]["f"]) for k in keys}
    for i, a in enumerate(keys):
        for b in keys[i + 1:]:
            lo, hi = np.maximum(ap[a].min(0), ap[b].min(0)) - .3, np.minimum(ap[a].max(0), ap[b].max(0)) + .3
            if (lo > hi).any(): continue
            best = 9.
            for x, y in ((a, b), (b, a)):
                q = ap[x][((ap[x] > lo) & (ap[x] < hi)).all(1)]
                if len(q): best = min(best, float(sd(asc[y], q).min()))
            R["appliance_appliance"][f"{a}/{b}"] = best
    R["wire_crown"] = {k: versus(dense(w["v"], w["f"], .08)) for k, w in S["wire"].items()}
    for kind in ("tie", "chain", "coil", "elastic"):
        if kind in S: R[kind + "_crown"] = {k: versus(t["v"]) for k, t in S[kind].items() if t["shown"]}
    # Wire inside the metal of brackets and tubes: wire surface points inside each appliance, deepest, by local region.
    R["wire_metal"] = {}
    for k, a in S["appliance"].items():
        w = S["wire"]["upper" if k[0] in "12" else "lower"]; p = dense(w["v"], w["f"], .05); inv = np.linalg.inv(a["m"]); sc = np.linalg.norm(a["m"][:3, 0]); L = p @ inv[:3, :3].T + inv[:3, 3]
        lo, hi = a["v"].min(0), a["v"].max(0); q = ((p > lo) & (p < hi)).all(1); p, L = p[q], L[q]
        if not len(p): continue
        d = sd(asc[k], p); deep = d < -1e-3; half = 8 if k[1] != "7" and k[1] != "6" else 17
        slot = deep & (np.abs(L[:, 0]) <= half); R["wire_metal"][k] = dict(scale=float(sc), deepest=float(-d.min()) if deep.any() else 0., deepest_local=float(-d.min() / sc) if deep.any() else 0., inside=int(deep.sum()), of=len(p), slot_deepest_local=float(-d[slot].min() / sc) if slot.any() else 0., at_local=L[d.argmin()].round(2).tolist())
    return R
def show(R):
    print("==", R["file"]); arch = lambda k: k[0] in "12"
    own, opp, adj = [], [], []
    for k, rows in R["appliance_crown"].items():
        for c, r in rows.items():
            if r["min"] < 0: (own if c == k else opp if arch(c) != arch(k) else adj).append((k, c, -r["min"]))
    s = lambda l: ", ".join(f"{a}>{b} {d:.2f}" for a, b, d in sorted(l, key=lambda x: -x[2])) or "none"
    print("  attachment in opposing crown:", s(opp)); print("  attachment in adjacent crown:", s(adj)); print("  pad in own crown:", s(own))
    print("  attachment to attachment (<0.1):", ", ".join(f"{k} {'overlap %.2f' % -v if v < 0 else 'gap %.2f' % v}" for k, v in sorted(R["appliance_appliance"].items(), key=lambda x: x[1]) if v < .1) or "none")
    for kind in ("wire", "tie", "chain", "coil", "elastic"):
        if kind + "_crown" in R:
            hit = [(w, c, r) for w, rows in R[kind + "_crown"].items() for c, r in rows.items() if r["min"] < 0]
            print(f"  {kind} in crown:", ", ".join(f"{w}>{c} {-r['min']:.2f}" for w, c, r in sorted(hit, key=lambda x: x[2]["min"])) or "none")
    w = R["wire_metal"]; print("  wire in slot metal, |x|<=8 (local):", " ".join(f"{k}:{v['slot_deepest_local']:.2f}" for k, v in w.items()))
    print("  wire in any metal (local):          ", " ".join(f"{k}:{v['deepest_local']:.2f}" for k, v in w.items()))
if __name__ == "__main__":
    files = [a for a in sys.argv[1:] if a.endswith(".json") and "--json" not in sys.argv[sys.argv.index(a) - 1]]; res = [report(f) for f in files]
    for r in res: show(r)
    if "--json" in sys.argv: json.dump(res, open(sys.argv[sys.argv.index("--json") + 1], "w"), indent=1)
