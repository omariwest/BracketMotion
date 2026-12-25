"""Shared inputs for the gingiva generator, rig and validators (D6D-2).

The same code path serves every case: only the protected crown GLB and frame
manifest differ. Nothing here is case-specific beyond those two file paths.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT_ROOT = ROOT / "reconstruction/outputs/d6d-2-adaptive-gingiva"

SEGMENT = ("13", "12", "11", "21", "22", "23")
NEIGHBOURS = ("14", "24")
NODE = {
    "11": "upper-right-central-incisor", "12": "upper-right-lateral-incisor", "13": "upper-right-canine",
    "14": "upper-right-first-premolar", "21": "upper-left-central-incisor", "22": "upper-left-lateral-incisor",
    "23": "upper-left-canine", "24": "upper-left-first-premolar",
}
PAIRS_IN_SEGMENT = (("13", "12"), ("12", "11"), ("11", "21"), ("21", "22"), ("22", "23"))


def case_paths(case: str) -> dict:
    if case not in ("0", "1"):
        raise ValueError(f"unknown case {case!r}")
    out = OUT_ROOT / f"case{case}"
    return {
        "case": case,
        "crown_glb": ROOT / f"public/appliance-preview/case{case}.glb",
        "frames": ROOT / f"public/appliance-preview/case{case}.appliance-frames.json",
        "out": out,
        "work": out / "_work",
        "gum_glb": out / f"case{case}.gingiva-13-23.glb",
        "rigged_glb": out / f"case{case}.gingiva-13-23.rigged.glb",
    }


def sha256(path: Path) -> str:
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def load_frames(case: str) -> dict:
    data = json.loads(case_paths(case)["frames"].read_text())
    return {t["fdi"]: t["frame"] for t in data["teeth"]}


def load_crowns(case: str, fdis=SEGMENT + NEIGHBOURS) -> dict:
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


def winding_inside(V, F, Q) -> np.ndarray:
    """Generalised winding number inside test (libigl).

    The hierarchical fast winding number decides clear cases; every query whose
    value is within 0.35 of the 0.5 threshold is recomputed with the exact
    solid-angle sum, so the result equals the exact winding-number test.
    """
    import igl
    V = np.ascontiguousarray(V, np.float64)
    F = np.ascontiguousarray(F, np.int64)
    Q = np.ascontiguousarray(Q, np.float64)
    if len(Q) == 0:
        return np.zeros(0, bool)
    w = igl.fast_winding_number(V, F, Q)
    amb = np.abs(w - 0.5) < 0.35
    if amb.any():
        w[amb] = igl.winding_number(V, F, Q[amb])
    return w > 0.5


def tooth_axes(frame: dict, crown_vertices: np.ndarray) -> dict:
    """Tooth frame from the manifest plus the cervical centroid of the crown.

    The pivot for movement is the cervical centroid: the centre of the crown
    cross-section between 0.78 and 0.95 of O->G, on the anatomical long axis.
    """
    O, G = np.array(frame["O"], float), np.array(frame["G"], float)
    u = np.array(frame["long_axis"], float); u /= np.linalg.norm(u)
    f = np.array(frame["facial"], float); f -= f.dot(u) * u; f /= np.linalg.norm(f)
    m = np.cross(u, f)
    h = float(np.linalg.norm(G - O))
    t = (crown_vertices - O) @ u
    band = crown_vertices[(t > 0.78 * h) & (t < 0.95 * h)]
    c = band.mean(axis=0)
    md = np.array(frame["mesiodistal"], float); md -= md.dot(u) * u; md /= np.linalg.norm(md)
    return dict(O=O, G=G, u=u, f=f, m=m, h=h, c=c, distal=md)
