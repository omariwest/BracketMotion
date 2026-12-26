"""Shared inputs for the D6D-3 full-arch gingiva generator, scene and validators.

Same contract as gingiva_common (D6D-2): only the protected crown GLB and frame
manifest of a case are read; nothing is case-specific beyond those two files.
"""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
# Each refinement writes to its own folder so earlier evidence stays intact (D6D-3R2: d6d-3r2-posterior-fit).
# BM_GINGIVA_OUT selects another output folder name under reconstruction/outputs (e.g.
# d6d-3r1-gingiva-refinement to re-read the R1 deliverables for the baseline comparison).
OUT_NAME = os.environ.get("BM_GINGIVA_OUT", "d6d-3r2-posterior-fit")
OUT_ROOT = ROOT / "reconstruction/outputs" / OUT_NAME
MASTER_PREFIX = {"d6d-3-full-arch-gingiva": "D6D-3", "d6d-3r1-gingiva-refinement": "D6D-3R1"}.get(OUT_NAME, "D6D-3R2")

ARCH_TEETH = {
    # anatomical order along the arch, right distal -> left distal (patient's view)
    "upper": ("17", "16", "15", "14", "13", "12", "11", "21", "22", "23", "24", "25", "26", "27"),
    "lower": ("47", "46", "45", "44", "43", "42", "41", "31", "32", "33", "34", "35", "36", "37"),
}
ANTERIOR_REF = {"upper": ("13", "12", "11", "21", "22", "23"), "lower": ("43", "42", "41", "31", "32", "33")}
_QUAD = {"1": "upper-right", "2": "upper-left", "3": "lower-left", "4": "lower-right"}
_KIND = {"1": "central-incisor", "2": "lateral-incisor", "3": "canine", "4": "first-premolar",
         "5": "second-premolar", "6": "first-molar", "7": "second-molar"}
NODE = {f"{q}{d}": f"{_QUAD[q]}-{_KIND[d]}" for q in _QUAD for d in _KIND}


def family(fdi: str) -> str:
    d = fdi[1]
    return "incisor" if d in "12" else "canine" if d == "3" else "premolar" if d in "45" else "molar"


def arch_of(fdi: str) -> str:
    return "upper" if fdi[0] in "12" else "lower"


def pairs(arch: str):
    t = ARCH_TEETH[arch]
    return tuple(zip(t[:-1], t[1:]))


def case_paths(case: str, arch: str | None = None) -> dict:
    if case not in ("0", "1"):
        raise ValueError(f"unknown case {case!r}")
    out = OUT_ROOT / f"case{case}"
    p = {
        "case": case,
        "crown_glb": ROOT / f"public/appliance-preview/case{case}.glb",
        "frames": ROOT / f"public/appliance-preview/case{case}.appliance-frames.json",
        "out": out,
        "work": out / "_work",
    }
    if arch:
        p["work_arch"] = out / "_work" / arch
        p["gum_glb"] = out / f"case{case}.gingiva-{arch}.glb"
    return p


def sha256(path: Path) -> str:
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def load_frames(case: str) -> dict:
    data = json.loads(case_paths(case)["frames"].read_text())
    return {t["fdi"]: t["frame"] for t in data["teeth"]}


def load_crowns(case: str, fdis) -> dict:
    import trimesh
    path = case_paths(case)["crown_glb"]
    scene = trimesh.load(path, force="scene")
    meshes = {}
    for node in scene.graph.nodes_geometry:
        transform, name = scene.graph[node]
        fdi = next((f for f, n in NODE.items() if n == node), None)
        if fdi in fdis:
            mesh = scene.geometry[name].copy()
            mesh.apply_transform(transform)
            meshes[fdi] = mesh
    missing = set(fdis) - set(meshes)
    if missing:
        raise RuntimeError(f"Crowns missing from {path.name}: {sorted(missing)}")
    return meshes


def apply_pose(crowns: dict, frames: dict, pose: dict | None):
    """Rigidly move crowns and their frames in memory (never on disk). pose: fdi -> 4x4."""
    if not pose:
        return crowns, frames
    crowns = dict(crowns); frames = {k: dict(v) for k, v in frames.items()}
    for f, M in pose.items():
        M = np.asarray(M, float)
        R, t = M[:3, :3], M[:3, 3]
        if f in crowns:
            crowns[f] = crowns[f].copy().apply_transform(M)
        fr = frames[f]
        for k in ("O", "G", "M", "D", "facial_centre", "buccal_support"):
            if k in fr:
                fr[k] = (R @ np.asarray(fr[k], float) + t).tolist()
        for k in ("long_axis", "mesiodistal", "facial"):
            fr[k] = (R @ np.asarray(fr[k], float)).tolist()
    return crowns, frames
