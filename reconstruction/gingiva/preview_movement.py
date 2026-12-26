"""D6D-3R1 Part E: interactive-preview feasibility for tooth movement (benchmark prototype).

Offline regeneration (build_full_arch.py) stays the reference. This prototype measures a cheaper
preview path that reuses everything a rigid tooth move does not change:

1. the cached rest context (crown sampling, frames, margins, ridge, palate) is loaded, and only the
   moved teeth are updated by transforming their cached samples rigidly (no re-sampling); contacts
   are recomputed for the pairs that touch a moved tooth, margins / tissue frames / neck footprints
   for the moved teeth and their neighbours, then the ridge and pads (palate kept from rest);
2. instead of re-meshing, the rest gingiva mesh is kept and only its vertices near the moved crowns
   are projected onto the new tissue surface (a few Newton steps on the same signed field, step
   clamped, weight fading to 0 at the region border).

Topology cannot change in the preview (e.g. a papilla that would split or a new hole), and the
palate is not updated; both are reported as limitations. The preview is compared with the offline
full regeneration of the same pose (when available) by symmetric surface distance, and its field
residual at the moved vertices is reported.

    python preview_movement.py --case 1 --arch upper --pose rotate_12_15deg [--reference <glb>] [--render-tag <tag>]
"""
from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import numpy as np
import trimesh
from scipy.spatial import cKDTree

import build_full_arch as B
from arch_common import case_paths, pairs
from validate_static_gingiva import load_gum


def update_context(ctx, pose):
    """Rest context -> posed context for rigid moves of a few teeth (no crown re-sampling)."""
    ctx = dict(ctx)
    teeth = {k: dict(v) for k, v in ctx["teeth"].items()}
    ctx["teeth"] = teeth
    emb = dict(ctx["emb"]); ctx["emb"] = emb
    margins = dict(ctx["margins"]); ctx["margins"] = margins
    H, g = ctx["H"], ctx["g"]
    moved = sorted(pose)
    for f in moved:
        M = np.asarray(pose[f], float); R, t = M[:3, :3], M[:3, 3]
        T = teeth[f]
        for k in ("O", "G", "c"):
            T[k] = R @ T[k] + t
        for k in ("u", "f", "m", "md"):
            T[k] = R @ T[k]
        if T.get("n_cap") is not None:          # D6D-3R2: the crown's cap normal moves with the crown
            T["n_cap"] = R @ T["n_cap"]
        T["S"] = T["S"] @ R.T + t
        T["N"] = T["N"] @ R.T
        T["tree"] = cKDTree(T["S"])
        T["lo"], T["hi"] = T["S"].min(0), T["S"].max(0)
    ids = ctx["teeth_ids"]
    affected = set()
    for f in moved:
        k = ids.index(f)
        affected.update(ids[max(0, k - 1):k + 2])
    for a, b in pairs(ctx["arch"]):
        if a in moved or b in moved:
            emb[(a, b)] = B.contact_and_tip(teeth, a, b, H)
    for k, f in enumerate(ids):
        if f not in affected:
            continue
        tips, raw = [], []
        for key, e in emb.items():
            if f in key:
                v = e["tip"] - teeth[f]["c"]
                other = key[0] if key[1] == f else key[1]
                tips.append((float(np.arctan2(v @ teeth[f]["m"], v @ teeth[f]["f"])),
                             float((e["tip"] - teeth[f]["O"]) @ teeth[f]["u"]), other))
                raw.append((e["tip"], other))
        is_end = k in (0, len(ids) - 1)
        margins[f] = B.margin_profile(teeth[f], tips, is_end=is_end)
        mc_ = B.tissue_frame(teeth[f], raw, is_end, g)
        teeth[f]["marginc"] = (margins[f][0], margins[f][1]) if mc_ is None else (mc_[0], mc_[1])
        if teeth[f]["family"] in B.P["footprint_families"]:
            teeth[f]["foot"] = B.footprint(teeth[f], g, H)
    B.build_ridge(ctx)
    B.place_pads(ctx)
    return ctx, sorted(affected)


