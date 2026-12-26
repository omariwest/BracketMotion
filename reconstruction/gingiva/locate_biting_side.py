"""D6D-3R1 diagnostic: where are the vertices flagged by no_tissue_on_biting_side?

Same rule as validate_static_gingiva.measure (vertex nearest to crown f, outside every crown, within
0.25 O->G, more than 0.03 O->G occlusal of the lowest covered crown sample in its 5-degree bin).
For each flagged vertex it prints the angle from facial (+ = mesial for the tooth's m axis), its
height t (O->G units, 0 = O at the cusp side, 1 = G), the bin margin, the distance to the crown and
the vertex's height above the design margin. Diagnostic only: thresholds are not changed here.

    python locate_biting_side.py --case 1 --arch upper --teeth 17,16 [--mesh path.glb]
"""
import argparse
import json
from pathlib import Path

import numpy as np
import trimesh
from scipy.spatial import cKDTree

from arch_common import ARCH_TEETH, case_paths, load_crowns, load_frames
from gingiva_common import tooth_axes, winding_inside
from validate_static_gingiva import BINS, load_gum


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--case", default="1")
    ap.add_argument("--arch", default="upper")
    ap.add_argument("--teeth", default=None)
    ap.add_argument("--mesh", default=None)
    ap.add_argument("--tag", default="rest")
    ap.add_argument("--json", default=None)
    a = ap.parse_args()
    paths = case_paths(a.case, a.arch)
    ids = ARCH_TEETH[a.arch]
    frames = load_frames(a.case)
    crowns = load_crowns(a.case, ids)
    axes = {f: tooth_axes(frames[f], np.asarray(crowns[f].vertices)) for f in ids}
    params = json.loads((paths["work_arch"] / a.tag / "gingiva-params.json").read_text())
    gum = load_gum(Path(a.mesh) if a.mesh else paths["gum_glb"])
    GV = np.asarray(gum.vertices)
    trees = {f: cKDTree(np.asarray(trimesh.sample.sample_surface_even(crowns[f], 15000, seed=11)[0])) for f in ids}
    best_d = np.full(len(GV), np.inf); best_f = np.empty(len(GV), object)
    for f in ids:
        d, _ = trees[f].query(GV); c = d < best_d; best_d[c] = d[c]; best_f[c] = f
    outside = np.ones(len(GV), bool)
    for f in ids:
        lo, hi = crowns[f].bounds
        cand = np.nonzero(np.all((GV > lo - 1e-6) & (GV < hi + 1e-6), axis=1))[0]
        if len(cand):
            outside[cand] &= ~winding_inside(crowns[f].vertices, crowns[f].faces, GV[cand])
    want = a.teeth.split(",") if a.teeth else ids
    out = {}
    for f in want:
        A = axes[f]; h = A["h"]; S = trees[f].data
        ts_c = (S - A["O"]) @ A["u"]
        phc = np.arctan2((S - A["c"]) @ A["m"], (S - A["c"]) @ A["f"])
        bc = ((phc + np.pi) / (2 * np.pi) * BINS).astype(int) % BINS
        cov = winding_inside(gum.vertices, gum.faces, S)
        t_m = np.full(BINS, np.inf); np.minimum.at(t_m, bc[cov], ts_c[cov])
        sel = np.nonzero((best_f == f) & outside & (best_d < 0.25 * h))[0]
        p = GV[sel]
        ts = (p - A["O"]) @ A["u"]
        phi = np.arctan2((p - A["c"]) @ A["m"], (p - A["c"]) @ A["f"])
        bins = ((phi + np.pi) / (2 * np.pi) * BINS).astype(int) % BINS
        bad = np.nonzero(ts < t_m[bins] - 0.03 * h)[0]
        dm = params["margins"].get(f) if isinstance(params.get("margins"), dict) else None
        rows = []
        for k in bad:
            ang = float(np.degrees(phi[k]))
            row = {"angle_from_facial_deg": round(ang, 1), "t_OG": round(float(ts[k] / h), 3),
                   "bin_margin_t_OG": round(float(t_m[bins[k]] / h), 3),
                   "dist_to_crown_OG": round(float(best_d[sel[k]] / h), 3),
                   "xyz": [round(float(v), 4) for v in p[k]]}
            if dm is not None:
                # generator margin (absolute t along u; its phi is in the tissue frame, which equals the
                # tooth frame for teeth leaning < 10 deg, so this column is approximate on leaning molars)
                row["design_margin_t_OG"] = round(float(np.interp(phi[k], np.asarray(dm["phis"]), np.asarray(dm["t"]),
                                                                  period=2 * np.pi) / h), 3)
            rows.append(row)
        sides = {"facial(|a|<45)": 0, "mesial(45..135)": 0, "distal(-135..-45)": 0, "lingual(|a|>135)": 0}
        for r in rows:
            x = r["angle_from_facial_deg"]
            key = ("facial(|a|<45)" if abs(x) < 45 else "lingual(|a|>135)" if abs(x) > 135
                   else "mesial(45..135)" if x > 0 else "distal(-135..-45)")
            sides[key] += 1
        out[f] = {"flagged": len(rows), "by_side": sides, "vertices": rows}
        print(f, len(rows), sides)
        for r in sorted(rows, key=lambda r: r["angle_from_facial_deg"])[:40]:
            print("   ", r)
    if a.json:
        Path(a.json).write_text(json.dumps(out, indent=1))


if __name__ == "__main__":
    main()
