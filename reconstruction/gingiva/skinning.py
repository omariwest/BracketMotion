"""Per-tooth linear blend skinning for the gingiva segment (D6D-2, Part C).

Mechanism: one joint per segment tooth (pivot at the cervical centroid, axis
along the anatomical long axis) plus a static base joint. Every gingiva vertex
carries at most four joint weights. This is exactly glTF 2.0 skinning
(JOINTS_0 / WEIGHTS_0 / inverseBindMatrices), which three.js evaluates on the
GPU with SkinnedMesh, so no custom runtime code is needed in the browser.

Weights (fractions of mean O->G, all measured from the actual crowns):
* tooth share: inverse-square distance partition over the six segment crowns
  and the static neighbours 14/24 (distance 0 inside a crown, so tissue inside
  and immediately around a crown follows it rigidly);
* mobility: 1 within the attached gingiva, easing to 0 by the alveolar base,
  so the base, palate and trims stay put and stretch is spread smoothly.

Also: an independent glTF reader for skins/animations and a numpy evaluator
that follows the glTF specification (and three.js) exactly.
"""
from __future__ import annotations

import json
import struct
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from gingiva_common import NEIGHBOURS, SEGMENT, winding_inside

JOINTS = ("base",) + SEGMENT
W = {
    "share_epsilon": 0.012,     # fraction of mean O->G
    "share_power": 2.0,
    "mobility_full_within": 0.14,
    "mobility_zero_beyond": 0.85,
    "max_influences": 4,
}


def crown_distance(mesh, pts, n_samples=80000, seed=5):
    """Unsigned distance to the crown surface, 0 inside (exact winding-number inside test)."""
    import trimesh
    S, _ = trimesh.sample.sample_surface_even(mesh, n_samples, seed=seed)
    d, _ = cKDTree(np.asarray(S)).query(pts, workers=-1)
    inside = winding_inside(mesh.vertices, mesh.faces, pts)
    d[inside] = 0.0
    return d


def prune(Wd, k):
    order = np.argsort(-Wd, axis=1)
    keep = np.zeros_like(Wd, bool)
    np.put_along_axis(keep, order[:, :k], True, axis=1)
    Wd = np.where(keep, Wd, 0.0)
    return Wd / Wd.sum(axis=1, keepdims=True)


def harmonic_weights(verts, faces, crowns, h_mean, params=None):
    """Harmonic (Laplace) weights on the tissue surface.

    Constraints: tissue inside a crown or within `attach` of its surface follows that
    tooth (rigid seal and concealed sockets); tissue inside/near the static neighbours
    14/24, or farther than `base_beyond` from every segment crown, stays with the base.
    Every other vertex takes the harmonic interpolation (cotangent Laplacian), which
    minimises the squared weight gradient and therefore spreads stretch as evenly as
    the attachments allow. A partition of unity by construction.
    """
    import igl
    from scipy.sparse.linalg import splu
    p = dict(H, **(params or {}))
    dist = {f: crown_distance(crowns[f], verts) for f in SEGMENT + NEIGHBOURS}
    attach, base_beyond = p["attach"] * h_mean, p["base_beyond"] * h_mean
    near = np.stack([dist[f] for f in SEGMENT + NEIGHBOURS], axis=1)
    owner = np.argmin(near, axis=1)
    srt = np.sort(near, axis=1)
    d_own, d_second = srt[:, 0], srt[:, 1]
    dmin_seg = np.min(np.stack([dist[f] for f in SEGMENT]), axis=0)
    fixed = np.full(len(verts), -1)  # joint index or -1 (free)
    # tied to a crown: touching it, or within the collar and clearly nearer to it than to
    # any other crown (shared embrasure tissue stays free for the harmonic solve)
    tied = (d_own <= attach) | ((d_own <= p["attach_collar"] * h_mean)
                                & (d_second - d_own >= p["collar_separation"] * h_mean))
    for k, f in enumerate(SEGMENT + NEIGHBOURS):
        sel = tied & (owner == k)
        fixed[sel] = JOINTS.index(f) if f in SEGMENT else 0
    fixed[(fixed < 0) & (dmin_seg > base_beyond)] = 0
    L = -igl.cotmatrix(np.asarray(verts, np.float64), np.asarray(faces, np.int64)).tocsc()  # positive semi-definite
    free = np.nonzero(fixed < 0)[0]; con = np.nonzero(fixed >= 0)[0]
    Wd = np.zeros((len(verts), len(JOINTS)))
    Wd[con, fixed[con]] = 1.0
    Lff = L[free][:, free].tocsc()
    Lfc = L[free][:, con]
    lu = splu(Lff)
    for j in range(len(JOINTS)):
        Wd[free, j] = lu.solve(-(Lfc @ Wd[con, j]))
    Wd = np.clip(Wd, 0, None)
    Wd /= Wd.sum(axis=1, keepdims=True)
    return prune(Wd, p["max_influences"]), {"fixed_fraction": float((fixed >= 0).mean()),
                                            "fixed_to_base_fraction": float((fixed == 0).mean())}


