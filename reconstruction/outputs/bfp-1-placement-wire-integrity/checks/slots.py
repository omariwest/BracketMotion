"""BFP-1 C: slot and lumen anatomy of the seven frozen GLBs, by ray casting in each GLB's own frame
(X along the slot, Y slot height, Z depth, -Z facial). Independent of the viewer source.
  python slots.py <repo>
"""
import sys
from pathlib import Path
import numpy as np, open3d as o3d, trimesh
D = Path(sys.argv[1]) / "public/appliances"
FILES = {"standard": "BracketMotion_Twin_Standard_D2R2.glb", "canineR": "Canine_Right.glb", "canineL": "Canine_Left.glb", "premolarR": "Premolar_Right.glb", "premolarL": "Premolar_Left.glb", "molarR": "BracketMotion_D4B_Molar_Tube_Right.glb", "molarL": "BracketMotion_D4B_Molar_Tube_Left.glb"}
def cast(s, o, d):
    o = np.atleast_2d(np.asarray(o, np.float32)); d = np.broadcast_to(np.asarray(d, np.float32), o.shape)
    return s.cast_rays(o3d.core.Tensor(np.hstack([o, d]).astype(np.float32)))["t_hit"].numpy()
f = lambda a: " ".join("  open" if not np.isfinite(v) else f"{v:6.2f}" for v in a)
for name, file in FILES.items():
    m = trimesh.load(D / file, force="scene", process=False).to_geometry() if hasattr(trimesh.Scene, "to_geometry") else trimesh.load(D / file, force="scene", process=False).dump(concatenate=True)
    s = o3d.t.geometry.RaycastingScene(); s.add_triangles(o3d.core.Tensor(m.vertices.astype(np.float32)), o3d.core.Tensor(m.faces.astype(np.uint32)))
    print(f"== {name}: bounds {np.round(m.bounds, 2).tolist()} watertight {m.is_watertight}")
    a = 6.8 if name.startswith("molar") else 4.8
    xs = np.array([-12, -11, -10, -8, -6, -4, -2, 0, 2, 4, 6, 8, 10, 11, 12], float)
    print("   x            ", f(xs))
    if a == 4.8:
        for y in (-2, 0, 2):  # floor: from in front of the bracket, straight in along the slot
            print(f"   floor z  y={y:+d}", f(-20 + cast(s, [[x, y, -20] for x in xs], [0, 0, 1])))
        for z in (-9, -7.5, -6, -5):
            print(f"   +wall y  z={z:5}", f(cast(s, [[x, 0, z] for x in xs], [0, 1, 0]))); print(f"   -wall y  z={z:5}", f(-cast(s, [[x, 0, z] for x in xs], [0, -1, 0])))
        print("   facial rim z  y=+4", f(-20 + cast(s, [[x, 4.0, -20] for x in xs], [0, 0, 1])))
    else:
        for lab, d in (("+y", [0, 1, 0]), ("-y", [0, -1, 0]), ("+z", [0, 0, 1]), ("-z", [0, 0, -1])): print(f"   lumen {lab}     ", f(cast(s, [[x, 0, -a] for x in xs], d)))
        t = cast(s, [[-40, 0, -a], [40, 0, -a]], [[1, 0, 0], [-1, 0, 0]]); print("   axis unobstructed end to end:", not np.isfinite(t).any(), t)
