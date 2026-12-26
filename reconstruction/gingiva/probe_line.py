"""D6D-3R1 diagnostic: field components along a line from a tooth (read-only).

    python probe_line.py --case 0 --arch lower --tooth 47 --dir distal --level 0.0 [--length 2.0]

The line starts at the tooth's cervical centroid shifted to `level` (in H, along the arch's
gingival direction, from the tooth's G) and runs along dir (distal / buccal / lingual / mesial,
horizontal) for `length` H. Prints the union bodies, the cut and the final field.
"""
import argparse

import numpy as np

import build_full_arch as B

ap = argparse.ArgumentParser()
ap.add_argument("--case", default="0"); ap.add_argument("--arch", default="lower")
ap.add_argument("--tooth", default="47"); ap.add_argument("--dir", default="distal")
ap.add_argument("--level", type=float, default=0.0); ap.add_argument("--length", type=float, default=2.0)
ap.add_argument("--n", type=int, default=21)
ap.add_argument("--off-buccal", type=float, default=0.0, help="start offset (H), horizontal buccal")
ap.add_argument("--off-distal", type=float, default=0.0, help="start offset (H), horizontal distal")
a = ap.parse_args()
ctx, _ = B.build_context_cached(a.case, a.arch)
T, H, g = ctx["teeth"][a.tooth], ctx["H"], ctx["g"]
md = T["md"] - (T["md"] @ g) * g; md /= np.linalg.norm(md)
fa = T["f"] - (T["f"] @ g) * g; fa /= np.linalg.norm(fa)
d = {"distal": md, "mesial": -md, "buccal": fa, "lingual": -fa, "occlusal": -g}[a.dir]
start = T["c"] + g * ((T["G"] @ g + a.level * H) - T["c"] @ g) + (a.off_buccal * fa + a.off_distal * md) * H
# distance outside the crown at the start (for orienting the probe)
print(f"start: {T['tree'].query(start)[0] / H:.3f} H from the crown surface samples; beta {T['tissue_beta']:.2f}")
pts = start + np.outer(np.linspace(0, a.length * H, a.n), d)
comp = {}
f = B.field(ctx, pts, comp)
# separate the pads and the ridge
rid = B.ridge_field(ctx, pts)
pads = np.full(len(pts), 1e3)
for pad in ctx["pads"]:
    q = (pts - pad["centre"]) @ pad["axes"].T / pad["radii"]
    pads = np.minimum(pads, (np.linalg.norm(q, axis=1) - 1) * pad["radii"].min())
print(f"{a.tooth} {a.dir} level {a.level} H (H={H:.2f}); values in H")
for i in range(len(pts)):
    print(f" s={i * a.length / (a.n - 1):4.2f}H " + " ".join(f"{k}={v[i] / H:+.3f}" for k, v in comp.items() if k != "h_local")
          + f" ridge={rid[i] / H:+.3f} pads={pads[i] / H:+.3f} FIELD={f[i] / H:+.3f}")
