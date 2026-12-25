"""D6D-2 Part C: computed validation of tooth movement with tissue adaptation.

Everything is evaluated from the exported skinned GLB as read back from disk by
an independent reader (skinning.GLB), following the glTF skinning rules that
three.js implements. It is then cross-checked against Blender's own evaluated
deformation and against three.js itself (three_skin_check.mjs, run in Node).

    python validate_movement.py --case 1 [--three path/to/three-output.json]
"""
from __future__ import annotations

import argparse
import base64
import json
from pathlib import Path

import numpy as np
import trimesh
from scipy.spatial import cKDTree

from gingiva_common import SEGMENT, case_paths, load_crowns, load_frames, sha256, tooth_axes, winding_inside
from skinning import GLB, skinned_mesh, static_mesh_world
from validate_static_gingiva import load_gum, measure

PHASES = (0.0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1.0)   # of the out-and-back cycle
MEASURE_PHASES = (0.125, 0.25, 0.5, 0.75, 1.0)                       # full soft-tissue checks
TARGETS = {
    "crown_angle_error_deg": 0.05,
    "crown_axis_error_deg": 0.5,
    "crown_translation_error_OG": 0.001,
    "crown_rigid_rms_OG": 1e-4,
    "static_crown_drift_OG": 1e-5,
    "visible_inverted_triangles": 0,
    "visible_edge_strain_max": 0.60,
    "visible_edge_strain_p99": 0.25,
    "recovery_max_deviation_OG": 1e-4,
    "glb_vs_blender_max_OG": 1e-3,
    "glb_vs_threejs_max_OG": 1e-4,
    "soft_tissue_checks_at_every_measured_pose": ["dome_concealment", "coverage_continuity",
                                                  "margin_seal_and_alignment", "no_tissue_on_biting_side",
                                                  "papilla_tips", "facial_coverage"],
}


def rot(axis, deg):
    a = np.asarray(axis, float); a /= np.linalg.norm(a)
    th = np.radians(deg)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(th) * K + (1 - np.cos(th)) * K @ K


def expected_delta(move, pivot, frac):
    R = rot(move["axis"], frac * move["angle_deg"])
    t = frac * np.asarray(move["translation"], float)
    M = np.eye(4); M[:3, :3] = R; M[:3, 3] = pivot - R @ pivot + t
    return M


def kabsch(A, B):
    ca, cb = A.mean(0), B.mean(0)
    H = (A - ca).T @ (B - cb)
    U, _S, Vt = np.linalg.svd(H)
    d = np.sign(np.linalg.det(Vt.T @ U.T))
    R = Vt.T @ np.diag([1, 1, d]) @ U.T
    t = cb - R @ ca
    rms = float(np.sqrt(((A @ R.T + t - B) ** 2).sum(1).mean()))
    return R, t, rms


def rot_angle_axis(R):
    ang = np.degrees(np.arccos(np.clip((np.trace(R) - 1) / 2, -1, 1)))
    ax = np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]])
    n = np.linalg.norm(ax)
    return ang, (ax / n if n > 1e-12 else np.zeros(3))


def phase_frac(phase):
    return 1.0 - abs(2.0 * phase - 1.0)   # 0 -> 1 -> 0


