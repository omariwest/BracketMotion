"""Computed validation of gingiva geometry against the actual crowns (D6D-1R, D6D-2).

Every check is measured on geometry as reimported from disk (or, for movement,
as evaluated from the exported skin), against the protected crowns and frame
manifest of the named case. Nothing is asserted from generator settings; the
generator's design margins are only used to report the deviation of the
measured result. Thresholds are the D6D-1R engineering targets, unchanged, as
fractions of each tooth's O->G length.

    python validate_static_gingiva.py --case 1 [--mesh path.glb]
"""
from __future__ import annotations

import argparse
import json
import struct
from pathlib import Path

import numpy as np
import trimesh
from scipy.spatial import cKDTree

from gingiva_common import (PAIRS_IN_SEGMENT, SEGMENT, case_paths, load_crowns, load_frames, sha256,
                            tooth_axes, winding_inside)

BINS = 72
TARGETS = {
    "dome_uncovered_points": 0,
    "coverage_hole_fraction_max": 0.0,
    "margin_seal_p95_fraction_OG": 0.02,
    "facial_coverage_range_fraction_OG": [0.05, 0.15],
    "biting_side_tissue_vertices": 0,
    "triangles_max": 25000,
}


def glb_json(path: Path) -> dict:
    raw = Path(path).read_bytes(); off = 12
    while off < len(raw):
        n, kind = struct.unpack_from("<II", raw, off)
        if kind == 0x4E4F534A:
            return json.loads(raw[off + 8: off + 8 + n])
        off += 8 + n
    raise ValueError("GLB has no JSON chunk")


def topology(gum: trimesh.Trimesh) -> dict:
    edges = gum.edges_sorted
    _, counts = np.unique(edges, axis=0, return_counts=True)
    t = {
        "triangles": int(len(gum.faces)), "watertight": bool(gum.is_watertight),
        "bodies": int(len(gum.split(only_watertight=False))),
        "boundary_edges": int((counts == 1).sum()), "non_manifold_edges": int((counts > 2).sum()),
        "positive_volume": bool(gum.volume > 0),
    }
    t["passed"] = bool(t["watertight"] and t["bodies"] == 1 and t["boundary_edges"] == 0
                       and t["non_manifold_edges"] == 0 and t["positive_volume"]
                       and t["triangles"] <= TARGETS["triangles_max"])
    return t


def _angle_deg(k):
    return round(float(np.degrees(-np.pi + (k + 0.5) * 2 * np.pi / BINS)), 1)


