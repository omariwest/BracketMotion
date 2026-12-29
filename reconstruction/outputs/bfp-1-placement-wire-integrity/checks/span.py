"""BFP-1 C: is there room for a wire between neighbouring slots, with crowns and attachments exactly where they are?
For each span: the slot exits, the turn the wire must make, how far the straight line between exits runs inside
crowns, and the best clearance over a family of smooth slot-to-slot paths. Plus free-space search for blocked spans.
  python span.py <scene.json> [spans...]
"""
import sys, heapq
import numpy as np
from measure import load, scene, sd
S = load(sys.argv[1]); only = sys.argv[2:]
SEQ = {"upper": "17 16 15 14 13 12 11 21 22 23 24 25 26 27".split(), "lower": "47 46 45 44 43 42 41 31 32 33 34 35 36 37".split()}
floor = dict(standard=-4.8, canine=-4.8, premolar=-4.61); half = dict(standard=12.25, canine=11.72, premolar=11.15, molar=18.75)
crown = {k: scene(c["v"], c["f"]) for k, c in S["crown"].items()}; metal = {k: scene(a["v"], a["f"]) for k, a in S["appliance"].items()}
def field(p, who): return min(((sd(crown[k], p), k) for k in who), key=lambda x: x[0].min())
for arch, seq in SEQ.items():
    m = {k: S["appliance"][k]["m"] for k in seq}; sc = {k: np.linalg.norm(m[k][:3, 0]) for k in seq}; anc = {}
    P0 = np.array([m[k][:3, :3] @ [0, 0, -6.8 if S["appliance"][k]["family"] == "molar" else -4.8] + m[k][:3, 3] for k in seq]); r = min(.16, np.linalg.norm(np.diff(P0, axis=0), axis=1).mean() * .017)
    P = np.array([p if S["appliance"][k]["family"] == "molar" else m[k][:3, :3] @ [0, 0, floor[S["appliance"][k]["family"]] - .04 - r / sc[k]] + m[k][:3, 3] for k, p in zip(seq, P0)])
    D = []
    for i, k in enumerate(seq):
        d = m[k][:3, 0] / sc[k]; c = P[min(13, i + 1)] - P[max(0, i - 1)]; D.append(d if d @ c > 0 else -d)
    for i in range(13):
        a, b = seq[i], seq[i + 1]; name = f"{a}-{b}"
        if only and name not in only: continue
        A = P[i] + D[i] * half[S["appliance"][a]["family"]] * sc[a]; B = P[i + 1] - D[i + 1] * half[S["appliance"][b]["family"]] * sc[b]; L = np.linalg.norm(B - A); u = (B - A) / L
        near = [k for k in crown if np.linalg.norm(S["crown"][k]["v"].mean(0) - (A + B) / 2) < 12]; same = [k for k in near if (k[0] in "12") == (arch == "upper")]; opp = [k for k in near if k not in same]
        row = []
        for f in (0, .35, .6, 1):
            t = np.linspace(0, 1, 161)[:, None]; H = (2*t**3-3*t**2+1)*A + (t**3-2*t**2+t)*L*f*D[i] + (3*t**2-2*t**3)*B + (t**3-t**2)*L*f*D[i+1]
            s, ks = field(H, same); o, ko = field(H, opp) if opp else (np.array([9.]), "-"); row.append(f"{s.min()-r:+.2f}({ks})/{o.min()-r:+.2f}({ko})")
        ea, eb = field(A[None], same)[0][0] - r, field(B[None], same)[0][0] - r
        ang = lambda x, y: np.degrees(np.arccos(np.clip(x @ y, -1, 1)))
        print(f"{name}: free span {L:.2f}, turn at exits {ang(D[i], u):.0f}/{ang(u, D[i+1]):.0f} deg, exits clear {ea:+.2f}/{eb:+.2f}; same/opposing crown clearance straight {row[0]} | f.35 {row[1]} | f.6 {row[2]} | f1 {row[3]}")
        if only:  # free-space search on a 0.12 grid: does ANY path of this wire exist outside crowns and attachments?
            lo, hi = np.minimum(A, B) - 3, np.maximum(A, B) + 3; g = .12; n = np.ceil((hi - lo) / g).astype(int); G = np.stack(np.meshgrid(*[np.arange(k) for k in n], indexing="ij"), -1).reshape(-1, 3) * g + lo
            for label, block, met in (("own-arch crowns + attachments", same, True), ("all crowns + attachments", near, True)):
                d = np.min([sd(crown[k], G) for k in block] + [sd(metal[k], G) for k in metal if np.linalg.norm(S["appliance"][k]["v"].mean(0) - (A + B) / 2) < 8], axis=0).reshape(n); ok = d > r
                ia, ib = tuple(((A + D[i] * .1 - lo) / g).round().astype(int)), tuple(((B - D[i+1] * .1 - lo) / g).round().astype(int))
                def snap(c):
                    q = np.argwhere(ok); w = np.linalg.norm((q - c), axis=1); j = w.argmin(); return tuple(q[j]), w[j] * g
                (sa, da), (sb, db) = snap(ia), snap(ib); dist = {sa: 0.}; prev = {}; h = [(0., sa)]; N = [(x, y, z) for x in (-1, 0, 1) for y in (-1, 0, 1) for z in (-1, 0, 1) if (x, y, z) != (0, 0, 0)]
                while h:
                    c, p = heapq.heappop(h)
                    if p == sb: break
                    if c > dist[p]: continue
                    for q in N:
                        e = (p[0] + q[0], p[1] + q[1], p[2] + q[2])
                        if min(e) < 0 or e[0] >= n[0] or e[1] >= n[1] or e[2] >= n[2] or not ok[e]: continue
                        w = c + g * np.sqrt(q[0]**2 + q[1]**2 + q[2]**2)
                        if w < dist.get(e, 1e9): dist[e] = w; prev[e] = p; heapq.heappush(h, (w, e))
                if sb in dist:
                    path = [sb]
                    while path[-1] != sa: path.append(prev[path[-1]])
                    X = np.array(path[::-1]) * g + lo; line = A + ((X - A) @ u)[:, None] * u; print(f"     {label}: a clear path exists, length {dist[sb]:.2f} vs {L:.2f} straight; bows {np.linalg.norm(X - line, axis=1).max():.2f} off the line; ends {da:.2f}/{db:.2f} from the slot exits")
                else: print(f"     {label}: NO clear path within 3 units")