H = {"attach": 0.02, "attach_collar": 0.08, "collar_separation": 0.05, "base_beyond": 0.85, "max_influences": 4}


def compute_weights(verts, crowns, h_mean, params=W):
    """Dense (V x len(JOINTS)) weights, pruned to max_influences and renormalised."""
    eps = params["share_epsilon"] * h_mean
    dist = {f: crown_distance(crowns[f], verts) for f in SEGMENT + NEIGHBOURS}
    aff = {f: 1.0 / (dist[f] + eps) ** params["share_power"] for f in dist}
    total = sum(aff.values())
    share = {f: aff[f] / total for f in SEGMENT}
    dmin = np.min(np.stack([dist[f] for f in SEGMENT]), axis=0)
    r0, r1 = params["mobility_full_within"] * h_mean, params["mobility_zero_beyond"] * h_mean
    x = np.clip((dmin - r0) / (r1 - r0), 0, 1)
    mobility = 1 - x * x * (3 - 2 * x)
    Wd = np.zeros((len(verts), len(JOINTS)))
    for j, f in enumerate(SEGMENT, start=1):
        Wd[:, j] = mobility * share[f]
    Wd[:, 0] = 1.0 - Wd[:, 1:].sum(axis=1)
    # keep the strongest influences (glTF/three.js evaluate four per vertex)
    return prune(Wd, params["max_influences"]), {"dist_min": dmin, "mobility": mobility}


# ---------------------------------------------------------------- glTF reading
COMP = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NCOMP = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


class GLB:
    """Minimal independent glTF 2.0 binary reader (no third-party glTF code)."""

    def __init__(self, path):
        raw = Path(path).read_bytes()
        magic, _ver, _len = struct.unpack_from("<III", raw, 0)
        if magic != 0x46546C67:
            raise ValueError("not a GLB")
        off, self.json, self.bin = 12, None, b""
        while off < len(raw):
            n, kind = struct.unpack_from("<II", raw, off)
            chunk = raw[off + 8: off + 8 + n]
            if kind == 0x4E4F534A:
                self.json = json.loads(chunk)
            elif kind == 0x004E4942:
                self.bin = chunk
            off += 8 + n
        self.g = self.json

    def accessor(self, i):
        a = self.g["accessors"][i]
        bv = self.g["bufferViews"][a["bufferView"]]
        dt = np.dtype(COMP[a["componentType"]])
        nc = NCOMP[a["type"]]
        start = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
        stride = bv.get("byteStride", 0) or dt.itemsize * nc
        count = a["count"]
        buf = np.frombuffer(self.bin, dtype=np.uint8, count=stride * (count - 1) + dt.itemsize * nc, offset=start)
        rows = np.lib.stride_tricks.as_strided(buf, shape=(count, dt.itemsize * nc), strides=(stride, 1))
        out = np.ascontiguousarray(rows).view(dt).reshape(count, nc)
        if a.get("normalized"):
            out = out.astype(np.float64) / np.iinfo(dt).max
        return out.astype(np.float64) if dt == np.float32 else out

    def node_local(self, i, overrides=None):
        n = self.g["nodes"][i]
        if "matrix" in n:
            return np.array(n["matrix"], float).reshape(4, 4).T
        t = np.array(n.get("translation", [0, 0, 0]), float)
        r = np.array(n.get("rotation", [0, 0, 0, 1]), float)
        s = np.array(n.get("scale", [1, 1, 1]), float)
        if overrides and i in overrides:
            t = overrides[i].get("translation", t); r = overrides[i].get("rotation", r); s = overrides[i].get("scale", s)
        return trs(t, r, s)

    def parents(self):
        p = {}
        for i, n in enumerate(self.g["nodes"]):
            for c in n.get("children", []):
                p[c] = i
        return p

    def world(self, overrides=None):
        par = self.parents()
        cache = {}
        def w(i):
            if i not in cache:
                L = self.node_local(i, overrides)
                cache[i] = (w(par[i]) @ L) if i in par else L
            return cache[i]
        return [w(i) for i in range(len(self.g["nodes"]))]

    def animation_pose(self, anim_index, time):
        """Node TRS overrides at `time`, interpolated as glTF LINEAR (lerp / quaternion slerp)."""
        anim = self.g["animations"][anim_index]
        ov = {}
        for ch in anim["channels"]:
            smp = anim["samplers"][ch["sampler"]]
            if smp.get("interpolation", "LINEAR") not in ("LINEAR", "STEP"):
                raise ValueError("only LINEAR/STEP samplers are evaluated")
            tin = self.accessor(smp["input"])[:, 0]
            val = self.accessor(smp["output"])
            path = ch["target"]["path"]
            if path == "weights":
                continue
            k = int(np.clip(np.searchsorted(tin, time, side="right") - 1, 0, len(tin) - 1))
            k1 = min(k + 1, len(tin) - 1)
            a = 0.0 if k1 == k else float(np.clip((time - tin[k]) / (tin[k1] - tin[k]), 0, 1))
            if smp.get("interpolation") == "STEP":
                a = 0.0
            if path == "rotation":
                v = slerp(val[k], val[k1], a)
            else:
                v = (1 - a) * val[k] + a * val[k1]
            ov.setdefault(ch["target"]["node"], {})[path] = v
        return ov

    def animation_range(self, anim_index):
        anim = self.g["animations"][anim_index]
        ts = [self.accessor(s["input"])[:, 0] for s in anim["samplers"]]
        return float(min(t.min() for t in ts)), float(max(t.max() for t in ts))


