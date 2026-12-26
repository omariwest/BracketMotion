"""D6D-3R2 diagnostic: where are the detached components that surface_from_volume drops?

    python locate_dropped.py --case 0 --arch lower [--top 3]

Re-runs marching cubes on the kept rest volume (--keep-volume) exactly as build_full_arch.surface_from_volume
and prints, for the largest dropped components, area, centroid, extent and the nearest crown with distance.
"""
import argparse

import numpy as np
import trimesh
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes

from arch_common import ARCH_TEETH, case_paths, load_crowns

ap = argparse.ArgumentParser()
ap.add_argument("--case", default="0"); ap.add_argument("--arch", default="lower"); ap.add_argument("--top", type=int, default=3)
a = ap.parse_args()
d = np.load(case_paths(a.case, a.arch)["work_arch"] / "rest" / "volume.npz")
v = d["vol"].copy(); vox = float(d["vox"])
v[0], v[-1], v[:, 0], v[:, -1], v[:, :, 0], v[:, :, -1] = 1, 1, 1, 1, 1, 1
verts, faces, _n, _v = marching_cubes(v, level=0.0, spacing=(vox, vox, vox))
mesh = trimesh.Trimesh(verts + d["lo"], faces[:, ::-1], process=True)
parts = sorted(mesh.split(only_watertight=False), key=lambda m: -m.area)
crowns = load_crowns(a.case, list(ARCH_TEETH[a.arch]))
trees = {f: cKDTree(np.asarray(m.vertices)) for f, m in crowns.items()}
print(f"main area {parts[0].area:.1f}")
for p in parts[1:1 + a.top]:
    c = p.vertices.mean(0)
    near = sorted((float(t.query(c)[0]), f) for f, t in trees.items())[:2]
    from gingiva_common import winding_inside
    enclosed = bool(winding_inside(parts[0].vertices, parts[0].faces, c[None])[0])
    print(f"area {p.area:.3f} centroid {np.round(c, 2).tolist()} extent {np.round(p.extents, 2).tolist()} nearest {near} "
          f"{'enclosed by the main surface (internal void)' if enclosed else 'outside the main surface (detached island)'}; "
          f"{'inside a crown' if any(winding_inside(m.vertices, m.faces, c[None])[0] for m in crowns.values()) else 'not inside a crown'}")
