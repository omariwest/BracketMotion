"""BFP-1 A: reconstruction and bite, from the committed inputs only (no viewer).

Reads the two upstream fits, applies the lower-jaw pose zero, one and two times, compares each
with the served GLB and frame manifest, and measures crown/crown interference before any appliance.
  python bite.py <repo>
"""
import hashlib, json, sys
from pathlib import Path
import h5py, numpy as np, open3d as o3d, trimesh
from scipy.spatial import cKDTree
repo = Path(sys.argv[1]); sys.path.insert(0, str(repo / "reconstruction"))
from source_contract import FDI_ORDER, tooth_structure_id
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()

def scene_of(mesh):
    s = o3d.t.geometry.RaycastingScene(); s.add_triangles(o3d.core.Tensor(mesh.vertices.astype(np.float32)), o3d.core.Tensor(mesh.faces.astype(np.uint32))); return s
def sd(scene, pts):
    return scene.compute_signed_distance(o3d.core.Tensor(np.asarray(pts, np.float32)), nsamples=5).numpy()

for case in (0, 1):
    glb = repo / f"public/appliance-preview/case{case}.glb"; man = json.loads((repo / f"public/appliance-preview/case{case}.appliance-frames.json").read_text())
    h5 = repo / f"reconstruction/upstream/demo-tag={case}.h5"
    print(f"== case {case}: GLB hash bound {sha(glb) == man['glb_sha256']}, H5 hash bound {sha(h5) == man['h5_sha256']}")
    with h5py.File(h5) as f:
        g = f["EMOPT"]; up, lo, R, T = (np.asarray(g[k][:], float) for k in ("UPPER_PRED", "LOWER_PRED", "RELA_R", "RELA_T"))
    print(f"   RELA matches manifest {np.allclose(R, man['lower_relative_rotation']) and np.allclose(T, man['lower_relative_translation'])}; det {np.linalg.det(R):.6f}; rotation {np.degrees(np.arccos((np.trace(R)-1)/2)):.2f} deg; T {np.round(T, 3)}")
    sc = trimesh.load(glb, force="scene", process=False); M = {}
    for fdi in FDI_ORDER:
        n = tooth_structure_id(fdi); m = sc.geometry[n].copy(); X = sc.graph.get(n)[0]; m.apply_transform(X); M[str(fdi)] = m
        if fdi in (11, 41): print(f"   node {fdi}: identity transform {np.allclose(X, np.eye(4))}, scale {np.round(np.linalg.norm(X[:3,:3], axis=0), 6)}")
    lowers = [str(f) for f in FDI_ORDER[14:]]
    for times in (0, 1, 2):
        c = lo.copy()
        for _ in range(times): c = c @ R + T
        med = [np.median(cKDTree(c[i]).query(M[f].vertices)[0]) for i, f in enumerate(lowers)]
        print(f"   lower pose applied x{times}: median GLB-to-fit distance {np.min(med):.3f}..{np.max(med):.3f}")
    med = [np.median(cKDTree(up[i]).query(M[str(f)].vertices)[0]) for i, f in enumerate(FDI_ORDER[:14])]
    print(f"   upper: median GLB-to-fit distance {np.min(med):.3f}..{np.max(med):.3f}")
    F = {t["fdi"]: t["frame"] for t in man["teeth"]}
    off = [abs(sd(scene_of(M[f]), [fr[k] for k in ("O", "G", "M", "D")])).max() for f, fr in F.items()]
    print(f"   landmarks to their own crown surface: max {max(off):.3f}")
    S = {f: scene_of(m) for f, m in M.items()}; ids = list(M)
    def pair(a, b):
        d = sd(S[a], M[b].vertices).min(); e = sd(S[b], M[a].vertices).min(); return min(d, e)
    box = {f: (m.bounds[0] - .5, m.bounds[1] + .5) for f, m in M.items()}
    opp, adj = [], []
    for i, a in enumerate(ids):
        for b in ids[i+1:]:
            if (box[a][0] > box[b][1]).any() or (box[b][0] > box[a][1]).any(): continue
            d = pair(a, b); (opp if (a[0] in "12") != (b[0] in "12") else adj).append((round(float(d), 3), a, b))
    print("   opposing crowns overlapping:", ", ".join(f"{a}/{b} {-d:.2f}" for d, a, b in sorted(opp) if d < 0) or "none")
    print("   adjacent crowns overlapping:", ", ".join(f"{a}/{b} {-d:.2f}" for d, a, b in sorted(adj) if d < 0) or "none")
    # overbite / overjet at the incisors, and how much lower facial surface the uppers cover
    for l, u in (("41", "11"), ("31", "21"), ("42", "12"), ("32", "22"), ("43", "13"), ("33", "23"), ("44", "14"), ("34", "24"), ("45", "15"), ("35", "25")):
        lm, um = M[l], M[u]; top, height = lm.vertices[:, 1].max(), np.ptp(lm.vertices[:, 1]); over = top - um.vertices[:, 1].min()
        fr = F[l]; n = np.array(fr["facial"]); s = np.array(fr["facial_centre"]); t0 = s + n * 8
        # facial clearance: from the lower facial centre outwards to the first opposing crown
        best = np.inf
        for f in ids:
            if f[0] in "12":
                r = S[f].cast_rays(o3d.core.Tensor(np.array([np.r_[s + n * 0.05, n]], np.float32)))["t_hit"].numpy()[0]; best = min(best, r)
        print(f"   {l} vs {u}: vertical overlap {over:.2f} of {height:.2f} crown height ({100*over/height:.0f}%); facial room at bracket centre {'open' if not np.isfinite(best) else f'{best:.2f}'}")
