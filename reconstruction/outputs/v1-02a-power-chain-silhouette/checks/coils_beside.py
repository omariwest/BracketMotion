import sys, numpy as np
from measure import load, scene, dense, T as ten
b, a = sys.argv[1:3]
for c in "01":
    for st in ("front-coil_13_14-coil_43_44", "front-wire_ss__019x_025-coil_13_14-coil_43_44"):
        for arch in ("upper", "lower"):
            r = []
            for d in (b, a):
                S = load(f"{d}/case{c}-{st}.json"); m = S["coil"][arch]; h = S["chain"][arch]
                if not m["shown"] or not len(m["v"]): r.append("not drawn"); continue
                v = np.asarray(m["v"]); u, ix = np.unique(h["f"], return_inverse=True); C = scene(np.asarray(h["v"])[u], ix.reshape(-1, 3).astype(np.asarray(h["f"]).dtype))
                q = v - v.mean(0); e = np.linalg.svd(q[::7], full_matrices=False)[2][0]; L = np.ptp(q @ e)
                p = dense(v, m["f"], .06); gap = float(C.compute_distance(ten(p)).numpy().min()); inside = 0
                teeth = min((float(scene(o["v"], o["f"]).compute_signed_distance(ten(p[((p > o["v"].min(0)-.1) & (p < o["v"].max(0)+.1)).all(1)]), nsamples=7).numpy().min()) if ((p > o["v"].min(0)-.1) & (p < o["v"].max(0)+.1)).all(1).any() else 9., k) for k, o in S["crown"].items())
                r.append(f"length {L:.2f}, {len(v)} vertices, from chain {gap:+.3f}, nearest crown {teeth[1]} {teeth[0]:+.2f}")
            print(f"case {c} {arch} {'rect' if 'wire' in st else 'round'}: {r[0]}  ->  {r[1]}")