def sub_context(ctx, moved, reach=2):
    """Field evaluation restricted to the moved teeth and `reach` neighbours on each side (the far teeth
    have negligible blend weight there); end teeth stay those of the full arch (heel envelope)."""
    ids = ctx["teeth_ids"]
    keep = set()
    for f in moved:
        k = ids.index(f)
        keep.update(ids[max(0, k - reach):k + reach + 1])
    sub = dict(ctx)
    sub["teeth_ids"] = tuple(f for f in ids if f in keep)
    sub["emb"] = {k: v for k, v in ctx["emb"].items() if k[0] in keep and k[1] in keep}
    sub["end_ids"] = (ids[0], ids[-1])
    return sub


def step_newton(ctx, P_, w, H):
    eps = 0.01 * H
    F = B.eval_points(ctx, P_).astype(float)
    G = np.stack([(B.eval_points(ctx, P_ + eps * np.eye(3)[i]).astype(float) - F) / eps for i in range(3)], -1)
    gn = np.maximum((G * G).sum(1), 1e-12)
    step = -(F / gn)[:, None] * G
    nrm = np.linalg.norm(step, axis=1)
    step *= (np.minimum(nrm, 0.15 * H) / np.maximum(nrm, 1e-12))[:, None]
    return P_ + w[:, None] * step, 4 * len(P_)


def project(ctx, mesh, sel, w, iters, H, smooth=2):
    """Newton projection of the selected vertices onto the zero level of the field (forward differences),
    then `smooth` passes of 1-ring averaging of the displacement (folds) and one more Newton step."""
    V = np.asarray(mesh.vertices, float)
    P_ = V[sel].copy()
    evals = 0
    for _ in range(iters):
        P_, n = step_newton(ctx, P_, w, H); evals += n
    if smooth:
        import scipy.sparse as sp
        D = np.zeros_like(V); D[sel] = P_ - V[sel]
        e = mesh.edges_unique
        A = sp.coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(V),) * 2).tocsr()
        deg = np.maximum(np.asarray(A.sum(1)).ravel(), 1)
        for _ in range(smooth):
            D = 0.5 * D + 0.5 * (A @ D) / deg[:, None]
        P_ = V[sel] + D[sel]
        P_, n = step_newton(ctx, P_, w, H); evals += n
    F = B.eval_points(ctx, P_).astype(float); evals += len(P_)
    V = V.copy(); V[sel] = P_
    return V, F, evals


