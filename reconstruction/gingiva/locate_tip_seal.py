"""D6D-3R2 diagnostic: where do the papilla-tip and margin-seal failures sit? (read-only, informative)

Same rules as validate_static_gingiva.measure (crown samples, bins, ring, embrasure set), evaluated on a
final GLB, with each failing point described in the frame-independent terms of the crown's own cap frame
and the arch vertical:

* papilla tip (pair a-b): the validator's tip = the gum vertex of the embrasure set (outside both crowns,
  nearly equidistant, within 0.35 h of both) with the smallest height s along the pair's mean frame axis u.
  Reported: that vertex's facio-lingual offset from the contact, its height along u and along the arch
  vertical g (both relative to the contact, + = gingival), and the same minimum restricted to the column
  within 0.15 h facio-lingually of the contact (the papilla tip itself).
* seal (tooth f): ring points (lowest covered crown sample per 5-degree bin) farther than 0.02 h from the
  gum surface (exact distance): angle from facial, whether the ring point lies on the crown's synthetic
  cervical cap (normal . n_cap > 0.8), and its height above the apical-most crown point along n_cap.

    python locate_tip_seal.py --case 1 --arch lower --pairs 45-44 --teeth 47,35 [--mesh glb] [--json out]
"""
import argparse
import json
from pathlib import Path

import igl
import numpy as np
import trimesh
from scipy.spatial import cKDTree