def transform_axes(A, M):
    R = M[:3, :3]
    out = dict(A)
    for k in ("O", "G", "c"):
        out[k] = R @ A[k] + M[:3, 3]
    for k in ("u", "f", "m", "distal"):
        out[k] = R @ A[k]
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--case", default="1", choices=("0", "1"))
    ap.add_argument("--three", default=None)
    a = ap.parse_args()
    paths = case_paths(a.case)
    other = "0" if a.case == "1" else "1"
    spec = json.loads((paths["work"] / "rig-spec.json").read_text())
    h_mean = spec["h_mean"]
    frames = load_frames(a.case)
    crowns_case = load_crowns(a.case, SEGMENT)
    crowns_other = load_crowns(other, SEGMENT)
    axes0 = {f: tooth_axes(frames[f], np.asarray(crowns_case[f].vertices)) for f in SEGMENT}
    glb = GLB(paths["rigged_glb"])
    g = glb.g
    names = [n.get("name", "") for n in g["nodes"]]
    gum_node = next(i for i, n in enumerate(g["nodes"]) if "skin" in n)
    crown_nodes = {f: names.index(f"Crown_{f}") for f in SEGMENT}
    anims = {an.get("name"): k for k, an in enumerate(g["animations"])}
    report = {"schema": "bracketmotion-d6d-2-movement-validation-v1", "case": a.case, "targets": TARGETS,
              "rigged_glb": paths["rigged_glb"].name, "rigged_glb_sha256": sha256(paths["rigged_glb"]),
              "mechanism": {}, "rest": {}, "tests": {}}

    # ---- mechanism: what the browser will evaluate -----------------------------------------
    gum_rest, F, sk = skinned_mesh(glb, gum_node)
    prim = g["meshes"][g["nodes"][gum_node]["mesh"]]["primitives"][0]
    report["mechanism"] = {
        "type": "glTF 2.0 skin (JOINTS_0/WEIGHTS_0, inverseBindMatrices) with node TRS animation, LINEAR samplers",
        "three_js_support": "native SkinnedMesh + AnimationMixer (core three.js, no custom shader or runtime code)",
        "joints": sk["joints"], "influences_per_vertex": int(sk["joint_idx"].shape[1]),
        "vertex_count": int(len(gum_rest)), "triangle_count": int(len(F)),
        "attributes": sorted(prim["attributes"].keys()),
        "animations": {name: {"channels": len(g["animations"][k]["channels"]),
                              "time_range_s": glb.animation_range(k)} for name, k in anims.items()},
        "extensions_used": g.get("extensionsUsed", []),
    }

    # ---- rest: geometry identity and correct crowns ------------------------------------------
    static = load_gum(paths["gum_glb"])
    d_rest = cKDTree(np.asarray(static.vertices)).query(gum_rest)[0]
    crown_rest = {}
    rest_rows = {}
    for f in SEGMENT:
        P, CF = static_mesh_world(glb, crown_nodes[f])
        crown_rest[f] = (P, CF)
        own = np.asarray(crowns_case[f].vertices); oth = np.asarray(crowns_other[f].vertices)
        d_own = max(cKDTree(own).query(P)[0].max(), cKDTree(P).query(own)[0].max())
        d_oth = float(np.median(cKDTree(oth).query(P)[0]))
        rest_rows[f] = {"max_distance_to_own_case_crown": float(d_own),
                        "median_distance_to_other_case_crown": d_oth,
                        "vertices": int(len(P)), "own_case_vertices": int(len(own))}
    report["rest"] = {
        "skinned_rest_vs_static_glb_max": float(d_rest.max()),
        "crowns": rest_rows,
        "crowns_are_own_case": bool(all(r["max_distance_to_own_case_crown"] < 1e-4 and
                                        r["median_distance_to_other_case_crown"] > 1e-2 for r in rest_rows.values())),
    }
    edges = trimesh.Trimesh(gum_rest, F, process=False).edges_unique
    L0 = np.linalg.norm(gum_rest[edges[:, 0]] - gum_rest[edges[:, 1]], axis=1)
    n0 = np.cross(gum_rest[F[:, 1]] - gum_rest[F[:, 0]], gum_rest[F[:, 2]] - gum_rest[F[:, 0]])
    A0 = np.linalg.norm(n0, axis=1)

    blender = np.load(paths["work"] / "blender-evaluated.npz")
    tl = spec["timeline"]
    bl_rest = blender[f"{list(spec['tests'])[0]}/gum/{tl['rest_frame']}"]
    dmap, imap = cKDTree(bl_rest).query(gum_rest)   # GLB vertex -> Blender vertex
    report["rest"]["blender_vertex_match_max"] = float(dmap.max())
    three = json.loads(Path(a.three).read_text()) if a.three else None

    overall = report["rest"]["crowns_are_own_case"] and report["rest"]["skinned_rest_vs_static_glb_max"] < 1e-5
    for name, test in spec["tests"].items():
        k = anims[name]
        t0, t1 = glb.animation_range(k)
        rows, worst = [], {}
        for phase in PHASES:
            time = t0 + phase * (t1 - t0)
            frame = round(tl["rest_frame"] + phase * (tl["return_frame"] - tl["rest_frame"]))
            frac = phase_frac(phase)
            ov = glb.animation_pose(k, time)
            V, _F, _ = skinned_mesh(glb, gum_node, ov)
            row = {"phase": phase, "time_s": round(time, 4), "fraction_of_full_move": round(frac, 4), "crowns": {}}
            posed_crowns, posed_axes = {}, {}
            for f in SEGMENT:
                P0, CF = crown_rest[f]
                P, _ = static_mesh_world(glb, crown_nodes[f], ov)
                R, t, rms = kabsch(P0, P)
                M = np.eye(4); M[:3, :3] = R; M[:3, 3] = t
                if f in test["moves"]:
                    E = expected_delta(test["moves"][f], np.array(spec["joints"][f]["pivot"]), frac)
                    ang, ax = rot_angle_axis(R)
                    ang_e, ax_e = rot_angle_axis(E[:3, :3])
                    piv = np.array(spec["joints"][f]["pivot"])
                    terr = float(np.linalg.norm((R @ piv + t) - (E[:3, :3] @ piv + E[:3, 3])) / axes0[f]["h"])
                    axerr = float(np.degrees(np.arccos(np.clip(abs(ax @ ax_e), -1, 1)))) if ang_e > 1e-6 else 0.0
                    row["crowns"][f] = {"angle_deg": round(ang, 4), "expected_angle_deg": round(ang_e, 4),
                                        "axis_error_deg": round(axerr, 4),
                                        "pivot_displacement_OG": round(float(np.linalg.norm(R @ piv + t - piv) / axes0[f]["h"]), 5),
                                        "translation_error_OG": round(terr, 6), "rigid_rms_OG": float(rms / axes0[f]["h"])}
                else:
                    row["crowns"][f] = {"drift_OG": float(np.abs(P - P0).max() / axes0[f]["h"])}
                posed_crowns[f] = trimesh.Trimesh(P, CF, process=False)
                posed_axes[f] = transform_axes(axes0[f], M)
            # deformation quality
            L = np.linalg.norm(V[edges[:, 0]] - V[edges[:, 1]], axis=1)
            strain = np.abs(L / L0 - 1)
            n1 = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
            inverted = np.einsum("ij,ij->i", n0, n1) < 0
            cen = V[F].mean(axis=1)
            hidden = np.zeros(len(F), bool)
            for f in SEGMENT:
                hidden |= winding_inside(posed_crowns[f].vertices, posed_crowns[f].faces, cen)
            visible_f = ~hidden
            vis_vert = np.zeros(len(V), bool); vis_vert[F[visible_f].ravel()] = True
            vis_edge = vis_vert[edges[:, 0]] & vis_vert[edges[:, 1]]
            disp = np.linalg.norm(V - gum_rest, axis=1)
            row["gingiva"] = {
                "max_displacement_OG": round(float(disp.max() / h_mean), 5),
                "displaced_vertices": int((disp > 1e-6 * h_mean).sum()),
                "visible_edge_strain_max": round(float(strain[vis_edge].max()), 4),
                "visible_edge_strain_p99": round(float(np.percentile(strain[vis_edge], 99)), 4),
                "all_edge_strain_max": round(float(strain.max()), 4),
                "visible_triangle_area_ratio_min_max": [round(float((np.linalg.norm(n1, axis=1) / A0)[visible_f].min()), 4),
                                                        round(float((np.linalg.norm(n1, axis=1) / A0)[visible_f].max()), 4)],
                "inverted_triangles_visible": int((inverted & visible_f).sum()),
                "inverted_triangles_hidden_inside_crowns": int((inverted & hidden).sum()),
            }
            # where do visible inversions / high strain occur? (nearest two posed crowns)
            dist_c = {f: cKDTree(posed_crowns[f].vertices).query(cen)[0] for f in SEGMENT}
            Dm = np.stack([dist_c[f] for f in SEGMENT], axis=1)
            order = np.argsort(Dm, axis=1)
            def region(idx):
                out = {}
                for i in idx:
                    a_, b_ = SEGMENT[order[i, 0]], SEGMENT[order[i, 1]]
                    if Dm[i, order[i, 1]] < 0.3 * h_mean:
                        key = "embrasure " + "-".join(sorted((a_, b_), key=SEGMENT.index))
                    else:
                        key = f"near {a_} only"
                    out[key] = out.get(key, 0) + 1
                return out
            hi_edge_tris = np.zeros(len(F), bool)
            bad_e = np.nonzero(vis_edge & (strain > TARGETS["visible_edge_strain_max"]))[0]
            if len(bad_e):
                ef = {tuple(sorted(e)) for e in edges[bad_e]}
                for k_, tri in enumerate(F):
                    if not visible_f[k_]:
                        continue
                    for e in ((tri[0], tri[1]), (tri[1], tri[2]), (tri[0], tri[2])):
                        if tuple(sorted(e)) in ef:
                            hi_edge_tris[k_] = True
                            break
            row["gingiva"]["visible_inverted_by_region"] = region(np.nonzero(inverted & visible_f)[0])
            row["gingiva"]["visible_overstretched_triangles_by_region"] = region(np.nonzero(hi_edge_tris)[0])
            # crown-crown overlap (informative: the test movements are applied to single teeth)
            ov_rows = {}
            for x, y in (("13", "12"), ("12", "11"), ("11", "21"), ("21", "22"), ("22", "23")):
                if x in test["moves"] or y in test["moves"]:
                    S, _ = trimesh.sample.sample_surface_even(posed_crowns[x], 6000, seed=2)
                    ins = winding_inside(posed_crowns[y].vertices, posed_crowns[y].faces, np.asarray(S))
                    depth = 0.0
                    if ins.any():
                        import igl
                        sq = igl.point_mesh_squared_distance(np.asarray(S)[ins].astype(np.float64),
                                                             np.asarray(posed_crowns[y].vertices, np.float64),
                                                             np.asarray(posed_crowns[y].faces, np.int64))[0]
                        depth = float(np.sqrt(sq).max())
                    ov_rows[f"{x}-{y}"] = round(depth / h_mean, 4)
            row["crown_overlap_depth_OG_informative"] = ov_rows
            # export agreement with Blender's own evaluation
            bl = blender[f"{name}/gum/{frame}"][imap]
            row["glb_vs_blender_max_OG"] = float(np.linalg.norm(V - bl, axis=1).max() / h_mean)
            if three is not None:
                tv = three["clips"][name]["states"].get(f"{phase:.3f}")
                if tv is not None:
                    arr = np.frombuffer(base64.b64decode(tv["gum"]), dtype=np.float32).reshape(-1, 3).astype(float)
                    row["glb_vs_threejs_max_OG"] = float(np.linalg.norm(arr - V, axis=1).max() / h_mean)
                    cm = {}
                    for f in SEGMENT:
                        Mt = np.array(tv["crowns"][f"Crown_{f}"], float).reshape(4, 4).T
                        Mg = glb.world(ov)[crown_nodes[f]]
                        cm[f] = float(np.abs(Mt - Mg).max())
                    row["crown_matrix_vs_threejs_max"] = max(cm.values())
            if phase in MEASURE_PHASES or phase == 0.0:
                checks, diag = measure(V, F, posed_crowns, posed_axes, n_gum=150000)
                row["soft_tissue_checks"] = checks
                row["soft_tissue_diagnostics"] = {k2: v2[:5] for k2, v2 in diag.items()}
            rows.append(row)
            print(name, phase, json.dumps(row["gingiva"]), {f: r for f, r in row["crowns"].items() if f in test["moves"]})
        # ---- verdicts for this test ----------------------------------------------------------
        mv = [r["crowns"][f] for r in rows for f in test["moves"]]
        st = [r["crowns"][f] for r in rows for f in SEGMENT if f not in test["moves"]]
        ret = rows[-1]
        rec = {"gingiva_max_deviation_OG": ret["gingiva"]["max_displacement_OG"],
               "crown_max_deviation_OG": max(max(r.get("pivot_displacement_OG", 0.0), r.get("drift_OG", 0.0))
                                             for r in ret["crowns"].values())}
        full = next(r for r in rows if r["phase"] == 0.5)
        v = {
            "crowns_moved_as_specified": bool(all(abs(c["angle_deg"] - c["expected_angle_deg"]) <= TARGETS["crown_angle_error_deg"]
                                                  and c["axis_error_deg"] <= TARGETS["crown_axis_error_deg"]
                                                  and c["translation_error_OG"] <= TARGETS["crown_translation_error_OG"] for c in mv)),
            "crown_shapes_preserved": bool(all(c["rigid_rms_OG"] <= TARGETS["crown_rigid_rms_OG"] for c in mv)),
            "other_crowns_static": bool(all(c["drift_OG"] <= TARGETS["static_crown_drift_OG"] for c in st)),
            "no_visible_inverted_triangles": bool(all(r["gingiva"]["inverted_triangles_visible"] == 0 for r in rows)),
            "visible_stretch_within_limits": bool(all(r["gingiva"]["visible_edge_strain_max"] <= TARGETS["visible_edge_strain_max"]
                                                      and r["gingiva"]["visible_edge_strain_p99"] <= TARGETS["visible_edge_strain_p99"] for r in rows)),
            "soft_tissue_checks_hold_at_every_measured_pose": {
                c: bool(all(r["soft_tissue_checks"][c]["passed"] for r in rows if "soft_tissue_checks" in r))
                for c in TARGETS["soft_tissue_checks_at_every_measured_pose"]},
            "recovered_at_return": bool(rec["gingiva_max_deviation_OG"] <= TARGETS["recovery_max_deviation_OG"]
                                        and rec["crown_max_deviation_OG"] <= TARGETS["recovery_max_deviation_OG"]),
            "deformation_survives_export": bool(full["gingiva"]["max_displacement_OG"] > 0.05
                                                and full["gingiva"]["displaced_vertices"] > 100
                                                and all(r["glb_vs_blender_max_OG"] <= TARGETS["glb_vs_blender_max_OG"] for r in rows)),
            "matches_threejs": (bool(all(r.get("glb_vs_threejs_max_OG", 1.0) <= TARGETS["glb_vs_threejs_max_OG"]
                                         for r in rows if r["phase"] in (0.0, 0.25, 0.5, 0.75, 1.0)))
                                if three is not None else None),
        }
        v["recovery"] = rec
        flat = [x for k2, x in v.items() if isinstance(x, bool)] + list(v["soft_tissue_checks_hold_at_every_measured_pose"].values())
        v["passed"] = bool(all(flat))
        overall &= v["passed"]
        report["tests"][name] = {"description": test["description"], "verdict": v, "samples": rows}
    report["overall_passed"] = bool(overall)
    report["note"] = ("Illustrative geometric adaptation, not biological tissue prediction. Thresholds are engineering "
                      "targets; passing them is not visual or clinical approval.")
    dest = paths["out"] / "movement-validation-report.json"
    dest.write_text(json.dumps(report, indent=1, default=float) + "\n")
    print(json.dumps({"overall_passed": report["overall_passed"],
                      **{n: {k2: v2 for k2, v2 in t["verdict"].items() if k2 != "recovery"} for n, t in report["tests"].items()}}, indent=1))


if __name__ == "__main__":
    main()
