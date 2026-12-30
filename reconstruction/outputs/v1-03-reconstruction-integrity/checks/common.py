"""V1-03 shared helpers. Read-only: nothing here writes to the repository.

Everything is in uncalibrated model units unless a name says px (pixels of the 800 x 600 photo grid
the published fit was made on). "Inside" depths are signed distances: the deepest vertex of one
closed crown below the surface of the other.
"""
import hashlib, json, sys
from pathlib import Path

import h5py
import numpy as np
import open3d as o3d
import trimesh
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation

REPO = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(REPO / "reconstruction"))
from source_contract import FDI_ORDER, tooth_structure_id  # noqa: E402

UPPER, LOWER = FDI_ORDER[:14], FDI_ORDER[14:]
VIEWS = ("upper occlusal", "lower occlusal", "left buccal", "right buccal", "frontal")
# Teeth the published fit compares with each photograph (upstream const.py, VISIBLE_MASKS).
SEEN = (UPPER, LOWER,
        (11, 21, 22, 23, 24, 25, 26, 31, 32, 33, 34, 35, 36, 41),
        (11, 12, 13, 14, 15, 16, 21, 31, 41, 42, 43, 44, 45, 46),
        tuple(f for f in FDI_ORDER if f % 10 != 7))
upper = lambda fdi: fdi // 10 <= 2
sha = lambda path: hashlib.sha256(Path(path).read_bytes()).hexdigest()


def fit(case):
    """The saved demonstration fit: raw arrays as stored, lower arch still in its own frame."""
    with h5py.File(REPO / f"reconstruction/upstream/demo-tag={case}.h5") as h:
        return {k: np.asarray(v[:], float) for k, v in h["EMOPT"].items()}


def pose_lower(points, F, times=1):
    for _ in range(times):
        points = points @ F["RELA_R"] + F["RELA_T"]
    return points


def fit_clouds(F, posed=True):
    out = {f: F["UPPER_PRED"][i] for i, f in enumerate(UPPER)}
    out.update({f: pose_lower(F["LOWER_PRED"][i], F) if posed else F["LOWER_PRED"][i] for i, f in enumerate(LOWER)})
    return out


def manifest(case):
    return json.loads((REPO / f"public/appliance-preview/case{case}.appliance-frames.json").read_text("utf-8"))


def viewer_crowns(case):
    """The published GLB crowns in the viewer's own world space."""
    s = trimesh.load(REPO / f"public/appliance-preview/case{case}.glb", force="scene", process=False)
    out = {}
    for f in FDI_ORDER:
        m = s.geometry[tooth_structure_id(f)].copy()
        m.apply_transform(s.graph.get(tooth_structure_id(f))[0])
        out[f] = m
    return out


def author_crowns(records, case, F):
    """The authors' own exported meshes for the same fit, lower arch posed once. Independent of our exporter."""
    clouds, out = fit_clouds(F, posed=False), {}
    for arch, teeth in (("Upper", UPPER), ("Lower", LOWER)):
        m = trimesh.load(Path(records) / f"demo/mesh/{case}/Pred_{arch}_Mesh_Tag={case}.obj", process=False)
        parts = [p for p in m.split(only_watertight=False) if len(p.faces) > 500]
        for f in teeth:
            best = min(parts, key=lambda p: np.linalg.norm(p.vertices.mean(0) - clouds[f].mean(0)))
            best = best.copy()
            if not upper(f): best.vertices = pose_lower(best.vertices, F)
            out[f] = best
    return out


def reference_crowns(records, case):
    """The authors' published per-tooth reference meshes. Each arch is centred on its own origin: no bite."""
    return {f: trimesh.load(Path(records) / f"demo/ref_mesh/{case}/byFDI/Ref_Mesh_Tag={case}_FDI={f}.obj", process=False) for f in FDI_ORDER}


def similarity(src, dst, scale=True):
    """Least-squares s, R (row convention), t with s * src @ R + t ~ dst."""
    a, b = src.mean(0), dst.mean(0)
    U, S, Vt = np.linalg.svd((src - a).T @ (dst - b))
    D = np.diag([1, 1, np.sign(np.linalg.det(U @ Vt))])
    R = U @ D @ Vt
    s = float(np.trace(D @ np.diag(S)) / ((src - a) ** 2).sum()) if scale else 1.0
    return s, R, b - s * a @ R


def register(src, dst, scale=True, rounds=60):
    """Tooth-wise ICP: src and dst are {fdi: points}. Matches never cross between teeth. Both directions count."""
    s, R, t = 1.0, np.eye(3), np.zeros(3)
    tree = {f: cKDTree(dst[f]) for f in src}
    for _ in range(rounds):
        A, B = [], []
        for f in src:
            p = s * src[f] @ R + t
            A += [src[f], src[f][cKDTree(p).query(dst[f])[1]]]
            B += [dst[f][tree[f].query(p)[1]], dst[f]]
        new = similarity(np.vstack(A), np.vstack(B), scale)
        done = abs(new[0] - s) < 1e-7 and np.abs(new[2] - t).max() < 1e-6
        s, R, t = new
        if done: break
    return s, R, t


def scene(mesh):
    s = o3d.t.geometry.RaycastingScene()
    s.add_triangles(o3d.core.Tensor(np.asarray(mesh.vertices, np.float32)), o3d.core.Tensor(np.asarray(mesh.faces, np.uint32)))
    return s


def signed(s, points):
    return s.compute_signed_distance(o3d.core.Tensor(np.ascontiguousarray(points, np.float32)), nsamples=5).numpy()


def depth(a, b):
    """Deepest penetration of two closed meshes; negative is the clearance between them."""
    return -float(min(signed(scene(a), b.vertices).min(), signed(scene(b), a.vertices).min()))


def overlaps(M, reach=1.0):
    """{(a, b): depth} for every pair within reach, split into opposing and same-arch pairs."""
    S, opp, adj, ids = {f: scene(m) for f, m in M.items()}, {}, {}, list(M)
    for i, a in enumerate(ids):
        for b in ids[i + 1:]:
            if (M[a].bounds[0] - reach > M[b].bounds[1]).any() or (M[b].bounds[0] - reach > M[a].bounds[1]).any(): continue
            d = -float(min(signed(S[a], M[b].vertices).min(), signed(S[b], M[a].vertices).min()))
            if d > -reach: (adj if upper(a) == upper(b) else opp)[a, b] = d
    return opp, adj


def project(points, F, view):
    """Published pinhole camera, exactly as the fit used it. The lower occlusal camera sees the unposed lower arch."""
    c = points @ Rotation.from_rotvec(F["EX_RXYZ"][view]).as_matrix().T + F["EX_TXYZ"][view]
    return c[:, :2] / c[:, 2:] * F["FOCLTH"][view] / F["DPIX"][view] + [F["U0"][view], F["V0"][view]], c[:, 2]


def listing(pairs, least=0.0):
    rows = sorted(((d, p) for p, d in pairs.items() if d > least), reverse=True)
    return ", ".join(f"{a}/{b} {d:.2f}" for d, (a, b) in rows) or "none"
