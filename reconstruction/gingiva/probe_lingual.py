"""D6D-3R2 diagnostic: field terms along a horizontal line from a tooth's lingual (or buccal) rim outward.

    python probe_lingual.py --case 0 --arch lower --tooth 45 [--side lingual] [--below 0.05]

The line starts at the tooth's cervical centroid, runs horizontally (perpendicular to the arch vertical)
along -facial (lingual) or +facial, at `below` H apical of the tooth's designed margin on that side.
Prints distance to the nearest crown, cut, cone, lingual weight, cone-free suppression, alveolus,
collar, union and final field. Negative field = tissue.
"""
import argparse

import numpy as np

import build_full_arch as B

ap = argparse.ArgumentParser()
ap.add_argument("--case", default="0"); ap.add_argument("--arch", default="lower")
ap.add_argument("--tooth", default="45"); ap.add_argument("--side", default="lingual")
ap.add_argument("--below", type=float, default=0.05)
a = ap.parse_args()
ctx, _ = B.build_context_cached(a.case, a.arch)
T, H, g = ctx["teeth"][a.tooth], ctx["H"], ctx["g"]
fa = T["f"] - (T["f"] @ g) * g; fa /= np.linalg.norm(fa)
d = -fa if a.side == "lingual" else fa
phis, prof = T["marginc"]
ang = float(np.arctan2(d @ T["mc"], d @ T["fc"]))
Mm = float(np.interp(ang, phis, prof, period=2 * np.pi))
lvl = (T["O"] + T["uc"] * Mm) @ g + a.below * H
base = T["c"] + g * (lvl - T["c"] @ g)
xs = np.linspace(0, 1.4, 57) * H
pts = base + np.outer(xs, d)
comp = {}
F = B.field(ctx, pts, comp)
print(f"case {a.case} {a.tooth} {a.side}: cap_frame={T.get('cap_frame')} margin t={Mm:.3f}; line {a.below} H apical of it")
print("   x/H  dmin/H   cut/H  cone/H  ling   pin  alv/H  collar/H union/H  final/H")
for i in range(0, len(xs), 2):
    print(f"  {xs[i]/H:5.2f} {comp['dmin'][i]/H:6.3f} {comp['cut'][i]/H:7.3f} {comp['cone'][i]/H:6.3f} {comp['ling'][i]:5.2f} "
          f"{comp['pin'][i]:5.2f} {comp['alveolus'][i]/H:6.3f} {comp['collar'][i]/H:7.3f} {comp['union'][i]/H:7.3f} {F[i]/H:7.3f}")
