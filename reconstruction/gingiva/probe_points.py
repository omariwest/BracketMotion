"""D6D-3R2 diagnostic: field terms at given points, optionally with generator parameters overridden.

    python probe_points.py --case 0 --arch lower --appliance 43 --inside-of <gum.glb> [--set key=json ...]

Points: the samples of one appliance (same sampling as validate_full_arch.appliance_clearance) that lie
inside the given gum mesh. Prints the final field and its main terms (negative = tissue) as min / median /
max over those points, so a parameter override can be attributed to a change of tissue there.
"""
import argparse
import json

import numpy as np
import trimesh

import build_full_arch as B
from arch_common import case_paths
from gingiva_common import winding_inside
from validate_static_gingiva import load_gum

ap = argparse.ArgumentParser()
ap.add_argument("--case", default="0"); ap.add_argument("--arch", default="lower")
ap.add_argument("--appliance", default="43"); ap.add_argument("--inside-of", default="",
                                                                help="gum mesh; omitted: all samples of the appliance")
ap.add_argument("--set", action="append", default=[])
a = ap.parse_args()
for kv in a.set:
    k, v = kv.split("=", 1)
    B.P[k] = json.loads(v)
scene = trimesh.load(case_paths(a.case)["work"] / f"appliances-{a.arch}.glb", force="scene", process=False)
gum = load_gum(a.inside_of) if a.inside_of else None
for node in scene.graph.nodes_geometry:
    if node.split("_")[1] != a.appliance:
        continue
    T, g = scene.graph[node]
    m = scene.geometry[g].copy(); m.apply_transform(T)
    S, _ = trimesh.sample.sample_surface_even(m, 4000, seed=1); S = np.asarray(S)
    pts = S[winding_inside(gum.vertices, gum.faces, S)] if gum is not None else S
ctx, _ = B.build_context_cached(a.case, a.arch)
comp = {}
F = B.field(ctx, pts, comp)
H = ctx["H"]
print(f"{len(pts)} points; overrides {a.set or 'none'}; tissue (F<0) at {int((F < 0).sum())}")
for k in ("dmin", "cut", "own_cut", "cone", "pin", "union", "collar", "papilla", "alveolus"):
    v = comp[k] / (1 if k == "pin" else H)
    print(f"  {k:9s} min {v.min():7.3f}  median {np.median(v):7.3f}  max {v.max():7.3f}")
print(f"  {'final':9s} min {F.min() / H:7.3f}  median {np.median(F) / H:7.3f}  max {F.max() / H:7.3f}")
