"""D6D-3 Part A: regeneration at finalised tooth positions (the hybrid's second half).

For each pose written by make_poses.py, the full-arch generator is re-run at the moved
crowns twice: a full regeneration on the rest lattice, and a local regeneration that
recomputes only the boxes around the moved teeth and their neighbours and keeps the
stored rest volume elsewhere. Each result is validated with validate_full_arch.py
(posed crowns, unchanged thresholds), timed, and compared with the other.

    python run_movement_regeneration.py --case 1 --arch upper
Needs _work/<arch>/rest/volume.npz (build_full_arch.py --keep-volume).
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import trimesh
from scipy.spatial import cKDTree

from arch_common import OUT_ROOT, case_paths
from validate_static_gingiva import load_gum

HERE = Path(__file__).resolve().parent
PY = sys.executable


def run(args):
    t = time.time()
    r = subprocess.run([PY, *args], cwd=HERE, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(f"{args}: {r.stderr[-2000:]}")
    return time.time() - t


def surface_distance(a, b, n=60000):
    """Symmetric sample-to-surface distances between two meshes (p95, max)."""
    out = []
    for x, y in ((a, b), (b, a)):
        S, _ = trimesh.sample.sample_surface_even(x, n, seed=5)
        d, _ = cKDTree(trimesh.sample.sample_surface_even(y, 4 * n, seed=6)[0]).query(S)
        out.append(d)
    d = np.concatenate(out)
    return float(np.percentile(d, 95)), float(d.max())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--case", default="1")
    ap.add_argument("--arch", default="upper")
    ap.add_argument("--poses", default="rotate_12_15deg,diastema_11_21_0.15OG,extrude_12_0.10OG")
    a = ap.parse_args()
    paths = case_paths(a.case, a.arch)
    rest_vol = paths["work_arch"] / "rest" / "volume.npz"
    rest_mesh = load_gum(paths["work_arch"] / "rest" / "gingiva-budget.glb")
    rest_params = json.loads((paths["work_arch"] / "rest" / "gingiva-params.json").read_text())
    pose_dir = case_paths(a.case)["work"] / "poses"
    out = OUT_ROOT / "movement"
    out.mkdir(parents=True, exist_ok=True)
    report = {"schema": "bracketmotion-d6d-3-regeneration-v1", "case": a.case, "arch": a.arch,
              "rest_field_seconds": rest_params["field_seconds"], "voxel": rest_params["voxel"],
              "note": "posed crowns are moved in memory only; thresholds are the unchanged D6D-2/D6D-3 targets",
              "poses": {}}
    for name in a.poses.split(","):
        pose = pose_dir / f"{name}.json"
        rec = {}
        meshes = {}
        for mode in ("full", "local"):
            tag = f"pose-{name}-{mode}"
            flag = ["--grid-from", str(rest_vol)] if mode == "full" else ["--local-from", str(rest_vol)]
            wall = run(["build_full_arch.py", "--case", a.case, "--arch", a.arch, "--pose", str(pose), "--tag", tag, *flag])
            glb = paths["work_arch"] / tag / "gingiva-budget.glb"
            run(["validate_full_arch.py", "--case", a.case, "--arch", a.arch, "--tag", tag, "--mesh", str(glb), "--skip-appliances"])
            prm = json.loads((paths["work_arch"] / tag / "gingiva-params.json").read_text())
            val = json.loads((paths["work_arch"] / tag / "diagnostic-validation.json").read_text())
            failed = [k for k, v in val["checks"].items() if v.get("passed") is False]
            rec[mode] = {"seconds": round(wall, 1), "field_seconds": prm["field_seconds"], "failed_checks": failed,
                         "topology": prm["budget_topology"], "local_regeneration": prm.get("local_regeneration")}
            meshes[mode] = load_gum(glb)
            print(name, mode, rec[mode], flush=True)
        p95, mx = surface_distance(meshes["full"], meshes["local"])
        rec["local_vs_full_surface_distance"] = {"p95": round(p95, 4), "max": round(mx, 4),
                                                 "p95_OG_of_H": round(p95 / rest_params["H"], 4)}
        p95r, mxr = surface_distance(rest_mesh, meshes["full"])
        rec["full_vs_rest_surface_distance"] = {"p95": round(p95r, 4), "max": round(mxr, 4)}
        report["poses"][name] = rec
        (out / f"case{a.case}-regeneration-report.json").write_text(json.dumps(report, indent=1))
    print("written", out / f"case{a.case}-regeneration-report.json")


if __name__ == "__main__":
    main()
