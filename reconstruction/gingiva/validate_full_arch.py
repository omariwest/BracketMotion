"""D6D-3 computed validation of a full-arch gingiva against the actual crowns and appliances.

    python validate_full_arch.py --case 1 --arch upper [--mesh path.glb]

Every check is measured on the exported GLB as read back from disk. The soft-tissue
checks are the D6D-2 `measure()` (validate_static_gingiva.py), unchanged, run over all
14 teeth and 13 embrasures of the arch with the D6D-1R/D6D-2 thresholds (fractions of
each tooth's own O->G). Added for the full arch:

* topology with a per-arch triangle budget (the 25k D6D-2 budget covered 6 teeth);
* opposing-arch penetration: tissue inside the opposing crowns and tissue of the two
  arches interpenetrating (the arches are modelled in occlusion);
* appliance clearance: surface samples of the approved brackets/tubes and archwire,
  as placed by the viewer's own placement (appliance_placement.mjs), that lie inside
  the tissue volume;
* asset size of the GLB.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import trimesh
from scipy.spatial import cKDTree

from arch_common import ARCH_TEETH, case_paths, family, load_crowns, load_frames, pairs, sha256
from gingiva_common import tooth_axes, winding_inside
from validate_static_gingiva import TARGETS as STATIC_TARGETS
from validate_static_gingiva import glb_json, load_gum, measure

BUDGET = {"upper": 80000, "lower": 64000}
TARGETS = dict(STATIC_TARGETS, triangles_max=BUDGET, opposing_crown_penetration_vertices=0,
               inter_arch_tissue_overlap_samples=0, appliance_samples_inside_tissue=0,
               archwire_samples_inside_tissue=0, glb_bytes_max=4_000_000)


def topology(gum, arch):
    _, counts = np.unique(gum.edges_sorted, axis=0, return_counts=True)
    t = {"triangles": int(len(gum.faces)), "vertices": int(len(gum.vertices)), "watertight": bool(gum.is_watertight),
         "bodies": int(len(gum.split(only_watertight=False))), "boundary_edges": int((counts == 1).sum()),
         "non_manifold_edges": int((counts > 2).sum()), "positive_volume": bool(gum.volume > 0),
         "triangle_budget": BUDGET[arch]}
    t["passed"] = bool(t["watertight"] and t["bodies"] == 1 and t["boundary_edges"] == 0
                       and t["non_manifold_edges"] == 0 and t["positive_volume"] and t["triangles"] <= BUDGET[arch])
    return t


def inside_count(gum, pts):
    lo, hi = gum.bounds
    cand = np.nonzero(np.all((pts > lo) & (pts < hi), axis=1))[0]
    ins = np.zeros(len(pts), bool)
    if len(cand):
        ins[cand] = winding_inside(gum.vertices, gum.faces, pts[cand])
    return ins


def appliance_clearance(case, arch, gum):
    p = case_paths(case)["work"]
    place = json.loads((p / "appliance-placement.json").read_text())
    scene = trimesh.load(p / f"appliances-{arch}.glb", force="scene", process=False)
    gs, _ = trimesh.sample.sample_surface_even(gum, 300000, seed=5)
    gtree = cKDTree(gs)
    rows, total, wire = {}, 0, None
    for node in scene.graph.nodes_geometry:
        T, gname = scene.graph[node]
        m = scene.geometry[gname].copy(); m.apply_transform(T)
        S, _ = trimesh.sample.sample_surface_even(m, 20000 if node.startswith("archwire") else 4000, seed=1)
        S = np.asarray(S)
        ins = inside_count(gum, S)
        d = gtree.query(S)[0]
        row = {"samples": int(len(S)), "inside_tissue": int(ins.sum()),
               "min_distance_to_tissue_surface": round(float(d.min()), 4) if not ins.any() else 0.0}
        if node.startswith("archwire"):
            wire = row
        else:
            rows[node.split("_")[1]] = row
            total += int(ins.sum())
    return {"placement_source": "appliance_placement.mjs (read-only mirror of src/ClinicalViewer.tsx)",
            "clinical_viewer_sha256": place["clinical_viewer_sha256"],
            "appliances": rows, "appliance_samples_inside_tissue": total, "archwire": wire,
            "passed": bool(total == 0 and wire["inside_tissue"] == 0)}


def strict_json(obj, path="", missing=None):
    """D6D-3R1: strict JSON. Non-finite floats (a 5-degree bin with no covered sample has no margin,
    D6D-3 wrote Infinity) become null and their paths are listed as unavailable measurements."""
    if missing is None:
        missing = []
    if isinstance(obj, dict):
        return {k: strict_json(v, f"{path}/{k}", missing)[0] for k, v in obj.items()}, missing
    if isinstance(obj, (list, tuple)):
        return [strict_json(v, f"{path}/{i}", missing)[0] for i, v in enumerate(obj)], missing
    if isinstance(obj, (float, np.floating)):
        if not np.isfinite(obj):
            missing.append(path)
            return None, missing
        return float(obj), missing
    if isinstance(obj, (np.integer,)):
        return int(obj), missing
    if isinstance(obj, np.bool_):
        return bool(obj), missing
    return obj, missing


def margin_ring(gum_V, gum_F, crown, A, n_crown=15000, seed=11):
    """The margin ring exactly as measure() builds it (same samples, bins and selection)."""
    from validate_static_gingiva import BINS
    S, _ = trimesh.sample.sample_surface_even(crown, n_crown, seed=seed)
    S = np.asarray(S)
    ts = (S - A["O"]) @ A["u"]
    phi = np.arctan2((S - A["c"]) @ A["m"], (S - A["c"]) @ A["f"])
    bins = ((phi + np.pi) / (2 * np.pi) * BINS).astype(int) % BINS
    cov = winding_inside(gum_V, gum_F, S)
    t_m = np.full(BINS, np.inf); np.minimum.at(t_m, bins[cov], ts[cov])
    ring = []
    for k in range(BINS):
        sel = bins == k
        if np.isfinite(t_m[k]):
            j = np.argmin(np.abs(ts[sel] - t_m[k])); ring.append(S[sel][j])
    return np.array(ring), int(np.isfinite(t_m).sum())


def seal_exact(gum, crowns, axes, ids, threshold):
    """Replacement evidence for margin_seal_and_alignment (same ring, same threshold).

    measure() takes the distance from each ring point to the nearest of 250k samples on the gum
    surface. On a full arch with palate and base the mean sample spacing is ~0.16 units, i.e.
    0.026-0.041 of a molar's O->G: larger than the 0.02 threshold itself, so the sampled value
    carries a resolution floor that is not a gap. Here the distance is the exact point-to-triangle
    distance to the same mesh (libigl), for the identical ring points.
    """
    import igl
    V, F = np.asarray(gum.vertices, float), np.asarray(gum.faces, np.int64)
    spacing = float(np.sqrt(gum.area / 250000))
    rows = {}
    for f in ids:
        ring, nb = margin_ring(V, F, crowns[f], axes[f])
        h = axes[f]["h"]
        d = np.sqrt(igl.point_mesh_squared_distance(ring, V, F)[0]) / h if len(ring) else np.array([np.inf])
        rows[f] = {"p95_OG": round(float(np.percentile(d, 95)), 4), "median_OG": round(float(np.median(d)), 4),
                   "max_OG": round(float(d.max()), 4), "bins_with_margin": nb,
                   "sampled_metric_spacing_OG": round(spacing / h, 4)}
    return {"replaces": "margin_seal_and_alignment",
            "why": "the original nearest-sample distance has a sampling floor (mean spacing of 250k samples on the "
                   "full-arch surface) of 0.02-0.04 O->G at posterior teeth, at or above the threshold",
            "method": "exact point-to-triangle distance (libigl) from the identical margin-ring points",
            "threshold_p95_OG": threshold, "mean_sample_spacing_units": round(spacing, 4), "per_tooth": rows,
            "passed": all(r["p95_OG"] <= threshold for r in rows.values())}


def classify_biting_side(gum, crowns, axes, ids, checks, diag):
    """Replacement evidence for no_tissue_on_biting_side at open embrasures.

    The D6D-2 check assumes tight contacts: a gingiva vertex near a crown that lies more than
    0.03 O->G occlusal of that crown's measured margin in its 5-degree bin counts as tissue on the
    biting side. In an open embrasure (contact gap > 0.05 O->G) the interdental papilla/col stands
    free in the gap; its nearest crown's bin margin is the lowest covered sample on the proximal
    surface, so the free papilla is counted although it is on no crown. A flagged vertex is
    classified 'open-embrasure interdental' only if ALL hold: it lies between the two adjacent crowns
    (the directions to their nearest surface points differ by more than 100 deg), both crowns are
    within 0.35 O->G, the pair's contact gap exceeds 0.05 O->G, and it is not occlusal of the contact
    point (s >= -0.02 O->G along the pair axis). Every other flagged vertex stays a genuine defect.
    """
    from validate_static_gingiva import BINS
    GV = np.asarray(gum.vertices)
    trees = {f: cKDTree(np.asarray(trimesh.sample.sample_surface_even(crowns[f], 15000, seed=11)[0])) for f in ids}
    from arch_common import pairs as arch_pairs
    contacts = {}
    for a, b in [p for p in arch_pairs("upper" if ids[0][0] in "12" else "lower") if p[0] in ids and p[1] in ids]:
        Sa = trees[a].data
        d, j = trees[b].query(Sa)
        i = int(np.argmin(d))
        u = axes[a]["u"] + axes[b]["u"]; u /= np.linalg.norm(u)
        contacts[(a, b)] = dict(contact=(Sa[i] + trees[b].data[j[i]]) / 2, gap=float(d[i]),
                                h=0.5 * (axes[a]["h"] + axes[b]["h"]), u=u)
    per = {}
    genuine_total = 0
    # recompute the flagged vertices with the same rule as measure()
    best_d = np.full(len(GV), np.inf); best_f = np.empty(len(GV), object)
    for f in ids:
        d, _ = trees[f].query(GV); closer = d < best_d; best_d[closer] = d[closer]; best_f[closer] = f
    outside = np.ones(len(GV), bool)
    for f in ids:
        lo_b, hi_b = crowns[f].bounds
        cand = np.nonzero(np.all((GV > lo_b - 1e-6) & (GV < hi_b + 1e-6), axis=1))[0]
        if len(cand):
            outside[cand] &= ~winding_inside(crowns[f].vertices, crowns[f].faces, GV[cand])
    for f in ids:
        A = axes[f]; h = A["h"]
        S = trees[f].data
        ts_c = (S - A["O"]) @ A["u"]
        phc = np.arctan2((S - A["c"]) @ A["m"], (S - A["c"]) @ A["f"])
        bc = ((phc + np.pi) / (2 * np.pi) * BINS).astype(int) % BINS
        cov = winding_inside(gum.vertices, gum.faces, S)
        t_m = np.full(BINS, np.inf); np.minimum.at(t_m, bc[cov], ts_c[cov])
        sel = np.nonzero((best_f == f) & outside & (best_d < 0.25 * h))[0]
        p = GV[sel]
        ts = (p - A["O"]) @ A["u"]
        phi = np.arctan2((p - A["c"]) @ A["m"], (p - A["c"]) @ A["f"])
        bins = ((phi + np.pi) / (2 * np.pi) * BINS).astype(int) % BINS
        bad = np.nonzero(ts < t_m[bins] - 0.03 * h)[0]
        inter = np.zeros(len(bad), bool)
        for (a, b), cinfo in contacts.items():
            if f not in (a, b) or cinfo["gap"] <= 0.05 * cinfo["h"]:
                continue
            o = b if f == a else a
            q = p[bad]
            da, ia = trees[f].query(q); db, ib = trees[o].query(q)
            va = trees[f].data[ia] - q; vb = trees[o].data[ib] - q
            cosang = np.einsum("ij,ij->i", va, vb) / np.maximum(np.linalg.norm(va, axis=1) * np.linalg.norm(vb, axis=1), 1e-12)
            s = (q - cinfo["contact"]) @ cinfo["u"]
            inter |= ((cosang < np.cos(np.radians(100))) & (da < 0.35 * axes[f]["h"]) & (db < 0.35 * axes[o]["h"])
                      & (s >= -0.02 * cinfo["h"]))
        per[f] = {"flagged": int(len(bad)), "open_embrasure_interdental": int(inter.sum()), "genuine": int((~inter).sum())}
        genuine_total += int((~inter).sum())
    return {"replaces": "no_tissue_on_biting_side",
            "why": "the D6D-2 rule counts free-standing interdental tissue in open embrasures (no contact) as tissue "
                   "on a crown's biting side",
            "classification_rule": "open-embrasure interdental = between the two adjacent crowns (directions to their "
                                   "nearest surface points > 100 deg apart), both within 0.35 O->G, contact gap > 0.05 "
                                   "O->G, not occlusal of the contact point (-0.02 O->G); all other flagged vertices are "
                                   "genuine",
            "contact_gaps_OG": {f"{a}-{b}": round(c["gap"] / c["h"], 4) for (a, b), c in contacts.items()},
            "per_tooth": per, "genuine_total": genuine_total,
            "original_total": int(checks["no_tissue_on_biting_side"]["total"]),
            "passed": genuine_total == 0}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--case", default="1", choices=("0", "1"))
    ap.add_argument("--arch", default="upper", choices=("upper", "lower"))
    ap.add_argument("--mesh", default=None)
    ap.add_argument("--tag", default="rest")
    ap.add_argument("--skip-appliances", action="store_true")
    ap.add_argument("--report", default=None)
    a = ap.parse_args()
    paths = case_paths(a.case, a.arch)
    ids = ARCH_TEETH[a.arch]
    other = "lower" if a.arch == "upper" else "upper"
    params = json.loads((paths["work_arch"] / a.tag / "gingiva-params.json").read_text())
    frames = load_frames(a.case)
    pose = params.get("pose")
    crowns = load_crowns(a.case, ids + ARCH_TEETH[other])
    if pose:
        from arch_common import apply_pose
        crowns, frames = apply_pose(crowns, frames, {k: np.array(v) for k, v in pose.items()})
    axes = {f: tooth_axes(frames[f], np.asarray(crowns[f].vertices)) for f in ids}
    mesh_path = Path(a.mesh) if a.mesh else paths["gum_glb"]
    gum = load_gum(mesh_path)
    rep = {"schema": "bracketmotion-d6d-3-full-arch-validation-v1", "case": a.case, "arch": a.arch,
           "validated_file": mesh_path.name, "glb_bytes": mesh_path.stat().st_size, "targets": TARGETS, "checks": {},
           "inside_test": "exact generalised winding number (libigl)", "pose": pose}
    rep["checks"]["export_topology"] = topology(gum, a.arch)
    rep["checks"]["export_topology"]["generator_fragments_discarded"] = params["removed_components"]
    rep["checks"]["asset_size"] = {"glb_bytes": rep["glb_bytes"], "passed": rep["glb_bytes"] <= TARGETS["glb_bytes_max"]}
    if a.mesh is None:
        gl = glb_json(mesh_path)
        ex = next((n.get("extras", {}) for n in gl["nodes"] if "mesh" in n), {})
        b = {"case": ex.get("bm_case"), "arch": ex.get("bm_arch"), "arch_fdi": ex.get("bm_arch_fdi"),
             "crown_sha256_matches": ex.get("bm_crown_glb_sha256") == sha256(paths["crown_glb"]),
             "frames_sha256_matches": ex.get("bm_frames_sha256") == sha256(paths["frames"]),
             "generator_params_sha256_matches": ex.get("bm_generator_params_sha256") == params["params_sha256"],
             "illustrative_flag": ex.get("bm_illustrative_soft_tissue_only") is True,
             "not_biological_prediction": ex.get("bm_not_biological_prediction") is True,
             "clinical_approval_false": ex.get("bm_clinical_approval") is False}
        b["passed"] = bool(b["case"] == a.case and b["arch"] == a.arch and b["arch_fdi"] == ",".join(ids)
                           and b["crown_sha256_matches"] and b["frames_sha256_matches"]
                           and b["generator_params_sha256_matches"] and b["illustrative_flag"]
                           and b["clinical_approval_false"])
        rep["checks"]["binding"] = b
        sr = json.loads((case_paths(a.case)["work"] / "scene-report.json").read_text())
        orient = {f: sr["orientation"][f] for f in ids}
        rep["checks"]["anatomical_orientation"] = {
            "per_tooth": orient,
            "passed": all(v["long_axis_dot_arch_gingival"] >= 0.6 and v["facial_dot_radial_outward"] >= 0.3
                          and v["G_to_crown_surface"] <= 0.5 for v in orient.values()),
            "note": "upper axes point up and lower axes down in Blender after import; facial points away from the "
                    "arch centre. 0.6 rather than D6D-2's 0.9 because some posterior frame axes lean up to ~42 deg "
                    "(frames unverified); the import mapping itself is the same as D6D-2."}
        # GLB orientation: tissue lies gingival of the crowns (upper above, lower below in glTF Y)
        cy = np.mean([axes[f]["c"][1] for f in ids]); gy = float(np.median(gum.vertices[:, 1]))
        rep["checks"]["glb_orientation"] = {"tissue_median_y": round(gy, 3), "cervical_centroid_mean_y": round(float(cy), 3),
                                            "passed": bool((gy > cy) if a.arch == "upper" else (gy < cy))}
    # tissue presence: a tooth with no covered crown samples cannot be measured by measure()
    # (it would fail on an empty margin); it is reported as a failure and measured teeth continue
    presence = {}
    for f in ids:
        Sc, _ = trimesh.sample.sample_surface_even(crowns[f], 3000, seed=3)
        presence[f] = int(winding_inside(gum.vertices, gum.faces, np.asarray(Sc)).sum())
    measured = [f for f in ids if presence[f] > 0]
    rep["checks"]["tissue_presence"] = {"covered_crown_samples_of_3000": presence,
                                        "teeth_without_tissue": [f for f in ids if presence[f] == 0],
                                        "passed": len(measured) == len(ids)}
    mpairs = [p for p in pairs(a.arch) if p[0] in measured and p[1] in measured]
    checks, diag = measure(gum.vertices, gum.faces, {f: crowns[f] for f in measured}, axes,
                           design_margins=params["margins"], segment=measured, pairs=mpairs)
    rep["checks"].update(checks)
    # per-family summary (thresholds unchanged)
    fam = {}
    for f in measured:
        fam.setdefault(family(f), []).append(f)
    rep["family_summary"] = {k: {"teeth": v,
                                 "facial_coverage_median_OG": [checks["facial_coverage"]["per_tooth"][f]["median_OG"] for f in v],
                                 "margin_seal_p95_OG": [checks["margin_seal_and_alignment"]["per_tooth"][f]["p95_OG"] for f in v]}
                             for k, v in fam.items()}
    # opposing arch
    GV = np.asarray(gum.vertices)
    pen = {}
    for f in ARCH_TEETH[other]:
        lo, hi = crowns[f].bounds
        c = np.nonzero(np.all((GV > lo) & (GV < hi), axis=1))[0]
        k = int(winding_inside(crowns[f].vertices, crowns[f].faces, GV[c]).sum()) if len(c) else 0
        if k:
            pen[f] = k
    other_glb = case_paths(a.case, other)["gum_glb"] if a.mesh is None else None
    overlap = None
    if other_glb is not None and other_glb.exists() and not pose:
        og = load_gum(other_glb)
        S, _ = trimesh.sample.sample_surface_even(gum, 100000, seed=9)
        overlap = int(inside_count(og, np.asarray(S)).sum())
    rep["checks"]["opposing_arch"] = {
        "tissue_vertices_inside_opposing_crowns": pen, "total": int(sum(pen.values())),
        "tissue_surface_samples_inside_opposing_gingiva": overlap,
        "passed": bool(sum(pen.values()) == 0 and (overlap in (0, None)))}
    if not a.skip_appliances and not pose:
        rep["checks"]["appliance_clearance"] = appliance_clearance(a.case, a.arch, gum)
    rep["diagnostics"] = diag
    rep["overall_passed"] = all(v.get("passed", True) for v in rep["checks"].values())
    # D6D-3R1: replacement evidence for measurements shown to be inappropriate in a specific situation.
    # The original checks, thresholds and results above are unchanged and decide overall_passed.
    gum_m = trimesh.Trimesh(gum.vertices, gum.faces, process=False)
    mc = {f: crowns[f] for f in measured}
    rep["replacement_evidence"] = {
        "seal_exact": seal_exact(gum_m, mc, axes, measured, TARGETS["margin_seal_p95_fraction_OG"]),
        "biting_side_classified": classify_biting_side(gum_m, mc, axes, measured, checks, diag),
    }
    substituted = dict((k, v["passed"]) for k, v in rep["checks"].items() if "passed" in v)
    for ev in rep["replacement_evidence"].values():
        substituted[ev["replaces"]] = ev["passed"]
    rep["overall_passed_with_replacements"] = all(substituted.values())
    rep["replacement_policy"] = ("overall_passed uses only the original checks. overall_passed_with_replacements "
                                 "substitutes each listed replacement for the check it names; the original result "
                                 "of that check is kept above. Thresholds are unchanged.")
    rep["note"] = ("Engineering targets for an illustrative prototype; passing them is not visual or clinical approval. "
                   "Units are unverified; tolerances are fractions of each tooth's O->G length.")
    dest = Path(a.report) if a.report else (paths["out"] / f"validation-{a.arch}.json" if a.mesh is None
                                            else paths["work_arch"] / a.tag / "diagnostic-validation.json")
    dest.parent.mkdir(parents=True, exist_ok=True)
    rep, missing = strict_json(rep)
    rep["unavailable_measurements"] = {
        "paths": missing,
        "meaning": "null = not measurable (e.g. a 5-degree bin of a crown with no covered sample has no margin height)"}
    dest.write_text(json.dumps(rep, indent=1, allow_nan=False) + "\n")
    print(json.dumps({"overall_passed": rep["overall_passed"],
                      "overall_passed_with_replacements": rep["overall_passed_with_replacements"],
                      **{k: v.get("passed") for k, v in rep["checks"].items()},
                      **{"R:" + k: v["passed"] for k, v in rep["replacement_evidence"].items()}}, indent=1))
    for k, v in diag.items():
        print(k, len(v), v[:2])
    for k in ("coverage_continuity", "margin_seal_and_alignment", "facial_coverage", "no_tissue_on_biting_side", "papilla_tips"):
        if not checks[k]["passed"]:
            print(k, json.dumps(checks[k].get("per_tooth", checks[k].get("per_embrasure")))[:1500])


if __name__ == "__main__":
    main()
