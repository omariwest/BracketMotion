"""D6D-3R1 diagnostic: the highest gingiva vertices in a region beside a tooth, with field components.

    python probe_region.py --case 0 --arch lower --tag r1-crop47 --tooth 47 --side distal [--beyond 0.15]

side distal: vertices beyond the tooth's distal extreme by more than `beyond` H (horizontal);
side buccal / lingual: vertices outside the crown on that side within 0.6 H. Reports the most
occlusal of them (height measured from the tooth's G along the arch's occlusal direction) and the
field components there, so a protrusion can be traced to the term that creates it.
"""
import argparse

import numpy as np
import trimesh

import build_full_arch as B
from arch_common import case_paths

ap = argparse.ArgumentParser()
ap.add_argument("--case", default="0"); ap.add_argument("--arch", default="lower")
ap.add_argument("--tag", default="r1-crop47"); ap.add_argument("--tooth", default="47")
ap.add_argument("--side", default="distal"); ap.add_argument("--beyond", type=float, default=0.15)
ap.add_argument("--k", type=int, default=10)
a = ap.parse_args()
ctx, _ = B.build_context_cached(a.case, a.arch)
T, H, g = ctx["teeth"][a.tooth], ctx["H"], ctx["g"]
mesh = trimesh.load(case_paths(a.case, a.arch)["work_arch"] / a.tag / "gingiva-budget.glb", force="mesh")
V = np.asarray(mesh.vertices)
md = T["md"] - (T["md"] @ g) * g; md /= np.linalg.norm(md)
fa = T["f"] - (T["f"] @ g) * g; fa /= np.linalg.norm(fa)
sd = (V - T["c"]) @ md; sl = (V - T["c"]) @ fa
ext = float(((T["S"] - T["c"]) @ md).max())
bext = float(((T["S"] - T["c"]) @ fa).max()); lext = float(((T["S"] - T["c"]) @ fa).min())
height = -((V @ g) - T["G"] @ g)                  # + occlusal of G
if a.side == "distal":
    sel = (sd > ext + a.beyond * H) & (np.abs(sl) < 1.0 * H)
elif a.side == "buccal":
    sel = (sl > bext + 0.02 * H) & (sl < bext + 0.6 * H) & (np.abs(sd) < ext)
else:
    sel = (sl < lext - 0.02 * H) & (sl > lext - 0.6 * H) & (np.abs(sd) < ext)
idx = np.nonzero(sel)[0]
idx = idx[np.argsort(-height[idx])][:a.k]
print(f"{a.tooth} {a.side}: {sel.sum()} vertices; distal extreme {ext / H:.2f} H; margin zenith t {ctx['margins'][a.tooth][2]['zenith_t'] / T['h']:.2f} h")
comp = {}
f = B.field(ctx, V[idx], comp)
for n, i in enumerate(idx):
    print(f" h={height[i] / H:+.3f}H distal={sd[i] / H:+.2f} buccal={sl[i] / H:+.2f} "
          + " ".join(f"{k}={v[n] / H:+.3f}" for k, v in comp.items() if k not in ("h_local",)) + f" F={f[n] / H:+.3f}")
