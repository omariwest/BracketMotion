"""BFP-1 C: does ANY path exist for a wire from one seated slot to the next, with every crown and attachment where it is?
Free space (clearance > wire radius to crowns, attachments and optionally gum) on a grid; shortest path between slot centres.
  python room.py <scene.json> <a-b> ...
"""
import sys
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from measure import load, scene, sd
S = load(sys.argv[1]); L = {"1": "upper", "2": "upper", "3": "lower", "4": "lower"}; R = {"upper": None, "lower": None}
floor = dict(standard=-4.8, canine=-4.8, premolar=-4.61, molar=-6.8); half = dict(standard=12.25, canine=11.72, premolar=11.15, molar=18.75)
SEQ = {"upper": "17 16 15 14 13 12 11 21 22 23 24 25 26 27".split(), "lower": "47 46 45 44 43 42 41 31 32 33 34 35 36 37".split()}
def slot(k, r):
    a = S["appliance"][k]; m = a["m"]; s = np.linalg.norm(m[:3, 0]); z = floor[a["family"]] - (0 if a["family"] == "molar" else .04 + r / s); return m[:3, :3] @ [0, 0, z] + m[:3, 3], m[:3, 0] / s, m[:3, 2] / s, s, half[a["family"]] * s
for arch, seq in SEQ.items():
    p = np.array([slot(k, 0)[0] for k in seq]); R[arch] = min(.16, np.linalg.norm(np.diff(p, axis=0), axis=1).mean() * .017)
for span in sys.argv[2:]:
    a, b = span.split("-"); r = R[L[a[0]]]; (P, dp, zp, sp, hp), (Q, dq, zq, sq, hq) = slot(a, r), slot(b, r)
    if dp @ (Q - P) < 0: dp = -dp
    if dq @ (P - Q) < 0: dq = -dq
    cs = {k: scene(c["v"], c["f"]) for k, c in S["crown"].items() if np.linalg.norm(c["v"].mean(0) - (P + Q) / 2) < 14}
    print(f"{span}: wire radius {r:.3f}; crown clearance of the seated wire surface along each slot axis (local x: clearance, crown)")
    for k, C, d, s in ((a, P, dp, sp), (b, Q, dq, sq)):
        row = []
        for x in (0, 3, 6, 8, 9, 10, 11, 12, 14, 18):
            v = min((float(sd(q, (C + d * x * s)[None])[0]) - r, n) for n, q in cs.items()); row.append(f"{x}:{v[0]:+.2f}({v[1]})")
        print(f"   from {k} toward the other:", " ".join(row))
    lo, hi = np.minimum(P, Q) - 2.6, np.maximum(P, Q) + 2.6; g = .11; n = np.ceil((hi - lo) / g).astype(int); G = np.stack(np.meshgrid(*[np.arange(i) for i in n], indexing="ij"), -1).reshape(-1, 3) * g + lo
    metal = np.min([sd(scene(S["appliance"][k]["v"], S["appliance"][k]["f"]), G) for k in S["appliance"] if np.linalg.norm(S["appliance"][k]["v"].mean(0) - (P + Q) / 2) < 9], axis=0)
    own = np.min([sd(q, G) for k, q in cs.items() if L[k[0]] == L[a[0]]], axis=0); opp = np.min([sd(q, G) for k, q in cs.items() if L[k[0]] != L[a[0]]] + [np.full(len(G), 9.)], axis=0)
    gum = np.min([sd(scene(v["v"], v["f"]), G) for k, v in S["gum"].items()], axis=0); idx = np.arange(len(G)).reshape(n)
    for label, d in (("own-arch crowns + attachments", np.minimum(own, metal)), ("+ gum", np.minimum(np.minimum(own, metal), gum)), ("+ opposing crowns", np.minimum(np.minimum(own, metal), opp))):
        ok = (d > r * .97).reshape(n); I, J, W = [], [], []
        for q in [(1,0,0),(0,1,0),(0,0,1),(1,1,0),(1,-1,0),(1,0,1),(1,0,-1),(0,1,1),(0,1,-1),(1,1,1),(1,1,-1),(1,-1,1),(-1,1,1)]:
            A = tuple(slice(max(0, -v), n[i] - max(0, v)) for i, v in enumerate(q)); B = tuple(slice(max(0, v), n[i] - max(0, -v)) for i, v in enumerate(q)); k = ok[A] & ok[B]; I.append(idx[A][k]); J.append(idx[B][k]); W.append(np.full(k.sum(), g * np.linalg.norm(q)))
        M = coo_matrix((np.concatenate(W), (np.concatenate(I), np.concatenate(J))), shape=(len(G),) * 2).tocsr(); F = np.flatnonzero(ok.ravel())
        near = lambda X: (lambda w: (F[w.argmin()], w.min()))(np.linalg.norm(G[F] - X, axis=1)); (i, di), (j, dj) = near(P), near(Q); D, pre = dijkstra(M, directed=False, indices=i, return_predecessors=True)
        if not np.isfinite(D[j]): print(f"   {label}: NO path within 2.6 units (slot centres free to {di:.2f}/{dj:.2f})"); continue
        path = [j]
        while path[-1] != i: path.append(pre[path[-1]])
        X = G[path[::-1]]; u = (Q - P) / np.linalg.norm(Q - P); off = np.linalg.norm((X - P) - ((X - P) @ u)[:, None] * u, axis=1)
        lx = np.abs((X - P) @ dp) / sp; lz = -((X - P) @ zp) / sp; ex = lz[np.argmax(lx > 9)] if (lx > 9).any() else np.nan; mx = np.abs((X - Q) @ dq) / sq; mz = -((X - Q) @ zq) / sq; ey = mz[len(X) - 1 - np.argmax(mx[::-1] > 9)]
        step = max(3, int(.55 / g)); V = np.array([X[min(len(X) - 1, t + step)] - X[t] for t in range(0, len(X) - 1, step)]); V /= np.linalg.norm(V, axis=1)[:, None]; bend = np.degrees(np.arccos(np.clip((V[:-1] * V[1:]).sum(1), -1, 1))).max() if len(V) > 1 else 0
        print(f"   {label}: path {D[j]:.2f} long vs {np.linalg.norm(Q-P):.2f} direct, bows {off.max():.2f}; at the slot mouth (local x 9) it is {ex:+.1f}/{ey:+.1f} local units facial of the seated line; sharpest turn {bend:.0f} deg per 0.55 units")
