"""D6D-3 Part A: movement stabilisation study on the D6D-2 rigged anterior gingiva.

Separates tissue-deformation defects caused by crown collision (or crown overlap that
already exists at rest) from defects during geometrically feasible movements, and
measures the usable movement range of candidate interactive deformation methods.

The linear-blend skin is evaluated in numpy exactly as glTF/three.js do (D6D-2 showed
GLB, Blender and three.js agree to < 1e-4 O->G), from the validated D6D-2 static GLB
and its weight file. Nothing is exported; protected crowns are only read.

    python movement_study.py --case 1 [--methods shepard,gapblend] [--full-checks]

Classification of every visible inverted or over-stretched triangle (nearest two
posed crowns of its centroid, within 0.3 mean O->G):
  * collision         - that crown pair interpenetrates more deeply than at rest;
  * rest_overlap      - the pair already interpenetrates at rest and a moved tooth is in it;
  * feasible_motion   - neither: a defect of the deformation method itself.
"""
from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import numpy as np
import trimesh
from scipy.spatial import cKDTree

from gingiva_common import NEIGHBOURS, SEGMENT, case_paths, load_crowns, load_frames, tooth_axes, winding_inside
from skinning import JOINTS, compute_weights, crown_distance, prune
from validate_movement import TARGETS as MOVE_TARGETS
from validate_static_gingiva import load_gum, measure

OUT = Path(__file__).resolve().parents[1] / "outputs/d6d-3-full-arch-gingiva/movement-study"
PAIRS = (("13", "12"), ("12", "11"), ("11", "21"), ("21", "22"), ("22", "23"))
FRACTIONS = (0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0)
COLLISION_TOL_OG = 0.002   # added interpenetration below this is numerical, not a collision


def rot(axis, deg):
    a = np.asarray(axis, float); a /= np.linalg.norm(a)
    th = np.radians(deg)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(th) * K + (1 - np.cos(th)) * K @ K


def rigid(pivot, axis, deg, trans):
    M = np.eye(4); R = rot(axis, deg)
    M[:3, :3] = R; M[:3, 3] = pivot - R @ pivot + np.asarray(trans, float)
    return M


def scenarios(ax):
    """Full-magnitude moves. 'original' marks the D6D-2 stress tests (kept unchanged)."""
    A = ax
    def mv(f, deg=0.0, axis=None, trans_dir=None, frac_og=0.0):
        return f, dict(axis=(A[f]["u"] if axis is None else axis), deg=deg,
                       trans=(np.zeros(3) if trans_dir is None else frac_og * A[f]["h"] * trans_dir))
    S = {
        "rotate_12_+15deg (original)": dict(moves=[mv("12", 15.0)], original=True),
        "diastema_11_21_0.15OG (original)": dict(moves=[mv("11", trans_dir=A["11"]["distal"], frac_og=0.15),
                                                        mv("21", trans_dir=A["21"]["distal"], frac_og=0.15)], original=True),
        "rotate_12_-15deg": dict(moves=[mv("12", -15.0)]),
        "labial_12_0.15OG": dict(moves=[mv("12", trans_dir=A["12"]["f"], frac_og=0.15)]),
        "lingual_12_0.10OG": dict(moves=[mv("12", trans_dir=-A["12"]["f"], frac_og=0.10)]),
        "extrude_12_0.10OG": dict(moves=[mv("12", trans_dir=-A["12"]["u"], frac_og=0.10)]),
        "intrude_12_0.10OG": dict(moves=[mv("12", trans_dir=A["12"]["u"], frac_og=0.10)]),
        "tip_12_8deg": dict(moves=[mv("12", 8.0, axis=A["12"]["f"])]),
        "torque_11_8deg": dict(moves=[mv("11", 8.0, axis=A["11"]["m"])]),
        "labial_11_21_0.10OG": dict(moves=[mv("11", trans_dir=A["11"]["f"], frac_og=0.10),
                                           mv("21", trans_dir=A["21"]["f"], frac_og=0.10)]),
    }
    return S


def posed(crowns, moves_at):
    return {f: (crowns[f].copy().apply_transform(moves_at[f]) if f in moves_at else crowns[f]) for f in crowns}


