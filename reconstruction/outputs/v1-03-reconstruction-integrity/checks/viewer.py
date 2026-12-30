"""V1-03: does the live viewer draw exactly the prepared files? Scenes come from the running page through the
existing exporter (V1-02a checks/export-v1.mjs, states "plain" and "raised").
  python viewer.py <scene dir>
"""
import base64, sys

import numpy as np

from common import *

KIND = ("", "central-incisor", "lateral-incisor", "canine", "first-premolar", "second-premolar", "first-molar", "second-molar")
QUAD = {1: "upper-right", 2: "upper-left", 3: "lower-left", 4: "lower-right"}
POSES = json.loads((REPO / "scripts/test-interarch-elastics.poses.json").read_text("utf-8"))
for case in (0, 1):
    V = viewer_crowns(case); L = {}
    for state in ("plain", "raised"):
        items = json.loads((Path(sys.argv[1]) / f"case{case}-{state}.json").read_text("utf-8"))
        pts = lambda k: np.frombuffer(base64.b64decode(k["positions"]), np.float32).reshape(-1, 3).astype(float)
        crowns = {k["id"]: pts(k) for k in items if k["kind"] == "crown"}
        L[state] = {f: crowns[f"{QUAD[f // 10]}-{KIND[f % 10]}"] for f in FDI_ORDER}, {int(k["id"].split("_")[-1]): np.array(k["matrix"]).reshape(4, 4).T for k in items if k["kind"] == "appliance"}
    C, A = L["plain"]
    exact = max(np.abs(C[f] - V[f].vertices).max() if C[f].shape == V[f].vertices.shape else cKDTree(V[f].vertices).query(C[f])[0].max() for f in FDI_ORDER)
    pose = max(np.abs(A[int(f)] - np.array(m).reshape(4, 4).T).max() for f, m in POSES[f"case{case}"].items())
    print(f"case {case}: live crowns against the GLB, largest coordinate difference {exact:.1e} (no recentring, scaling or axis change); live attachments against the pose file used offline {pose:.1e}")
    wrong = sum(cKDTree(viewer_crowns(1 - case)[f].vertices).query(C[f])[0].max() > .05 for f in FDI_ORDER)
    print(f"    control: against the other case's file {wrong} of 28 crowns differ")
    R, B = L["raised"]
    s, Rr, t = similarity(np.vstack([C[f] for f in LOWER]), np.vstack([R[f] for f in LOWER])); left = max(np.abs(s * C[f] @ Rr + t - R[f]).max() for f in LOWER)
    print(f"    raised preview: upper crowns moved {max(np.abs(R[f] - C[f]).max() for f in UPPER):.1e}; lower arch turned {np.degrees(Rotation.from_matrix(Rr).magnitude()):.3f} deg as one rigid body (scale {s:.6f}, left over {left:.1e}); lower attachments follow within {max(np.abs((np.c_[A[f][:3, 3][None] @ Rr * s + t] - B[f][:3, 3])).max() for f in LOWER):.1e}")
