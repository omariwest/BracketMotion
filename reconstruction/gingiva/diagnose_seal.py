"""D6D-3R1 diagnostic: margin-seal distance to discrete gum samples vs exact distance to the surface.

    python diagnose_seal.py --case 1 --arch upper [--mesh path.glb]

measure() takes the seal as the distance from each crown margin-ring point to the nearest of
250k samples on the gingiva surface. On a full arch (with palate and base) the mean sample
spacing is a sizeable fraction of a molar's O->G, so part of that distance is sampling
resolution, not a gap. This script recomputes the same ring points exactly as measure() does
and reports both distances, plus the expected spacing artefact.
"""
import argparse
import json

import igl
import numpy as np
import trimesh
from scipy.spatial import cKDTree

from arch_common import ARCH_TEETH, case_paths, load_crowns, load_frames
from gingiva_common import tooth_axes, winding_inside
from validate_static_gingiva import BINS, load_gum

ap = argparse.ArgumentParser()
ap.add_argument("--case", default="1")
ap.add_argument("--arch", default="upper")
ap.add_argument("--mesh", default=None)
a = ap.parse_args()
paths = case_paths(a.case, a.arch)
gum = load_gum(a.mesh or paths["gum_glb"])
ids = ARCH_TEETH[a.arch]
frames = load_frames(a.case)
crowns = load_crowns(a.case, ids)
V, F = np.asarray(gum.vertices, float), np.asarray(gum.faces, np.int64)
gs, _ = trimesh.sample.sample_surface_even(trimesh.Trimesh(V, F, process=False), 250000, seed=3)
gtree = cKDTree(gs)
spacing = float(np.sqrt(gum.area / len(gs)))
print(json.dumps({"gum_area": round(float(gum.area), 1), "samples": len(gs), "mean_sample_spacing": round(spacing, 4)}))
for f in ids:
    A = tooth_axes(frames[f], np.asarray(crowns[f].vertices))
    O, u, fa, m, h, c = A["O"], A["u"], A["f"], A["m"], A["h"], A["c"]
    S, _ = trimesh.sample.sample_surface_even(crowns[f], 15000, seed=11)
    S = np.asarray(S)
    ts = (S - O) @ u
    phi = np.arctan2((S - c) @ m, (S - c) @ fa)
    bins = ((phi + np.pi) / (2 * np.pi) * BINS).astype(int) % BINS
    cov = winding_inside(V, F, S)
    t_m = np.full(BINS, np.inf); np.minimum.at(t_m, bins[cov], ts[cov])
    ring = []
    for k in range(BINS):
        sel = bins == k
        if np.isfinite(t_m[k]):
            j = np.argmin(np.abs(ts[sel] - t_m[k])); ring.append(S[sel][j])
    ring = np.array(ring)
    d_samp = gtree.query(ring)[0] / h
    d_exact = np.sqrt(igl.point_mesh_squared_distance(ring, V, F)[0]) / h
    print(f, json.dumps({"h": round(h, 3), "bins_with_margin": len(ring), "spacing_OG": round(spacing / h, 4),
                         "p95_samples_OG": round(float(np.percentile(d_samp, 95)), 4),
                         "p95_exact_OG": round(float(np.percentile(d_exact, 95)), 4),
                         "max_exact_OG": round(float(d_exact.max()), 4)}))