def overlap_depth(pts, B: trimesh.Trimesh):
    """Deepest of the surface samples `pts` (of another crown) inside crown B (0 if none)."""
    import igl
    lo, hi = B.bounds
    cand = np.all((pts > lo) & (pts < hi), axis=1)
    if not cand.any():
        return 0.0
    q = pts[cand]
    ins = winding_inside(B.vertices, B.faces, q)
    if not ins.any():
        return 0.0
    sq = igl.point_mesh_squared_distance(q[ins], np.asarray(B.vertices, float), np.asarray(B.faces, np.int64))[0]
    return float(np.sqrt(sq).max())


def gap_blend_weights(V, F, crowns, h_mean, base_W, params):
    """Candidate interactive weights: Shepard weights diffused across narrow embrasures.

    In an embrasure (second-nearest segment crown within `band` of the nearest), the
    weights are smoothed over the surface (uniform Laplacian, `iters` steps), so that the
    relative motion of the two crowns is spread across the whole papilla instead of the
    narrow gap. Vertices touching a crown (within `attach`) keep their rigid weights.
    """
    import scipy.sparse as sp
    dist = {f: crown_distance(crowns[f], V) for f in SEGMENT + NEIGHBOURS}
    D = np.stack([dist[f] for f in SEGMENT + NEIGHBOURS], axis=1)
    srt = np.sort(D, axis=1)
    free = (srt[:, 1] - srt[:, 0] < params["band"] * h_mean) & (srt[:, 0] > params["attach"] * h_mean)
    E = np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]
    n = len(V)
    Adj = sp.coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), shape=(n, n)).tocsr()
    Adj = ((Adj + Adj.T) > 0).astype(float)
    deg = np.asarray(Adj.sum(axis=1)).ravel()
    Wd = base_W.copy()
    for _ in range(params["iters"]):
        avg = (Adj @ Wd) / deg[:, None]
        Wd[free] = avg[free]
    return prune(np.clip(Wd, 0, None), 4), {"free_fraction": float(free.mean())}