def quat_to_mat(q):
    x, y, z, w = q / np.linalg.norm(q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def trs(t, r, s):
    M = np.eye(4)
    M[:3, :3] = quat_to_mat(np.asarray(r, float)) * np.asarray(s, float)
    M[:3, 3] = t
    return M


def slerp(q0, q1, a):
    q0 = np.asarray(q0, float); q1 = np.asarray(q1, float)
    d = float(q0 @ q1)
    if d < 0:
        q1, d = -q1, -d
    if d > 0.9995:
        q = q0 + a * (q1 - q0)
        return q / np.linalg.norm(q)
    th = np.arccos(d)
    return (np.sin((1 - a) * th) * q0 + np.sin(a * th) * q1) / np.sin(th)


def skinned_mesh(glb: GLB, node_index, overrides=None):
    """Positions of a skinned mesh node evaluated per the glTF spec (as three.js does)."""
    node = glb.g["nodes"][node_index]
    prim = glb.g["meshes"][node["mesh"]]["primitives"][0]
    P = glb.accessor(prim["attributes"]["POSITION"])
    F = glb.accessor(prim["indices"]).reshape(-1, 3).astype(np.int64)
    skin = glb.g["skins"][node["skin"]]
    J = glb.accessor(prim["attributes"]["JOINTS_0"]).astype(np.int64)
    Wt = glb.accessor(prim["attributes"]["WEIGHTS_0"]).astype(np.float64)
    ibm = glb.accessor(skin["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)
    world = glb.world(overrides)
    jm = np.stack([world[j] @ ibm[k] for k, j in enumerate(skin["joints"])])
    Ph = np.c_[P, np.ones(len(P))]
    out = np.zeros((len(P), 3))
    wsum = Wt.sum(axis=1, keepdims=True)
    Wt = Wt / wsum  # three.js normalises skin weights on load as well
    for k in range(4):
        M = jm[J[:, k]]
        out += Wt[:, k:k + 1] * np.einsum("nij,nj->ni", M, Ph)[:, :3]
    return out, F, dict(joints=[glb.g["nodes"][j].get("name") for j in skin["joints"]], weights=Wt, joint_idx=J, rest=P)


def static_mesh_world(glb: GLB, node_index, overrides=None):
    node = glb.g["nodes"][node_index]
    prim = glb.g["meshes"][node["mesh"]]["primitives"][0]
    P = glb.accessor(prim["attributes"]["POSITION"])
    F = glb.accessor(prim["indices"]).reshape(-1, 3).astype(np.int64)
    M = glb.world(overrides)[node_index]
    return (np.c_[P, np.ones(len(P))] @ M.T)[:, :3], F
