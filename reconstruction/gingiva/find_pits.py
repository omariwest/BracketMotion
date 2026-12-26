"""D6D-3R1 diagnostic: small concave pits ("dark nicks") on a gingiva mesh.

A vertex is a pit when it lies deeper than --depth (fraction of the anterior O->G mean H) below the
mean of its 2-ring neighbourhood, measured along its normal, and the pit is narrow (the 4-ring mean
is not as deep: broad valleys such as embrasures and the vestibule are not pits). Prints clusters
with their position, depth and the nearest tooth.

    python find_pits.py --case 1 --arch upper [--mesh path.glb] [--depth 0.012]
"""
import argparse
import json
from pathlib import Path

import numpy as np
import trimesh
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components

from arch_common import ARCH_TEETH, ANTERIOR_REF, case_paths, load_frames
from validate_static_gingiva import load_gum


def ring_mean(A, V, k):
    M = A.copy()
    for _ in range(k - 1):
        M = M + M @ A
    M.data[:] = 1.0
    deg = np.asarray(M.sum(1)).ravel()
    return (M @ V) / deg[:, None]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--case", default="1")
    ap.add_argument("--arch", default="upper")
    ap.add_argument("--mesh", default=None)
    ap.add_argument("--depth", type=float, default=0.012)
    ap.add_argument("--json", default=None)
    a = ap.parse_args()
    paths = case_paths(a.case, a.arch)
    gum = load_gum(Path(a.mesh) if a.mesh else paths["gum_glb"])
    fr = load_frames(a.case)
    H = float(np.mean([np.linalg.norm(np.array(fr[f]["G"]) - np.array(fr[f]["O"])) for f in ANTERIOR_REF[a.arch]]))
    V = np.asarray(gum.vertices); N = np.asarray(gum.vertex_normals)
    e = gum.edges_unique
    A = csr_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(V), len(V)))
    d2 = np.einsum("ij,ij->i", ring_mean(A, V, 2) - V, N)       # >0: vertex below its neighbourhood (concave)
    d4 = np.einsum("ij,ij->i", ring_mean(A, V, 4) - V, N)
    pit = (d2 > a.depth * H) & (d4 < 2.5 * d2)
    idx = np.nonzero(pit)[0]
    sub = A[idx][:, idx]
    n, lab = connected_components(sub, directed=False)
    G = {f: np.array(fr[f]["G"]) for f in ARCH_TEETH[a.arch]}
    out = []
    for k in range(n):
        m = idx[lab == k]
        c = V[m].mean(0)
        near = min(G, key=lambda f: np.linalg.norm(G[f] - c))
        out.append({"vertices": int(len(m)), "centre": [round(float(x), 3) for x in c],
                    "depth_H": round(float(d2[m].max() / H), 4), "nearest_G": near,
                    "dist_to_G_H": round(float(np.linalg.norm(G[near] - c) / H), 2),
                    "above_G_along_arch_H": round(float((c[1] - G[near][1]) * (1 if a.arch == "upper" else -1) / H), 2)})
    out.sort(key=lambda r: -r["depth_H"])
    for r in out[:30]:
        print(r)
    print(f"{len(out)} pit clusters (depth > {a.depth} H)")
    if a.json:
        Path(a.json).write_text(json.dumps(out, indent=1))


if __name__ == "__main__":
    main()