def measure(gum_V, gum_F, crowns: dict, axes: dict, design_margins=None, n_crown=15000, n_gum=250000,
            segment=SEGMENT, pairs=PAIRS_IN_SEGMENT, seed=11) -> dict:
    """Soft-tissue/crown checks on one geometric state.

    crowns: fdi -> trimesh (in the same state as the gum); axes: fdi -> tooth_axes()
    for that state. Returns the per-check dictionaries (each with 'passed').
    """
    gum = trimesh.Trimesh(gum_V, gum_F, process=False)
    checks, diag = {}, {}
    gum_samples, _ = trimesh.sample.sample_surface_even(gum, n_gum, seed=3)
    gtree = cKDTree(gum_samples)
    teeth, per_tooth = {}, {}
    for fdi in segment:
        A = axes[fdi]
        O, u, f, m, h, c = A["O"], A["u"], A["f"], A["m"], A["h"], A["c"]
        S, _ = trimesh.sample.sample_surface_even(crowns[fdi], n_crown, seed=seed)
        S = np.asarray(S)
        ts = (S - O) @ u
        phi = np.arctan2((S - c) @ m, (S - c) @ f)
        bins = ((phi + np.pi) / (2 * np.pi) * BINS).astype(int) % BINS
        cov = winding_inside(gum_V, gum_F, S)
        ext = np.full(BINS, -np.inf); np.maximum.at(ext, bins, ts)
        t_m = np.full(BINS, np.inf); np.minimum.at(t_m, bins[cov], ts[cov])
        teeth[fdi] = dict(A, S=S, tree=cKDTree(S))
        dome = ts >= ext[bins] - 0.03 * h
        dome_uncovered = dome & ~cov
        # D6D-1R definition: margin = lowest covered sample in the 5-degree bin. On steep
        # papilla flanks the margin climbs more than 0.02 O->G within one bin, so samples
        # just below the local margin were misread as holes. Kept for comparison.
        above_b = ts > t_m[bins] + 0.02 * h
        holes_b = above_b & ~cov
        # D6D-2 definition (same 0.02 O->G tolerance, same zero target): margin = lowest
        # covered sample within +/-1.25 degrees of each sample's own angle.
        fine = ((phi + np.pi) / (2 * np.pi) * 1440).astype(int) % 1440   # 0.25-degree bins
        t_f = np.full(1440, np.inf); np.minimum.at(t_f, fine[cov], ts[cov])
        t_loc = np.min(np.stack([np.roll(t_f, s) for s in range(-5, 6)]), axis=0)[fine]
        above = ts > t_loc + 0.02 * h
        holes = above & ~cov
        hole_frac = float(holes.sum() / max(above.sum(), 1))
        hole_frac_b = float(holes_b.sum() / max(above_b.sum(), 1))
        ring = []
        for k in range(BINS):
            sel = bins == k
            if np.isfinite(t_m[k]):
                j = np.argmin(np.abs(ts[sel] - t_m[k]))
                ring.append(S[sel][j])
        ring = np.array(ring)
        seal = gtree.query(ring)[0] / h if len(ring) else np.array([np.inf])
        fac_bins = [k for k in range(BINS) if abs(-np.pi + (k + 0.5) * 2 * np.pi / BINS) <= np.radians(20)]
        fac_cov = [(ext[k] - t_m[k]) / h for k in fac_bins if np.isfinite(t_m[k])]
        row = {
            "dome_points": int(dome.sum()), "dome_uncovered": int(dome_uncovered.sum()),
            "coverage_hole_fraction": round(hole_frac, 5),
            "coverage_hole_fraction_binned_5deg": round(hole_frac_b, 5),
            "coverage_hole_samples": int(holes.sum()), "coverage_hole_samples_binned_5deg": int(holes_b.sum()),
            "margin_seal_median_OG": round(float(np.median(seal)), 4),
            "margin_seal_p95_OG": round(float(np.percentile(seal, 95)), 4),
            "facial_coverage_median_OG": round(float(np.median(fac_cov)), 4) if fac_cov else None,
            "facial_coverage_min_max_OG": [round(float(min(fac_cov)), 4), round(float(max(fac_cov)), 4)] if fac_cov else None,
        }
        if design_margins is not None:
            dm = design_margins[fdi]
            design_t = np.interp(-np.pi + (np.arange(BINS) + 0.5) * 2 * np.pi / BINS,
                                 np.array(dm["phis"]), np.array(dm["t"]), period=2 * np.pi)
            dev = np.abs(t_m - design_t)[np.isfinite(t_m)] / h
            row["margin_vs_design_median_OG"] = round(float(np.median(dev)), 4)
            row["margin_vs_design_p95_OG"] = round(float(np.percentile(dev, 95)), 4)
        per_tooth[fdi] = row
        teeth[fdi]["t_m"] = t_m
        if holes.any() or dome_uncovered.any() or holes_b.any():
            bad = holes | dome_uncovered | holes_b
            diag[f"uncovered_{fdi}"] = [{"angle_from_facial_deg": round(float(np.degrees(phi[i])), 1),
                                         "t_OG": round(float(ts[i] / h), 3),
                                         "bin_margin_t_OG": round(float(t_m[bins[i]] / h), 3),
                                         "local_margin_t_OG": round(float(t_loc[i] / h), 3),
                                         "hole_local": bool(holes[i]), "hole_binned_5deg": bool(holes_b[i]),
                                         "dome": bool(dome[i])} for i in np.nonzero(bad)[0][:25]]

    checks["dome_concealment"] = {
        "per_tooth": {f: {"dome_points": v["dome_points"], "uncovered": v["dome_uncovered"]} for f, v in per_tooth.items()},
        "passed": all(v["dome_uncovered"] <= TARGETS["dome_uncovered_points"] for v in per_tooth.values()),
    }
    checks["coverage_continuity"] = {
        "description": "crown surface more than 0.02 O->G gingival of the local measured margin (lowest covered "
                       "sample within +/-1.25 deg) that is not covered (gaps or holes); target 0",
        "method_change_from_d6d_1r": "D6D-1R took the margin per 5-degree bin, which counts samples just below a "
                                     "steep papilla-flank margin as holes; that value is still reported as "
                                     "binned_5deg for comparison. Tolerance and target are unchanged.",
        "per_tooth": {f: v["coverage_hole_fraction"] for f, v in per_tooth.items()},
        "hole_samples_per_tooth": {f: v["coverage_hole_samples"] for f, v in per_tooth.items()},
        "binned_5deg_hole_samples_per_tooth": {f: v["coverage_hole_samples_binned_5deg"] for f, v in per_tooth.items()},
        "passed": all(v["coverage_hole_fraction"] <= TARGETS["coverage_hole_fraction_max"] for v in per_tooth.values()),
    }
    checks["margin_seal_and_alignment"] = {
        "description": "distance from the measured crown margin ring to the gingiva surface",
        "per_tooth": {f: {"median_OG": v["margin_seal_median_OG"], "p95_OG": v["margin_seal_p95_OG"]} for f, v in per_tooth.items()},
        "passed": all(v["margin_seal_p95_OG"] <= TARGETS["margin_seal_p95_fraction_OG"] for v in per_tooth.values()),
    }
    lo, hi = TARGETS["facial_coverage_range_fraction_OG"]
    checks["facial_coverage"] = {
        "per_tooth": {f: {"median_OG": v["facial_coverage_median_OG"], "min_max_OG": v["facial_coverage_min_max_OG"]} for f, v in per_tooth.items()},
        "passed": all(v["facial_coverage_median_OG"] is not None and lo <= v["facial_coverage_median_OG"] <= hi for v in per_tooth.values()),
    }
    if design_margins is not None:
        checks["margin_vs_design"] = {
            "informative": True,
            "per_tooth": {f: {"median_OG": v["margin_vs_design_median_OG"], "p95_OG": v["margin_vs_design_p95_OG"]} for f, v in per_tooth.items()},
        }

    # ---- tissue on the biting side of a margin -----------------------------------------
    GV = np.asarray(gum_V)
    best_d = np.full(len(GV), np.inf); best_f = np.empty(len(GV), object)
    for fdi in segment:
        d, _ = teeth[fdi]["tree"].query(GV)
        closer = d < best_d
        best_d[closer] = d[closer]; best_f[closer] = fdi
    # A vertex is visible tissue only if it lies outside EVERY crown. (D6D-1R tested only the
    # nearest crown, so tissue buried inside a neighbouring crown at a tight contact was
    # counted as outside.)
    outside = np.ones(len(GV), bool)
    for fdi in segment:
        lo_b, hi_b = crowns[fdi].bounds
        cand = np.nonzero(np.all((GV > lo_b - 1e-6) & (GV < hi_b + 1e-6), axis=1))[0]
        if len(cand):
            outside[cand] &= ~winding_inside(crowns[fdi].vertices, crowns[fdi].faces, GV[cand])
    overhang, overhang_by_tooth = 0, {}
    for fdi in segment:
        T = teeth[fdi]; h = T["h"]
        sel = np.nonzero((best_f == fdi) & outside & (best_d < 0.25 * h))[0]
        p = GV[sel]
        ts = (p - T["O"]) @ T["u"]
        phi = np.arctan2((p - T["c"]) @ T["m"], (p - T["c"]) @ T["f"])
        bins = ((phi + np.pi) / (2 * np.pi) * BINS).astype(int) % BINS
        t_m = T["t_m"]
        bad = ts < t_m[bins] - 0.03 * h
        inter = 0
        for other in segment:
            if other != fdi and bad.any():
                dn, _ = teeth[other]["tree"].query(p[bad])
                inter = max(inter, int((dn < 0.25 * teeth[other]["h"]).sum()))
        worst = float(((t_m[bins] - ts)[bad]).max() / h) if bad.any() else 0.0
        overhang_by_tooth[fdi] = {"vertices": int(bad.sum()), "interproximal": inter,
                                  "worst_incisal_of_margin_OG": round(worst, 4)}
        overhang += int(bad.sum())
        if bad.any():
            diag[f"biting_side_{fdi}"] = [{"angle_from_facial_deg": round(float(np.degrees(phi[i])), 1),
                                           "t_OG": round(float(ts[i] / h), 3),
                                           "below_margin_OG": round(float((t_m[bins[i]] - ts[i]) / h), 3),
                                           "dist_to_crown_OG": round(float(best_d[sel][i] / h), 3)}
                                          for i in np.nonzero(bad)[0][:30]]
    checks["no_tissue_on_biting_side"] = {
        "description": "gingiva vertices outside all crowns, within 0.25 O->G of a crown, lying more than 0.03 O->G incisal of that crown's measured margin",
        "method_change_from_d6d_1r": "containment is now tested against every segment crown, not only the nearest one; "
                                     "thresholds unchanged",
        "per_tooth": overhang_by_tooth, "total": overhang,
        "passed": overhang <= TARGETS["biting_side_tissue_vertices"],
    }

    # ---- papilla tips between contact and cervical line ---------------------------------
    tips, ok_tips = {}, True
    for a, b in pairs:
        A, B = teeth[a], teeth[b]
        h = 0.5 * (A["h"] + B["h"])
        d, j = B["tree"].query(A["S"])
        zone = d <= d.min() + 0.02 * h
        contact = 0.5 * (A["S"][zone].mean(axis=0) + B["S"][j[zone]].mean(axis=0))
        i = int(np.argmin(d))
        u = A["u"] + B["u"]; u /= np.linalg.norm(u)
        da, _ = A["tree"].query(GV); db, _ = B["tree"].query(GV)
        emb = outside & (np.abs(da - db) < 0.12 * h) & (da < 0.35 * h) & (db < 0.35 * h)
        s = (GV - contact) @ u
        s_g = (0.5 * (A["G"] + B["G"]) - contact) @ u
        if emb.any():
            s_tip = float(s[emb].min())
            ok = (-0.02 * h <= s_tip <= s_g)
        else:
            s_tip, ok = None, False
        ok_tips &= ok
        tips[f"{a}-{b}"] = {
            "contact_gap": round(float(d[i]), 4), "contact_gap_OG": round(float(d[i] / h), 4),
            "tip_above_contact_OG": None if s_tip is None else round(s_tip / h, 4),
            "cervical_line_above_contact_OG": round(float(s_g / h), 4),
            "between_contact_and_cervical_line": bool(ok),
        }
    checks["papilla_tips"] = {
        "description": "incisal-most papilla vertex lies between the contact point (tolerance 0.02 O->G) and the cervical line",
        "per_embrasure": tips, "passed": bool(ok_tips),
    }
    return checks, diag


