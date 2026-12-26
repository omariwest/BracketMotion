"""D6D-3R2 movement regression pose (posterior, cap-frame tooth).

The R2 changes act on premolars and molars (cap frame, vertical margin, posterior embrasures); the R1
benchmark poses move only upper incisors. One posterior pose checks that the preview path (cached context,
rigid update of the crown-derived cap normal) still agrees with offline regeneration. Same rigid helper,
pivot and axes as make_poses.py.

    python make_poses_r2.py      # writes case 0 _work/poses/rotate_45_10deg.json
"""
from __future__ import annotations

import json

import numpy as np

from arch_common import case_paths, load_crowns, load_frames
from gingiva_common import tooth_axes
from movement_study import rigid


def main():
    case, f, deg = "0", "45", 10.0
    frames = load_frames(case)
    crowns = load_crowns(case, [f])
    A = tooth_axes(frames[f], np.asarray(crowns[f].vertices))
    out = case_paths(case)["work"] / "poses"
    out.mkdir(parents=True, exist_ok=True)
    M = rigid(A["c"], A["u"], deg, np.zeros(3))
    (out / "rotate_45_10deg.json").write_text(json.dumps({f: M.tolist()}, indent=1))
    print("rotate_45_10deg", np.round(M[:3, 3], 3).tolist())


if __name__ == "__main__":
    main()
