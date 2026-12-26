"""D6D-3R1 diagnostic: field components along the papilla axis of an embrasure (read-only).

    python probe_embrasure.py --case 0 --arch upper --pair 26-27 [--q 0.0] [--lat 0.0]

The line runs from the contact point along the pair's axis u (towards the gingiva) through the
designed papilla tip, at facial offset q (in O->G, along w) and lateral offset lat (fraction of E).
"""
import argparse

import numpy as np

import build_full_arch as B

ap = argparse.ArgumentParser()
ap.add_argument("--case", default="0"); ap.add_argument("--arch", default="upper")
ap.add_argument("--pair", default="26-27"); ap.add_argument("--q", type=float, default=0.0)
ap.add_argument("--lat", type=float, default=0.0); ap.add_argument("--n", type=int, default=25)
a = ap.parse_args()
ctx, _ = B.build_context_cached(a.case, a.arch)
x, y = a.pair.split("-")
e = ctx["emb"].get((x, y)) or ctx["emb"][(y, x)]
h = e["h"]
print(f"{a.pair}: contact gap {e['contact_gap'] / h:.3f}, s_tip {e['s_tip'] / h:.3f}, s_cerv {e['s_cerv'] / h:.3f}, E {e['E'] / h:.3f} (O->G)")
s = np.linspace(-0.2 * h, 1.2 * h, a.n)
pts = e["contact"] + np.outer(s, e["u"]) + a.q * h * e["w"] + a.lat * e["E"] * e["e"]
comp = {}
f = B.field(ctx, pts, comp)
for i in range(len(pts)):
    print(f" s={s[i] / h:+.2f} " + " ".join(f"{k}={v[i] / h:+.3f}" for k, v in comp.items() if k != "h_local")
          + f" FIELD={f[i] / h:+.3f}")