from arch_common import OUT_ROOT, load_crowns, load_frames
from build_full_arch import cap_normal
from gingiva_common import tooth_axes, winding_inside
from validate_static_gingiva import BINS, load_gum


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--case", default="1"); ap.add_argument("--arch", default="lower")
    ap.add_argument("--pairs", default=""); ap.add_argument("--teeth", default="")
    ap.add_argument("--mesh", default=""); ap.add_argument("--json", default="")
    a = ap.parse_args()
    mesh = Path(a.mesh) if a.mesh else OUT_ROOT / f"case{a.case}" / f"case{a.case}.gingiva-{a.arch}.glb"
    gum = load_gum(mesh); GV, GF = np.asarray(gum.vertices), np.asarray(gum.faces)
    pairs = [p.split("-") for p in a.pairs.split(",") if p]
    teeth_ids = sorted({t for p in pairs for t in p} | {t for t in a.teeth.split(",") if t})
    frames = load_frames(a.case); crowns = load_crowns(a.case, teeth_ids)
    g = np.array([0, 1.0 if a.arch == "upper" else -1.0, 0])
    T = {}
    for f in teeth_ids:
        A = tooth_axes(frames[f], np.asarray(crowns[f].vertices))
        S, fi = trimesh.sample.sample_surface_even(crowns[f], 15000, seed=11)
        S = np.asarray(S)
        T[f] = dict(A, S=S, N=crowns[f].face_normals[fi], tree=cKDTree(S))
    out = {"mesh": str(mesh), "pairs": {}, "seal": {}}
    outside = np.ones(len(GV), bool)
    for f in teeth_ids:
        lo, hi = crowns[f].bounds
        cand = np.nonzero(np.all((GV > lo - 1e-6) & (GV < hi + 1e-6), axis=1))[0]
        if len(cand):
            outside[cand] &= ~winding_inside(crowns[f].vertices, crowns[f].faces, GV[cand])
    for x, y in pairs:
        A, B = T[x], T[y]
        h = 0.5 * (A["h"] + B["h"])
        d, j = B["tree"].query(A["S"])
        zone = d <= d.min() + 0.02 * h
        contact = 0.5 * (A["S"][zone].mean(0) + B["S"][j[zone]].mean(0))
        u = A["u"] + B["u"]; u /= np.linalg.norm(u)
        fa = A["f"] + B["f"]; fa -= (fa @ g) * g; fa /= np.linalg.norm(fa)
        da, _ = A["tree"].query(GV); db, _ = B["tree"].query(GV)
        emb = outside & (np.abs(da - db) < 0.12 * h) & (da < 0.35 * h) & (db < 0.35 * h)
        rel = GV - contact
        s, sg, q = rel @ u, rel @ g, rel @ fa
        i = np.nonzero(emb)[0][np.argmin(s[emb])]
        col = emb & (np.abs(q) < 0.15 * h)
        k = np.nonzero(col)[0][np.argmin(s[col])] if col.any() else None
        out["pairs"][f"{x}-{y}"] = {
            "validator_tip": {"s_along_u_OG": round(float(s[i] / h), 4), "s_along_g_OG": round(float(sg[i] / h), 4),
                              "facial_offset_OG": round(float(q[i] / h), 4)},
            "tip_column_0.15h": None if k is None else {"s_along_u_OG": round(float(s[k] / h), 4),
                                                         "s_along_g_OG": round(float(sg[k] / h), 4),
                                                         "facial_offset_OG": round(float(q[k] / h), 4)},
            "note": "+ = gingival of the contact; facial_offset + = facial, - = lingual"}
    for f in [t for t in a.teeth.split(",") if t]:
        A = T[f]; S, N, h = A["S"], A["N"], A["h"]
        ts = (S - A["O"]) @ A["u"]
        phi = np.arctan2((S - A["c"]) @ A["m"], (S - A["c"]) @ A["f"])
        bins = ((phi + np.pi) / (2 * np.pi) * BINS).astype(int) % BINS
        cov = winding_inside(GV, GF, S)
        t_m = np.full(BINS, np.inf); np.minimum.at(t_m, bins[cov], ts[cov])
        n_cap = cap_normal(S, N, g, h)
        tc = S @ n_cap if n_cap is not None else None
        rows = []
        for b in range(BINS):
            sel = np.nonzero(bins == b)[0]
            if not np.isfinite(t_m[b]):
                continue
            r = sel[np.argmin(np.abs(ts[sel] - t_m[b]))]
            dist = float(np.sqrt(igl.point_mesh_squared_distance(S[r:r + 1], GV, GF)[0][0])) / h
            if dist > 0.02:
                rows.append({"angle_from_facial_deg": round(float(np.degrees(phi[r])), 1), "dist_OG": round(dist, 4),
                             "on_cap": None if n_cap is None else bool(N[r] @ n_cap > 0.8),
                             "height_above_apical_along_cap_normal_OG": None if n_cap is None else round(float((tc.max() - tc[r]) / h), 3)})
        res = {"bins_over_0.02": len(rows), "rows": rows}
        if n_cap is not None:
            # the same ring rule in the crown's own cap frame: per 5-deg bin around n_cap, the most occlusal
            # covered crown sample (along n_cap); exact distance to the gum surface (same 0.02 h reference)
            fc = A["f"] - (A["f"] @ n_cap) * n_cap; fc /= np.linalg.norm(fc); mc = np.cross(n_cap, fc)
            cc = S.mean(0)
            pc = np.arctan2((S - cc) @ mc, (S - cc) @ fc)
            bc = ((pc + np.pi) / (2 * np.pi) * BINS).astype(int) % BINS
            ring = []
            for b in range(BINS):
                sel = np.nonzero((bc == b) & cov)[0]
                if len(sel):
                    ring.append(S[sel[np.argmin(tc[sel])]])
            dd = np.sqrt(igl.point_mesh_squared_distance(np.array(ring), GV, GF)[0]) / h
            res["cap_frame_ring"] = {"bins": len(ring), "p95_OG": round(float(np.percentile(dd, 95)), 4),
                                     "median_OG": round(float(np.median(dd)), 4), "max_OG": round(float(dd.max()), 4)}
        out["seal"][f] = res
    print(json.dumps(out, indent=1))
    if a.json:
        Path(a.json).write_text(json.dumps(out, indent=1))


if __name__ == "__main__":
    main()
