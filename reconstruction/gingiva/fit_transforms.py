"""Fit canonical SSM teeth to the two committed research H5 cases.

This is deliberately offline and independent of the viewer.  It computes a
uniform similarity transform from all 1,500 canonical points for each tooth,
then transfers the existing canonical landmark patches to the actual fitted
cloud.  The resulting JSON is the only fitting input consumed by Blender.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import h5py
import numpy as np

FDI = (11, 12, 13, 14, 15, 16, 17, 21, 22, 23, 24, 25, 26, 27, 31, 32, 33, 34, 35, 36, 37, 41, 42, 43, 44, 45, 46, 47)
UPPER = {11: 0, 12: 1, 13: 2, 14: 3, 15: 4, 16: 5, 17: 6, 21: 7, 22: 8, 23: 9, 24: 10, 25: 11, 26: 12, 27: 13}


def similarity(source: np.ndarray, target: np.ndarray) -> tuple[float, np.ndarray, np.ndarray, float]:
    """Return scale, column-vector rotation, translation, RMS residual."""
    a = source.mean(axis=0)
    b = target.mean(axis=0)
    xa = source - a
    xb = target - b
    cov = xa.T @ xb / len(source)
    u, singular, vt = np.linalg.svd(cov)
    d = np.eye(3)
    d[-1, -1] = np.sign(np.linalg.det(vt.T @ u.T)) or 1.0
    r = vt.T @ d @ u.T
    scale = float(np.trace(np.diag(singular) @ d) / (np.sum(xa * xa) / len(source)))
    t = b - scale * (r @ a)
    fitted = (source @ r.T) * scale + t
    rms = float(np.sqrt(np.mean(np.sum((fitted - target) ** 2, axis=1))))
    return scale, r, t, rms


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", type=Path, default=Path(__file__).resolve().parents[2])
    ap.add_argument("--out", type=Path, default=Path(__file__).with_name("fit-transforms.json"))
    args = ap.parse_args()
    root = args.repo.resolve()
    canonical = json.loads((root / "public/research/canonical-ssm-means.json").read_text())
    points = {int(t["fdi"]): np.asarray(t["points"], dtype=np.float64) for t in canonical["teeth"]}
    landmarks = json.loads((root / "reconstruction/landmarks/bracket-landmarks-v2.json").read_text())
    patches = {int(t["fdi"]): {x["landmark"]: x["patch_point_indices"] for x in t["landmarks"]} for t in landmarks["teeth"]}
    result = {"schema": "bracketmotion-gingiva-fits-v1", "upstream_commit": canonical["upstream_commit"], "teeth": {}, "cases": {}}
    for case in (0, 1):
        with h5py.File(Path(f"C:/Users/Public/bracketmotion-case{case}-demo.h5"), "r") as h5:
            clouds = np.asarray(h5["EMOPT/UPPER_PRED"], dtype=np.float64)
        result["cases"][str(case)] = {}
        for fdi in FDI:
            if fdi not in UPPER:
                continue
            cloud = clouds[UPPER[fdi]]
            scale, rot, trans, rms = similarity(points[fdi], cloud)
            marks = {label: cloud[np.asarray(indices, dtype=int)].mean(axis=0).tolist() for label, indices in patches[fdi].items()}
            result["cases"][str(case)][str(fdi)] = {
                "scale": scale, "rotation": rot.tolist(), "translation": trans.tolist(),
                "rms_residual": rms, "landmarks": marks,
            }
        result["cases"][str(case)]["_fit_summary"] = {
            "teeth": 14, "points_per_tooth": 1500,
            "max_rms_residual": max(result["cases"][str(case)][str(f)]["rms_residual"] for f in UPPER),
            "mean_rms_residual": float(np.mean([result["cases"][str(case)][str(f)]["rms_residual"] for f in UPPER])),
        }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps({"out": str(args.out), "case0": result["cases"]["0"]["_fit_summary"], "case1": result["cases"]["1"]["_fit_summary"]}, indent=2))


if __name__ == "__main__":
    main()
