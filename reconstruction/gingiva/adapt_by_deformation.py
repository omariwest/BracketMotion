"""D6D-2 Part B experiment: adapt the case 1 master to another case by deformation.

Alternative to generating the tissue directly from the target crowns. The case 1
gingiva is carried by the same per-tooth skin used for movement; each tooth joint
receives the similarity transform that maps the case 1 tooth frame (cervical
centroid, long axis, facial, O->G length) onto the target case's frame, and the
base joint the best-fit similarity of all six frames. The result is validated
against the target case's actual crowns with the same checks as the directly
generated model, so both approaches are compared on measured geometry.

    python adapt_by_deformation.py --source 1 --target 0
"""
from __future__ import annotations

import argparse
import json

import numpy as np
import trimesh

from gingiva_common import SEGMENT, case_paths, load_crowns, load_frames, tooth_axes
from validate_static_gingiva import load_gum, measure, topology


def frame_matrix(A):
    return np.stack([A["u"], A["f"], A["m"]], axis=1)


def similarity(A_src, A_dst):
    R = frame_matrix(A_dst) @ frame_matrix(A_src).T
    s = A_dst["h"] / A_src["h"]
    M = np.eye(4); M[:3, :3] = s * R; M[:3, 3] = A_dst["c"] - s * R @ A_src["c"]
    return M


def umeyama(X, Y):
    mx, my = X.mean(0), Y.mean(0)
    Xc, Yc = X - mx, Y - my
    U, S, Vt = np.linalg.svd(Yc.T @ Xc / len(X))
    d = np.sign(np.linalg.det(U @ Vt))
    D = np.diag([1, 1, d])
    R = U @ D @ Vt
    s = np.trace(np.diag(S) @ D) / (Xc ** 2).sum(1).mean()
    M = np.eye(4); M[:3, :3] = s * R; M[:3, 3] = my - s * R @ mx
    return M


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", default="1")
    ap.add_argument("--target", default="0")
    a = ap.parse_args()
    src, dst = case_paths(a.source), case_paths(a.target)
    fs, fd = load_frames(a.source), load_frames(a.target)
    cs, cd = load_crowns(a.source, SEGMENT), load_crowns(a.target, SEGMENT)
    As = {f: tooth_axes(fs[f], np.asarray(cs[f].vertices)) for f in SEGMENT}
    Ad = {f: tooth_axes(fd[f], np.asarray(cd[f].vertices)) for f in SEGMENT}
    rig = np.load(src["work"] / "rig-weights.npz")
    joints = [str(j) for j in rig["joints"]]
    gum = load_gum(src["gum_glb"])
    V = np.asarray(gum.vertices)
    # weights were computed on exactly these vertices (rig_prepare.py)
    if np.abs(rig["verts"] - V).max() > 1e-6:
        raise RuntimeError("weights do not belong to this gingiva mesh")
    Wd = rig["weights"]
    pts_s = np.vstack([np.stack([As[f]["c"], As[f]["O"], As[f]["G"]]) for f in SEGMENT])
    pts_d = np.vstack([np.stack([Ad[f]["c"], Ad[f]["O"], Ad[f]["G"]]) for f in SEGMENT])
    mats = {"base": umeyama(pts_s, pts_d)}
    for f in SEGMENT:
        mats[f] = similarity(As[f], Ad[f])
    Vh = np.c_[V, np.ones(len(V))]
    out = np.zeros_like(V)
    for k, j in enumerate(joints):
        out += Wd[:, k:k + 1] * (Vh @ mats[j].T)[:, :3]
    F = np.asarray(gum.faces)
    deformed = trimesh.Trimesh(out, F, process=False)
    dst["work"].mkdir(parents=True, exist_ok=True)
    deformed.export(dst["work"] / f"deformed-from-case{a.source}.glb")
    n0 = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    n1 = np.cross(out[F[:, 1]] - out[F[:, 0]], out[F[:, 2]] - out[F[:, 0]])
    checks, diag = measure(out, F, cd, Ad)
    res = {
        "approach": f"deform case {a.source} master onto case {a.target} crowns (per-tooth similarity skinning)",
        "topology": topology(deformed),
        "inverted_triangles": int((np.einsum("ij,ij->i", n0, n1) < 0).sum()),
        "checks": checks,
        "diagnostics_sample": {k: v[:5] for k, v in diag.items()},
        "passed": all(c.get("passed", True) for c in checks.values()),
    }
    (dst["out"].parent / f"adaptation-by-deformation-case{a.source}-to-case{a.target}.json").write_text(
        json.dumps(res, indent=1, default=float) + "\n")
    print(json.dumps({k: v.get("passed") for k, v in checks.items()}, indent=1))
    for k, v in checks.items():
        if not v.get("passed", True):
            print(k, json.dumps(v.get("per_tooth", v.get("per_embrasure")))[:600])


if __name__ == "__main__":
    main()