def margin_bridges(V, F, crowns, crown_S, h_mean, max_chord=0.15, per_pair=150, seed=4):
    """Pairs of points on the two visible margin lines of each embrasure.

    pA lies on crown A where the tissue surface meets it (within 0.01 O->G of the gum
    surface, outside every other crown), pB the nearest such point on crown B, chord
    below `max_chord` O->G. P is the rest visible tissue-surface path between them
    (Dijkstra on the edges outside every crown; never shorter than the geodesic). A
    deformation that keeps both margin lines exactly attached to their crowns (what the
    coverage and seal checks ask for) must stretch that path to at least |pB' - pA'|, so
    max(|pB'-pA'|/P - 1) is the stretch REQUIRED of any exactly attached method. Linear
    blend skinning can stay below it only by letting tissue slip along the crowns at the
    margins (its weights there are below 1), i.e. by trading stretch for coverage.
    """
    import scipy.sparse as sp
    from scipy.sparse.csgraph import dijkstra
    gum = trimesh.Trimesh(V, F, process=False)
    gs, _ = trimesh.sample.sample_surface_even(gum, 200000, seed=3)
    gtree, vtree = cKDTree(gs), cKDTree(V)
    # only tissue visible at rest (outside every crown) forms the path, as the stretch
    # metric is taken on visible tissue
    vis = np.ones(len(V), bool)
    for f in SEGMENT:
        lo, hi = crowns[f].bounds
        c = np.nonzero(np.all((V > lo) & (V < hi), axis=1))[0]
        if len(c):
            vis[c[winding_inside(crowns[f].vertices, crowns[f].faces, V[c])]] = False
    E = gum.edges_unique
    E = E[vis[E[:, 0]] & vis[E[:, 1]]]
    Lw = np.linalg.norm(V[E[:, 0]] - V[E[:, 1]], axis=1)
    G = sp.coo_matrix((np.r_[Lw, Lw], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(len(V),) * 2).tocsr()
    margin = {}
    for f in SEGMENT:
        S = crown_S[f]
        on = gtree.query(S)[0] < 0.01 * h_mean
        for o in SEGMENT:
            if o != f and on.any():
                idx = np.nonzero(on)[0]
                on[idx[winding_inside(crowns[o].vertices, crowns[o].faces, S[idx])]] = False
        margin[f] = S[on]
    rng = np.random.default_rng(seed)
    out = {}
    for x, y in PAIRS:
        A, B = margin[x], margin[y]
        if not len(A) or not len(B):
            continue
        d, j = cKDTree(B).query(A)
        keep = np.nonzero(d < max_chord * h_mean)[0]
        if len(keep) > per_pair:
            keep = rng.choice(keep, per_pair, replace=False)
        if not len(keep):
            continue
        pA, pB = A[keep], B[j[keep]]
        vtree = cKDTree(V[vis]); vidx = np.nonzero(vis)[0]
        dA, vA = vtree.query(pA); dB, vB = vtree.query(pB)
        vA, vB = vidx[vA], vidx[vB]
        D = dijkstra(G, indices=np.unique(vA), limit=1.0 * h_mean)
        row = {v: k for k, v in enumerate(np.unique(vA))}
        P = np.array([D[row[a], b] for a, b in zip(vA, vB)]) + dA + dB
        ok = np.isfinite(P) & (P > 1e-9)
        out[f"{x}-{y}"] = dict(x=x, y=y, pA=pA[ok], pB=pB[ok], P=P[ok], chord=np.linalg.norm(pB - pA, axis=1)[ok])
    return out


def bridge_bound(bridges, mats):
    worst, per = 0.0, {}
    for k, b in bridges.items():
        Ma, Mb = mats.get(b["x"], np.eye(4)), mats.get(b["y"], np.eye(4))
        a = b["pA"] @ Ma[:3, :3].T + Ma[:3, 3]
        c = b["pB"] @ Mb[:3, :3].T + Mb[:3, 3]
        s = np.linalg.norm(c - a, axis=1) / b["P"] - 1
        per[k] = round(float(s.max()), 4)
        worst = max(worst, float(s.max()))
    return worst, per


def lbs(V, Wd, mats):
    out = np.zeros_like(V)
    Vh = np.c_[V, np.ones(len(V))]
    for j, name in enumerate(JOINTS):
        w = Wd[:, j]
        if not w.any():
            continue
        M = mats.get(name, np.eye(4))
        out += w[:, None] * (Vh @ M.T)[:, :3]
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--case", default="1", choices=("0", "1"))
    ap.add_argument("--methods", default="shepard,gapblend")
    ap.add_argument("--full-checks", action="store_true", help="run all static soft-tissue checks at selected poses")
    ap.add_argument("--only", default="", help="comma list of scenario-name prefixes")
    a = ap.parse_args()
    t0 = time.time()
    paths = case_paths(a.case)
    frames = load_frames(a.case)
    crowns = load_crowns(a.case, SEGMENT + NEIGHBOURS)
    ax = {f: tooth_axes(frames[f], np.asarray(crowns[f].vertices)) for f in SEGMENT}
    h_mean = float(np.mean([ax[f]["h"] for f in SEGMENT]))
    gum = load_gum(paths["gum_glb"])
    V, F = np.asarray(gum.vertices, float), np.asarray(gum.faces, np.int64)
    rw = np.load(paths["work"] / "rig-weights.npz")
    idx = cKDTree(rw["verts"]).query(V)
    if idx[0].max() > 1e-5:
        raise RuntimeError("static GLB vertices do not match the D6D-2 weight file")
    W0 = rw["weights"][idx[1]]
    methods = {"shepard": (W0, {"source": "D6D-2 rig-weights.npz (inverse-square share x mobility)"})}
    want = a.methods.split(",")
    if "gapblend" in want:
        gp = {"band": 0.12, "attach": 0.015, "iters": 25}
        Wg, info = gap_blend_weights(V, F, crowns, h_mean, W0, gp)
        methods["gapblend"] = (Wg, {"params": gp, **info})
    if "smooth_eps" in want:
        from skinning import W as WP
        Ws, _ = compute_weights(V, crowns, h_mean, dict(WP, share_epsilon=0.06))
        methods["smooth_eps"] = (Ws, {"params": {"share_epsilon": 0.06}})
    methods = {k: v for k, v in methods.items() if k in want}

    edges = trimesh.Trimesh(V, F, process=False).edges_unique
    L0 = np.linalg.norm(V[edges[:, 0]] - V[edges[:, 1]], axis=1)
    n0 = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    crown_S = {f: np.asarray(trimesh.sample.sample_surface_even(crowns[f], 6000, seed=2)[0]) for f in SEGMENT}
    rest_depth = {f"{x}-{y}": max(overlap_depth(crown_S[x], crowns[y]),
                                  overlap_depth(crown_S[y], crowns[x])) / h_mean for x, y in PAIRS}
    rest_gap = {f"{x}-{y}": float(cKDTree(crown_S[y]).query(crown_S[x])[0].min() / h_mean) for x, y in PAIRS}
    bridges = margin_bridges(V, F, crowns, crown_S, h_mean)
    report = {"schema": "bracketmotion-d6d-3-movement-study-v1", "case": a.case, "h_mean": h_mean,
              "rest_crown_overlap_depth_OG": {k: round(v, 4) for k, v in rest_depth.items()},
              "rest_min_crown_gap_OG": {k: round(v, 4) for k, v in rest_gap.items()},
              "targets": {k: MOVE_TARGETS[k] for k in ("visible_inverted_triangles", "visible_edge_strain_max",
                                                        "visible_edge_strain_p99")},
              "collision_tolerance_OG": COLLISION_TOL_OG,
              "methods": {k: v[1] for k, v in methods.items()}, "scenarios": {}}
    S = scenarios(ax)
    if a.only:
        S = {k: v for k, v in S.items() if any(k.startswith(p) for p in a.only.split(","))}
    for sname, sc in S.items():
        moved = [f for f, _ in sc["moves"]]
        srow = {"original_stress_test": bool(sc.get("original")), "moved": moved, "samples": [], "methods": {}}
        cache = []
        for frac in FRACTIONS:
            mats = {f: rigid(ax[f]["c"], m["axis"], frac * m["deg"], frac * m["trans"]) for f, m in sc["moves"]}
            pc = posed(crowns, mats)
            depth = {}
            for x, y in PAIRS:
                if x in moved or y in moved:
                    Sx = (np.c_[crown_S[x], np.ones(6000)] @ mats.get(x, np.eye(4)).T)[:, :3]
                    Sy = (np.c_[crown_S[y], np.ones(6000)] @ mats.get(y, np.eye(4)).T)[:, :3]
                    depth[f"{x}-{y}"] = max(overlap_depth(Sx, pc[y]), overlap_depth(Sy, pc[x])) / h_mean
            added = {k: d - rest_depth[k] for k, d in depth.items()}
            collided = sorted(k for k, d in added.items() if d > COLLISION_TOL_OG)
            bound, bound_per = bridge_bound(bridges, mats)
            srow["samples"].append({"fraction": frac, "overlap_depth_OG": {k: round(v, 4) for k, v in depth.items()},
                                    "added_overlap_OG": {k: round(v, 4) for k, v in added.items()},
                                    "colliding_pairs": collided,
                                    "stretch_required_with_exact_margin_attachment": round(bound, 4),
                                    "stretch_required_with_exact_margin_attachment_by_embrasure": bound_per})
            cache.append((frac, mats, pc, collided))
        for mname, (Wd, _) in methods.items():
            rows = []
            for frac, mats, pc, collided in cache:
                jm = {f"{f}": M for f, M in mats.items()}
                Vp = lbs(V, Wd, {**jm})
                L = np.linalg.norm(Vp[edges[:, 0]] - Vp[edges[:, 1]], axis=1)
                strain = np.abs(L / L0 - 1)
                n1 = np.cross(Vp[F[:, 1]] - Vp[F[:, 0]], Vp[F[:, 2]] - Vp[F[:, 0]])
                inv = np.einsum("ij,ij->i", n0, n1) < 0
                cen = Vp[F].mean(axis=1)
                hidden = np.zeros(len(F), bool)
                for f in SEGMENT:
                    lo, hi = pc[f].bounds
                    c = np.nonzero(np.all((cen > lo) & (cen < hi), axis=1))[0]
                    if len(c):
                        hidden[c] |= winding_inside(pc[f].vertices, pc[f].faces, cen[c])
                vis = ~hidden
                vv = np.zeros(len(Vp), bool); vv[F[vis].ravel()] = True
                ve = vv[edges[:, 0]] & vv[edges[:, 1]]
                # per-triangle max strain of its edges
                es = np.zeros(len(F))
                for k in range(3):
                    e = np.sort(F[:, [k, (k + 1) % 3]], axis=1)
                    Lk0 = np.linalg.norm(V[e[:, 0]] - V[e[:, 1]], axis=1)
                    Lk = np.linalg.norm(Vp[e[:, 0]] - Vp[e[:, 1]], axis=1)
                    es = np.maximum(es, np.abs(Lk / Lk0 - 1))
                tri_strain = es
                bad = vis & (inv | (tri_strain > MOVE_TARGETS["visible_edge_strain_max"]))
                cls = {"collision": 0, "rest_overlap": 0, "feasible_motion": 0}
                cls_inv = dict(cls); cls_str = dict(cls)
                if bad.any():
                    bi = np.nonzero(bad)[0]
                    Dm = np.stack([cKDTree(pc[f].vertices).query(cen[bi])[0] for f in SEGMENT], axis=1)
                    order = np.argsort(Dm, axis=1)
                    for r, i in enumerate(bi):
                        a_, b_ = SEGMENT[order[r, 0]], SEGMENT[order[r, 1]]
                        key = "-".join(sorted((a_, b_), key=SEGMENT.index))
                        near_pair = Dm[r, order[r, 1]] < 0.3 * h_mean
                        if near_pair and key in collided:
                            c = "collision"
                        elif near_pair and rest_depth.get(key, 0) > 0 and (a_ in moved or b_ in moved):
                            c = "rest_overlap"
                        else:
                            c = "feasible_motion"
                        cls[c] += 1
                        if inv[i]:
                            cls_inv[c] += 1
                        if tri_strain[i] > MOVE_TARGETS["visible_edge_strain_max"]:
                            cls_str[c] += 1
                ok = bool((inv & vis).sum() == 0 and strain[ve].max() <= MOVE_TARGETS["visible_edge_strain_max"]
                          and np.percentile(strain[ve], 99) <= MOVE_TARGETS["visible_edge_strain_p99"])
                row = {"fraction": frac, "colliding_pairs": collided,
                       "visible_inverted": int((inv & vis).sum()),
                       "visible_strain_max": round(float(strain[ve].max()), 4),
                       "visible_strain_p99": round(float(np.percentile(strain[ve], 99)), 4),
                       "defect_triangles_by_cause": cls, "inverted_by_cause": cls_inv,
                       "overstretched_by_cause": cls_str, "deformation_targets_met": ok}
                if a.full_checks and frac in (0.25, 0.5, 1.0):
                    pax = {}
                    for f in SEGMENT:
                        M = mats.get(f, np.eye(4)); R = M[:3, :3]
                        d = dict(ax[f])
                        for k in ("O", "G", "c"):
                            d[k] = R @ ax[f][k] + M[:3, 3]
                        for k in ("u", "f", "m", "distal"):
                            d[k] = R @ ax[f][k]
                        pax[f] = d
                    checks, _ = measure(Vp, F, {f: pc[f] for f in SEGMENT}, pax, n_gum=120000)
                    row["soft_tissue_checks"] = {k: bool(v["passed"]) for k, v in checks.items()}
                rows.append(row)
            # usable range: largest fraction such that it and every smaller fraction meet the deformation targets
            usable = 0.0
            for r in rows:
                if r["deformation_targets_met"]:
                    usable = r["fraction"]
                else:
                    break
            first_coll = next((r["fraction"] for r in rows if r["colliding_pairs"]), None)
            # largest fraction at which no attached deformation can stay within the stretch limit
            bound_fail = next((s["fraction"] for s in srow["samples"]
                               if s["stretch_required_with_exact_margin_attachment"] > MOVE_TARGETS["visible_edge_strain_max"]), None)
            srow["methods"][mname] = {"rows": rows, "usable_fraction": usable, "first_collision_fraction": first_coll,
                                      "first_fraction_where_exactly_attached_tissue_must_exceed_stretch_limit": bound_fail}
            print(f"[{time.time()-t0:6.1f}s] {sname:34s} {mname:9s} usable={usable:.2f} first_collision={first_coll} "
                  f"bound_fail={bound_fail} "
                  + " ".join(f"{r['fraction']:.2f}:{r['visible_inverted']}/{r['visible_strain_max']:.2f}"
                             f"(req {s['stretch_required_with_exact_margin_attachment']:.2f})" for r, s in zip(rows, srow["samples"])), flush=True)
        report["scenarios"][sname] = srow
    OUT.mkdir(parents=True, exist_ok=True)
    suffix = "" if not a.only else "-partial"
    dest = OUT / f"case{a.case}-movement-study{suffix}.json"
    dest.write_text(json.dumps(report, indent=1) + "\n")
    print("wrote", dest, f"{time.time()-t0:.0f}s")


if __name__ == "__main__":
    main()
