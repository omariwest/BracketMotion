"""D6D-3 Part A: finalized tooth positions for the regeneration (hybrid) evidence.

Writes rigid pose files (fdi -> 4x4, data frame) for the D6D-2 stress tests (unchanged)
and the largest non-colliding move studied in movement_study.py. Pivot = cervical
centroid, axes from each tooth's own frame, exactly as in the D6D-2 rig.

    python make_poses.py --case 1
"""
from __future__ import annotations

import argparse
import json

import numpy as np

from arch_common import case_paths, load_crowns, load_frames
from gingiva_common import tooth_axes
from movement_study import rigid

POSES = {
    # name: [(fdi, kind, amount)], kind: rot (deg about long axis) | extrude | distal (fraction of own O->G)
    "rotate_12_15deg": [("12", "rot", 15.0)],
    "diastema_11_21_0.15OG": [("11", "distal", 0.15), ("21", "distal", 0.15)],
    "extrude_12_0.10OG": [("12", "extrude", 0.10)],
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--case", default="1", choices=("0", "1"))
    a = ap.parse_args()
    frames = load_frames(a.case)
    teeth = sorted({f for moves in POSES.values() for f, _, _ in moves})
    crowns = load_crowns(a.case, teeth)
    ax = {f: tooth_axes(frames[f], np.asarray(crowns[f].vertices)) for f in teeth}
    out = case_paths(a.case)["work"] / "poses"
    out.mkdir(parents=True, exist_ok=True)
    for name, moves in POSES.items():
        pose = {}
        for f, kind, amt in moves:
            A = ax[f]
            if kind == "rot":
                M = rigid(A["c"], A["u"], amt, np.zeros(3))
            elif kind == "extrude":
                M = rigid(A["c"], A["u"], 0.0, -amt * A["h"] * A["u"])
            else:
                M = rigid(A["c"], A["u"], 0.0, amt * A["h"] * A["distal"])
            pose[f] = M.tolist()
        (out / f"{name}.json").write_text(json.dumps(pose, indent=1))
        print(name, {f: np.round(np.array(M)[:3, 3], 3).tolist() for f, M in pose.items()})


if __name__ == "__main__":
    main()