def load_gum(path: Path):
    scene = trimesh.load(path, force="scene", process=False)
    gum = scene.to_geometry()
    gum.merge_vertices()
    return gum


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--case", default="1", choices=("0", "1"))
    ap.add_argument("--mesh", default=None, help="validate this mesh instead of the exported GLB (diagnostics)")
    args = ap.parse_args()
    paths = case_paths(args.case)
    params = json.loads((paths["work"] / "gingiva-params.json").read_text())
    frames = load_frames(args.case)
    crowns = load_crowns(args.case, SEGMENT)
    axes = {f: tooth_axes(frames[f], np.asarray(crowns[f].vertices)) for f in SEGMENT}
    mesh_path = Path(args.mesh) if args.mesh else paths["gum_glb"]
    gum = load_gum(mesh_path)
    report = {"schema": "bracketmotion-d6d-2-static-validation-v1", "case": args.case,
              "validated_file": str(mesh_path.relative_to(paths["out"].parents[3])) if mesh_path.is_relative_to(paths["out"].parents[3]) else str(mesh_path),
              "targets": TARGETS, "checks": {},
              "inside_test": "exact generalised winding number (libigl; hierarchical evaluation with exact recomputation "
                             "of every query within 0.35 of the threshold)",
              "crown_samples_per_tooth": 15000}
    report["checks"]["export_topology"] = topology(gum)
    report["checks"]["export_topology"]["generator_fragments_discarded"] = params["removed_components"]
    if args.mesh is None:
        gltf = glb_json(mesh_path)
        extras = next((n.get("extras", {}) for n in gltf["nodes"] if "mesh" in n), {})
        scene_report = json.loads((paths["work"] / "scene-report.json").read_text())
        orient = scene_report["orientation"]
        report["checks"]["anatomical_orientation"] = {
            "per_tooth": orient,
            "passed": all(v["long_axis_dot_blender_up"] >= 0.9 and v["facial_dot_blender_front"] >= 0.4
                          and v["G_to_crown_surface"] <= 0.5 for v in orient.values()),
        }
        b = {
            "glb_extras_case": extras.get("bm_case"),
            "glb_extras_crown_sha256_matches": extras.get("bm_crown_glb_sha256") == sha256(paths["crown_glb"]),
            "glb_extras_frames_sha256_matches": extras.get("bm_frames_sha256") == sha256(paths["frames"]),
            "illustrative_flag": extras.get("bm_illustrative_soft_tissue_only") is True,
            "clinical_approval_false": extras.get("bm_clinical_approval") is False,
            "units": extras.get("bm_units"),
        }
        b["passed"] = bool(b["glb_extras_case"] == args.case and b["glb_extras_crown_sha256_matches"]
                           and b["glb_extras_frames_sha256_matches"] and b["illustrative_flag"]
                           and b["clinical_approval_false"])
        report["checks"]["binding"] = b
    checks, diag = measure(gum.vertices, gum.faces, crowns, axes, design_margins=params["margins"])
    report["checks"].update(checks)
    report["diagnostics"] = diag
    report["overall_passed"] = all(v.get("passed", True) for v in report["checks"].values())
    report["note"] = ("Engineering targets for an illustrative prototype; passing them is not visual or clinical "
                      "approval. Units are unverified; tolerances are fractions of each tooth's O->G length.")
    name = "validation-report.json" if args.mesh is None else "diagnostic-validation.json"
    dest = paths["out"] / name if args.mesh is None else paths["work"] / name
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(json.dumps(report, indent=2) + "\n")
    summary = {k: v.get("passed") for k, v in report["checks"].items()}
    print(json.dumps({"overall_passed": report["overall_passed"], "checks": summary}, indent=2))
    for k, v in diag.items():
        print(k, len(v), v[:6])


if __name__ == "__main__":
    main()
