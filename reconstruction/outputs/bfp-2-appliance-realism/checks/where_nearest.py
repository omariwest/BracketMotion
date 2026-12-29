"""Where a chain bridge comes nearest the wire, by bridge and station; where an elastic comes nearest an appliance."""
import sys, os
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from measure import load, scene, T as ten
sd = lambda s, p: s.compute_signed_distance(ten(p), nsamples=3).numpy()
M, B = 160 * 14, 44 * 28
for path in sys.argv[1:]:
    S = load(path); print(os.path.basename(path))
    for arch, m in S.get("chain", {}).items():
        v = m["v"]; w = S["wire"][arch]; s = scene(w["v"], w["f"])
        n = (len(v) + B) // (M + B)
        d = sd(s, v)
        mod = d[:n * M].reshape(n, M).min(1)
        print("  ", arch, "modules min", " ".join(f"{x:.3f}" for x in mod))
        for i in range(n - 1):
            r = d[n * M + i * B:n * M + (i + 1) * B].reshape(44, 28)
            k = r.min(1); j = int(k.argmin())
            if k.min() < .004: print(f"     bridge {i}: {k.min():.4f} at station {j}, ring {int(r[j].argmin())}; stations under .002: {[int(x) for x in np.where(k < .002)[0]]}")
    for side, m in S.get("elastic", {}).items():
        v = m["v"]; ring = 18 if len(v) % 18 == 0 and len(v) // 18 == 644 else 14
        for i, a in S["appliance"].items():
            if np.linalg.norm(a["v"].mean(0) - v[np.linalg.norm(v - a["v"].mean(0), axis=1).argmin()]) > 1.5: continue
            d = sd(scene(a["v"], a["f"]), v); j = int(d.argmin())
            if d.min() < 0: print(f"   elastic {side} at {i}: {d.min():.4f}, station {j // ring} of {len(v) // ring}, ring {j % ring}; stations inside {sorted(set((np.where(d < -.004)[0] // ring).tolist()))}")
