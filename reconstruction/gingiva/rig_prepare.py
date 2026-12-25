"""Prepare the per-tooth skin for a validated static gingiva GLB (D6D-2, Part C).

Writes <case>/_work/rig-weights.npz (vertex positions of the exported static GLB
and their joint weights) and rig-spec.json (joint pivots/axes from each tooth's
own frame, and the two movement tests). Blender (rig_scene.py) builds the
armature from these and exports the skinned GLB.

    python rig_prepare.py --case 1
"""
from __future__ import annotations

import argparse
import json

import numpy as np

from gingiva_common import NEIGHBOURS, SEGMENT, case_paths, load_crowns, load_frames, sha256, tooth_axes
from skinning import JOINTS, H, W, compute_weights, harmonic_weights
from validate_static_gingiva import load_gum

ROTATE_TOOTH, ROTATE_DEG = "12", 15.0
DIASTEMA_TEETH, DIASTEMA_FRACTION = ("11", "21"), 0.15


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--case", default="1", choices=("0", "1"))
    # Measured on case 1 (D6D-2): the distance-share weights keep every soft-tissue check
    # at every pose; harmonic variants reduced some inversions but exposed crown surface.
    ap.add_argument("--weights", default="shepard", choices=("harmonic", "shepard"))
    a = ap.parse_args()
    paths = case_paths(a.case)
    frames = load_frames(a.case)
    crowns = load_crowns(a.case, SEGMENT + NEIGHBOURS)
    axes = {f: tooth_axes(frames[f], np.asarray(crowns[f].vertices)) for f in SEGMENT}
    h_mean = float(np.mean([axes[f]["h"] for f in SEGMENT]))
    gum = load_gum(paths["gum_glb"])
    V = np.asarray(gum.vertices, float)
    if a.weights == "harmonic":
        Wd, info = harmonic_weights(V, np.asarray(gum.faces), crowns, h_mean)
        wparams = {"method": "harmonic (cotangent Laplacian)", **H}
    else:
        Wd, info = compute_weights(V, crowns, h_mean)
        wparams = {"method": "inverse-square distance share x mobility", **W}
    np.savez_compressed(paths["work"] / "rig-weights.npz", verts=V, weights=Wd, joints=np.array(JOINTS))
    spec = {
        "case": a.case,
        "static_glb_sha256": sha256(paths["gum_glb"]),
        "crown_glb_sha256": sha256(paths["crown_glb"]),
        "frames_sha256": sha256(paths["frames"]),
        "h_mean": h_mean,
        "weight_params": wparams,
        "joints": {f: {"pivot": axes[f]["c"].tolist(), "long_axis": axes[f]["u"].tolist(),
                       "facial": axes[f]["f"].tolist(), "distal": axes[f]["distal"].tolist(), "h": axes[f]["h"]}
                   for f in SEGMENT},
        "base_pivot": np.mean([axes[f]["c"] for f in SEGMENT], axis=0).tolist(),
        "tests": {
            "rotate_12": {"description": f"FDI {ROTATE_TOOTH} rotated {ROTATE_DEG} deg about its own long axis "
                                         "(right-handed about the gingivally pointing axis), pivot at the cervical centroid",
                          "moves": {ROTATE_TOOTH: {"axis": axes[ROTATE_TOOTH]["u"].tolist(), "angle_deg": ROTATE_DEG,
                                                   "translation": [0.0, 0.0, 0.0]}}},
            "diastema_11_21": {"description": f"FDI 11 and 21 translated distally by {DIASTEMA_FRACTION} of their own O->G",
                               "moves": {f: {"axis": axes[f]["u"].tolist(), "angle_deg": 0.0,
                                             "translation": (DIASTEMA_FRACTION * axes[f]["h"] * axes[f]["distal"]).tolist()}
                                         for f in DIASTEMA_TEETH}},
        },
        "timeline": {"fps": 24, "rest_frame": 1, "full_frame": 21, "return_frame": 41,
                     "interpolation": "linear (translation lerp, rotation slerp)"},
        "weight_stats": {
            "vertices": int(len(V)),
            "max_influences_used": int((Wd > 0).sum(axis=1).max()),
            "static_vertices_fraction": float((Wd[:, 0] > 0.999).mean()),
            "rigid_to_one_tooth_fraction": float((Wd[:, 1:].max(axis=1) > 0.98).mean()),
        },
    }
    (paths["work"] / "rig-spec.json").write_text(json.dumps(spec, indent=1))
    print(json.dumps(spec["weight_stats"], indent=1))


if __name__ == "__main__":
    main()
