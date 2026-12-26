"""D6D-3R1 diagnostic: per-tooth frame tilt and crown cervical geometry (read-only).

    python diagnose_crowns.py --case 0 --arch lower

For each tooth: O->G length h, angle of the frame long axis from the arch's vertical, the
direction of that lean (facial / distal components), whether the crown mesh is open at the
neck (boundary loop = true cervical line), and the spread of the crown's cervical extent
around the frame axis (t_ext max-min, in h): a large spread means the cervical line is
strongly inclined relative to the frame axis (or the axis is not the crown's own axis).
"""
import argparse
import json

import numpy as np

from arch_common import ARCH_TEETH, load_crowns, load_frames

ap = argparse.ArgumentParser()
ap.add_argument("--case", default="0")
ap.add_argument("--arch", default="lower")
a = ap.parse_args()
frames = load_frames(a.case)
ids = ARCH_TEETH[a.arch]
meshes = load_crowns(a.case, ids)
g = np.array([0, 1.0 if a.arch == "upper" else -1.0, 0])
rows = {}
for f in ids:
    fr = frames[f]; m = meshes[f]
    O, G = np.array(fr["O"]), np.array(fr["G"])
    u = np.array(fr["long_axis"], float); u /= np.linalg.norm(u)
    fa = np.array(fr["facial"], float); fa -= fa.dot(u) * u; fa /= np.linalg.norm(fa)
    md = np.array(fr["mesiodistal"], float); md -= md.dot(u) * u; md /= np.linalg.norm(md)
    h = float(np.linalg.norm(G - O))
    tilt = float(np.degrees(np.arccos(np.clip(u @ g, -1, 1))))
    lean = u - (u @ g) * g
    # crown own principal axis (largest-variance direction is mesiodistal for molars; use
    # the direction from occlusal-most to cervical-most centroid instead)
    V = np.asarray(m.vertices)
    t = (V - O) @ u
    top = V[t < np.percentile(t, 15)].mean(0); bot = V[t > np.percentile(t, 85)].mean(0)
    own = bot - top; own /= np.linalg.norm(own)
    edges = m.edges_sorted
    _, cnt = np.unique(edges, axis=0, return_counts=True)
    c = V[(t > 0.78 * h) & (t < 0.95 * h)].mean(0)
    ang = np.arctan2((V - c) @ np.cross(u, fa), (V - c) @ fa)
    b = ((ang + np.pi) / (2 * np.pi) * 36).astype(int) % 36
    ext = np.full(36, -np.inf); np.maximum.at(ext, b, t)
    ext = ext[np.isfinite(ext)]
    rows[f] = {"h": round(h, 3), "axis_tilt_from_vertical_deg": round(tilt, 1),
               "lean_facial": round(float(lean @ fa), 3), "lean_distal": round(float(lean @ md), 3),
               "angle_axis_vs_crown_centroid_axis_deg": round(float(np.degrees(np.arccos(np.clip(own @ u, -1, 1)))), 1),
               "crown_tilt_from_vertical_deg": round(float(np.degrees(np.arccos(np.clip(own @ g, -1, 1)))), 1),
               "boundary_edges": int((cnt == 1).sum()), "watertight": bool(m.is_watertight),
               "cervical_extent_spread_h": round(float((ext.max() - ext.min()) / h), 3),
               "G_beyond_crown_extent_h": round(float(((G - O) @ u - ext.max()) / h), 3)}
for f, r in rows.items():
    print(f, json.dumps(r))