def surface_distance(a, b, n=60000, box=None):
    out = []
    for x, y in ((a, b), (b, a)):
        S, _ = trimesh.sample.sample_surface_even(x, n, seed=5)
        if box is not None:
            S = S[np.all((S > box[0]) & (S < box[1]), axis=1)]
        d, _ = cKDTree(trimesh.sample.sample_surface_even(y, 4 * n, seed=6)[0]).query(S)
        out.append(d)
    d = np.concatenate(out)
    return float(np.percentile(d, 95)), float(d.max())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--case", default="1"); ap.add_argument("--arch", default="upper")
    ap.add_argument("--pose", required=True, help="pose name under _work/poses")
    ap.add_argument("--rest-tag", default="rest")
    ap.add_argument("--reference", default="", help="offline full regeneration GLB of the same pose")
    ap.add_argument("--radius", type=float, default=1.0, help="region radius around the moved crowns (H)")
    ap.add_argument("--iters", type=int, default=3)
    ap.add_argument("--smooth", type=int, default=2, help="displacement smoothing passes before a last Newton step")
    ap.add_argument("--all-teeth", action="store_true", help="evaluate the field with every tooth (no sub-context)")
    ap.add_argument("--out", required=True, help="report json")
    ap.add_argument("--render-tag", default="", help="write the preview mesh as _work/<arch>/<tag> for arch_scene")
    a = ap.parse_args()
    paths = case_paths(a.case, a.arch)
    pose = {k: np.array(v) for k, v in json.loads((case_paths(a.case)["work"] / "poses" / f"{a.pose}.json").read_text()).items()}
    tm = {}
    t = time.time(); ctx0, cached = B.build_context_cached(a.case, a.arch); tm["load_rest_context_s"] = time.time() - t
    if not cached:
        tm["note"] = "rest context was not cached: load time includes a full context build"
    t = time.time(); rest = load_gum(paths["work_arch"] / a.rest_tag / "gingiva-budget.glb"); tm["load_rest_mesh_s"] = time.time() - t
    t = time.time(); ctx, affected = update_context(ctx0, pose); tm["incremental_context_s"] = time.time() - t
    H = ctx["H"]
    t = time.time()
    V = np.asarray(rest.vertices, float)
    old = np.vstack([ctx0["teeth"][f]["S"][::8] for f in pose]); new = np.vstack([ctx["teeth"][f]["S"][::8] for f in pose])
    d = np.minimum(cKDTree(old).query(V)[0], cKDTree(new).query(V)[0])
    R = a.radius * H
    sel = np.nonzero(d < R)[0]
    x = np.clip((R - d[sel]) / (0.4 * R), 0, 1); w = x * x * (3 - 2 * x)
    sub = sub_context(ctx, sorted(pose)) if not a.all_teeth else ctx
    F0 = B.eval_points(sub, V[sel]).astype(float)
    tm["region_select_s"] = time.time() - t
    t = time.time()
    V2, F, evals = project(sub, rest, sel, w, a.iters, H, smooth=a.smooth)
    tm["projection_s"] = time.time() - t
    if not a.all_teeth:
        # accuracy of the restricted field: full-context residual at the projected vertices
        Ff = B.eval_points(ctx, V2[sel]).astype(float)
        tm_sub = float(np.percentile(np.abs(Ff - F), 95)) / H
    else:
        tm_sub = 0.0
    mesh = trimesh.Trimesh(V2, rest.faces, process=False)
    n0 = rest.face_normals; n1 = mesh.face_normals
    flips = int(((n0 * n1).sum(1) < 0).sum())
    tm["total_preview_s"] = tm["incremental_context_s"] + tm["region_select_s"] + tm["projection_s"]
    full_inner = w > 0.999
    rep = {"schema": "bracketmotion-d6d-3r1-movement-preview-v1", "case": a.case, "arch": a.arch, "pose": a.pose,
           "moved": sorted(pose), "recomputed_teeth": affected, "region_radius_H": a.radius, "newton_iters": a.iters,
           "timings_s": {k: (round(v, 2) if isinstance(v, float) else v) for k, v in tm.items()},
           "vertices_total": int(len(V)), "vertices_projected": int(len(sel)), "field_evaluations": int(evals),
           "residual_before_OG_of_H": {"p95": round(float(np.percentile(np.abs(F0[full_inner]), 95)) / H, 4),
                                       "max": round(float(np.abs(F0[full_inner]).max()) / H, 4)},
           "residual_after_OG_of_H": {"p95": round(float(np.percentile(np.abs(F[full_inner]), 95)) / H, 4),
                                      "max": round(float(np.abs(F[full_inner]).max()) / H, 4)},
           "max_vertex_displacement_H": round(float(np.linalg.norm(V2[sel] - V[sel], axis=1).max()) / H, 4),
           "flipped_faces": flips,
           "field_teeth": list(sub["teeth_ids"]), "displacement_smoothing_passes": a.smooth,
           "restricted_vs_full_field_p95_H": round(tm_sub, 5),
           "limitations": ["topology fixed (no new holes / no papilla split or merge)", "palate kept from rest",
                           "mesh density fixed (rest budget mesh)", "posterior trims, base and noise lattice from rest"]}
    if a.reference:
        ref = load_gum(Path(a.reference))
        cS = np.vstack([ctx["teeth"][f]["S"] for f in pose])
        box = (cS.min(0) - 1.2 * H, cS.max(0) + 1.2 * H)
        p95, mx = surface_distance(mesh, ref, box=box)
        p95r, mxr = surface_distance(rest, ref, box=box)
        rep["preview_vs_offline_full"] = {"p95_H": round(p95 / H, 4), "max_H": round(mx / H, 4), "region": "moved crowns +- 1.2 H"}
        rep["rest_vs_offline_full"] = {"p95_H": round(p95r / H, 4), "max_H": round(mxr / H, 4)}
    if a.render_tag:
        wd = paths["work_arch"] / a.render_tag
        wd.mkdir(parents=True, exist_ok=True)
        mesh.export(wd / "gingiva-budget.glb")
        prm = json.loads((paths["work_arch"] / a.rest_tag / "gingiva-params.json").read_text())
        prm["pose"] = {k: v.tolist() for k, v in pose.items()}
        prm["preview"] = rep
        (wd / "gingiva-params.json").write_text(json.dumps(prm, indent=1))
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_text(json.dumps(rep, indent=1, allow_nan=False))
    print(json.dumps(rep, indent=1))


if __name__ == "__main__":
    main()
