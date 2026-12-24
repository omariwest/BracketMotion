"""D6D-1R computed validation of the exported static gingiva GLB.

Every check is measured on the exported GLB as reimported from disk, against
the protected case 1 crowns and frame manifest. Nothing is asserted from
generator settings; the generator's design margins are only used to report the
deviation of the measured result. Thresholds are engineering targets for an
illustrative prototype and are fractions of each tooth's O->G length.
"""
from __future__ import annotations

import hashlib
import json
import struct
from pathlib import Path

import numpy as np
import trimesh
from scipy.spatial import cKDTree

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT / "reconstruction/outputs/d6d-1r-static-gingiva"
WORK = OUT / "_work"
GUM = OUT / "case1.gingiva-13-23.glb"
CROWN_GLB = ROOT / "public/appliance-preview/case1.glb"
FRAMES = ROOT / "public/appliance-preview/case1.appliance-frames.json"
SEGMENT = ("13", "12", "11", "21", "22", "23")
PAIRS = (("13", "12"), ("12", "11"), ("11", "21"), ("21", "22"), ("22", "23"))
NODE = {"13": "upper-right-canine", "12": "upper-right-lateral-incisor", "11": "upper-right-central-incisor",
        "21": "upper-left-central-incisor", "22": "upper-left-lateral-incisor", "23": "upper-left-canine"}
BINS = 72

TARGETS = {
    "dome_uncovered_points": 0,
    "coverage_hole_fraction_max": 0.0,
    "margin_seal_p95_fraction_OG": 0.02,
    "facial_coverage_range_fraction_OG": [0.05, 0.15],
    "biting_side_tissue_vertices": 0,
    "triangles_max": 25000,
}


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def glb_json(path: Path) -> dict:
    raw = path.read_bytes(); off = 12
    while off < len(raw):
        n, kind = struct.unpack_from("<II", raw, off)
        if kind == 0x4E4F534A:
            return json.loads(raw[off + 8: off + 8 + n])
        off += 8 + n
    raise ValueError("GLB has no JSON chunk")


def winding_inside(mesh: trimesh.Trimesh, pts: np.ndarray) -> np.ndarray:
    """Generalised winding number (exact for closed meshes), chunked."""
    tri = mesh.triangles
    out = np.empty(len(pts), bool)
    for s in range(0, len(pts), 48):
        p = pts[s:s + 48]
        a = tri[None, :, 0, :] - p[:, None, :]
        b = tri[None, :, 1, :] - p[:, None, :]
        c = tri[None, :, 2, :] - p[:, None, :]
        la, lb, lc = (np.linalg.norm(v, axis=2) for v in (a, b, c))
        det = np.einsum("ijk,ijk->ij", a, np.cross(b, c))
        den = (la * lb * lc + np.einsum("ijk,ijk->ij", a, b) * lc
               + np.einsum("ijk,ijk->ij", b, c) * la + np.einsum("ijk,ijk->ij", c, a) * lb)
        w = np.arctan2(det, den).sum(axis=1) / (2 * np.pi)
        out[s:s + 48] = w > 0.5
    return out


def inside_gum(mesh, centroids_tree, pts, reach):
    """Exact winding number for every point within `reach` of the tissue surface.

    A crown point farther than `reach` from every tissue face cannot be under the
    tissue (cover over the crowns is far thinner than `reach`), so it is outside.
    The nearest-face-normal sign is deliberately not used: next to the tissue's
    internal socket faces inside the crowns it gives false 'covered' results.
    """
    d, _ = centroids_tree.query(pts)
    inside = np.zeros(len(pts), bool)
    near = d < reach
    if near.any():
        inside[near] = winding_inside(mesh, pts[near])
    return inside, d


def main():
    report = {"schema": "bracketmotion-d6d-1r-validation-v1", "targets": TARGETS, "checks": {}}
    frames = {t["fdi"]: t["frame"] for t in json.loads(FRAMES.read_text())["teeth"]}
    params = json.loads((WORK / "gingiva-params.json").read_text())
    scene_report = json.loads((WORK / "scene-report.json").read_text())

    # ---- reimport the exported gingiva -----------------------------------------------
    gltf = glb_json(GUM)
    extras = next((n.get("extras", {}) for n in gltf["nodes"] if "mesh" in n), {})
    scene = trimesh.load(GUM, force="scene", process=False)
    gum = scene.to_geometry()
    gum.merge_vertices()
    edges = gum.edges_sorted
    _, counts = np.unique(edges, axis=0, return_counts=True)
    report["checks"]["export_topology"] = {
        "triangles": int(len(gum.faces)), "watertight": bool(gum.is_watertight),
        "bodies": int(len(gum.split(only_watertight=False))),
        "boundary_edges": int((counts == 1).sum()), "non_manifold_edges": int((counts > 2).sum()),
        "positive_volume": bool(gum.volume > 0),
        "generator_fragments_discarded": params["removed_components"],
    }
    t = report["checks"]["export_topology"]
    t["passed"] = bool(t["watertight"] and t["bodies"] == 1 and t["boundary_edges"] == 0
                       and t["non_manifold_edges"] == 0 and t["positive_volume"]
                       and t["triangles"] <= TARGETS["triangles_max"])

    orient = scene_report["orientation"]
    report["checks"]["anatomical_orientation"] = {
        "per_tooth": orient,
        "passed": all(v["long_axis_dot_blender_up"] >= 0.9 and v["facial_dot_blender_front"] >= 0.4
                      and v["G_to_crown_surface"] <= 0.5 for v in orient.values()),
    }
    report["checks"]["binding"] = {
        "glb_extras_crown_sha256_matches": extras.get("bm_crown_glb_sha256") == sha256(CROWN_GLB),
        "glb_extras_frames_sha256_matches": extras.get("bm_frames_sha256") == sha256(FRAMES),
        "illustrative_flag": extras.get("bm_illustrative_soft_tissue_only") is True,
        "clinical_approval_false": extras.get("bm_clinical_approval") is False,
        "units": extras.get("bm_units"),
    }
    b = report["checks"]["binding"]
    b["passed"] = bool(b["glb_extras_crown_sha256_matches"] and b["glb_extras_frames_sha256_matches"]
                       and b["illustrative_flag"] and b["clinical_approval_false"])

    # ---- crowns ----------------------------------------------------------------------
    crowns_scene = trimesh.load(CROWN_GLB, force="scene")
    crowns = {}
    for node in crowns_scene.graph.nodes_geometry:
        tf, name = crowns_scene.graph[node]
        fdi = next((f for f, n in NODE.items() if n == node), None)
        if fdi:
            m = crowns_scene.geometry[name].copy(); m.apply_transform(tf); crowns[fdi] = m

    ctree = cKDTree(gum.triangles_center)
    report["inside_test"] = {"method": "exact generalised winding number for crown samples within 0.5 O->G "
                                       "of the tissue surface; farther samples are uncovered",
                             "crown_samples_per_tooth": 15000}
    gum_samples, _ = trimesh.sample.sample_surface_even(gum, 250000, seed=3)
    gtree = cKDTree(gum_samples)
    teeth = {}
    per_tooth = {}
    for fdi in SEGMENT:
        fr = frames[fdi]
        O, G = np.array(fr["O"]), np.array(fr["G"])
        u = np.array(fr["long_axis"]); u /= np.linalg.norm(u)
        f = np.array(fr["facial"]); f -= f.dot(u) * u; f /= np.linalg.norm(f)
        m = np.cross(u, f); h = float(np.linalg.norm(G - O))
        V = np.asarray(crowns[fdi].vertices); tv = (V - O) @ u
        c = V[(tv > 0.78 * h) & (tv < 0.95 * h)].mean(axis=0)
        S, _ = trimesh.sample.sample_surface_even(crowns[fdi], 15000, seed=11)
        S = np.asarray(S)
        ts = (S - O) @ u
        phi = np.arctan2((S - c) @ m, (S - c) @ f)
        bins = ((phi + np.pi) / (2 * np.pi) * BINS).astype(int) % BINS
        cov, _d = inside_gum(gum, ctree, S, reach=0.5 * h)
        ext = np.full(BINS, -np.inf); np.maximum.at(ext, bins, ts)
        t_m = np.full(BINS, np.inf); np.minimum.at(t_m, bins[cov], ts[cov])
        teeth[fdi] = dict(O=O, u=u, f=f, m=m, h=h, c=c, S=S, tree=cKDTree(S), normals=None)
        # dome: the artificial closing cap of the crown
        dome = ts >= ext[bins] - 0.03 * h
        dome_uncovered = int((dome & ~cov).sum())
        # continuity above the measured margin
        above = ts > t_m[bins] + 0.02 * h
        holes = above & ~cov
        hole_frac = float(holes.sum() / max(above.sum(), 1))
        # margin ring: crown points at the covered/uncovered boundary in each bin
        ring = []
        for k in range(BINS):
            sel = bins == k
            if np.isfinite(t_m[k]):
                j = np.argmin(np.abs(ts[sel] - t_m[k]))
                ring.append(S[sel][j])
        ring = np.array(ring)
        seal = gtree.query(ring)[0] / h
        # facial coverage: bins within +/-20 degrees of the facial direction
        fac_bins = [k for k in range(BINS) if abs(-np.pi + (k + 0.5) * 2 * np.pi / BINS) <= np.radians(20)]
        fac_cov = [(ext[k] - t_m[k]) / h for k in fac_bins if np.isfinite(t_m[k])]
        designed = params["margins"][fdi]
        design_t = np.interp(-np.pi + (np.arange(BINS) + 0.5) * 2 * np.pi / BINS,
                             np.array(designed["phis"]), np.array(designed["t"]), period=2 * np.pi)
        dev = np.abs(t_m - design_t)[np.isfinite(t_m)] / h
        per_tooth[fdi] = {
            "dome_points": int(dome.sum()), "dome_uncovered": dome_uncovered,
            "coverage_hole_fraction": round(hole_frac, 5),
            "margin_seal_median_OG": round(float(np.median(seal)), 4),
            "margin_seal_p95_OG": round(float(np.percentile(seal, 95)), 4),
            "facial_coverage_median_OG": round(float(np.median(fac_cov)), 4) if fac_cov else None,
            "facial_coverage_min_max_OG": [round(float(min(fac_cov)), 4), round(float(max(fac_cov)), 4)] if fac_cov else None,
            "margin_vs_design_median_OG": round(float(np.median(dev)), 4),
            "margin_vs_design_p95_OG": round(float(np.percentile(dev, 95)), 4),
            "_t_m": t_m, "_ext": ext,
        }

    def strip(d):
        return {k: v for k, v in d.items() if not k.startswith("_")}

    report["checks"]["dome_concealment"] = {
        "per_tooth": {f: {"dome_points": v["dome_points"], "uncovered": v["dome_uncovered"]} for f, v in per_tooth.items()},
        "passed": all(v["dome_uncovered"] <= TARGETS["dome_uncovered_points"] for v in per_tooth.values()),
    }
    report["checks"]["coverage_continuity"] = {
        "description": "crown surface gingival of the measured margin that is not covered (gaps or holes)",
        "per_tooth": {f: v["coverage_hole_fraction"] for f, v in per_tooth.items()},
        "passed": all(v["coverage_hole_fraction"] <= TARGETS["coverage_hole_fraction_max"] for v in per_tooth.values()),
    }
    report["checks"]["margin_seal_and_alignment"] = {
        "description": "distance from the measured crown margin ring to the reimported gingiva surface",
        "per_tooth": {f: {"median_OG": v["margin_seal_median_OG"], "p95_OG": v["margin_seal_p95_OG"]} for f, v in per_tooth.items()},
        "passed": all(v["margin_seal_p95_OG"] <= TARGETS["margin_seal_p95_fraction_OG"] for v in per_tooth.values()),
    }
    lo, hi = TARGETS["facial_coverage_range_fraction_OG"]
    report["checks"]["facial_coverage"] = {
        "per_tooth": {f: {"median_OG": v["facial_coverage_median_OG"], "min_max_OG": v["facial_coverage_min_max_OG"]} for f, v in per_tooth.items()},
        "passed": all(v["facial_coverage_median_OG"] is not None and lo <= v["facial_coverage_median_OG"] <= hi for v in per_tooth.values()),
    }
    report["checks"]["margin_vs_design"] = {
        "informative": True,
        "per_tooth": {f: {"median_OG": v["margin_vs_design_median_OG"], "p95_OG": v["margin_vs_design_p95_OG"]} for f, v in per_tooth.items()},
    }

    # ---- tissue on the biting side of a margin ---------------------------------------------
    GV = np.asarray(gum.vertices)
    best_d = np.full(len(GV), np.inf); best_f = np.empty(len(GV), object)
    for fdi in SEGMENT:
        d, _ = teeth[fdi]["tree"].query(GV)
        closer = d < best_d
        best_d[closer] = d[closer]; best_f[closer] = fdi
    # crown containment: exact winding number near the crown, nearest-face sign beyond it
    outside = np.ones(len(GV), bool)
    for fdi in SEGMENT:
        T = teeth[fdi]
        cand = np.nonzero(best_f == fdi)[0]
        near = cand[best_d[cand] < 0.08 * T["h"]]
        far = cand[best_d[cand] >= 0.08 * T["h"]]
        if len(near):
            outside[near] = ~winding_inside(crowns[fdi], GV[near])
        if len(far):
            # beyond the narrow band, the nearest crown sample's outward offset decides
            mc = crowns[fdi]
            _cd, ci = cKDTree(mc.triangles_center).query(GV[far])
            outside[far] = np.einsum("ij,ij->i", GV[far] - mc.triangles_center[ci], mc.face_normals[ci]) > 0
    overhang = 0
    overhang_by_tooth = {}
    for fdi in SEGMENT:
        T = teeth[fdi]; h = T["h"]
        sel = np.nonzero((best_f == fdi) & outside & (best_d < 0.25 * h))[0]
        p = GV[sel]
        ts = (p - T["O"]) @ T["u"]
        phi = np.arctan2((p - T["c"]) @ T["m"], (p - T["c"]) @ T["f"])
        bins = ((phi + np.pi) / (2 * np.pi) * BINS).astype(int) % BINS
        t_m = per_tooth[fdi]["_t_m"]
        bad = ts < t_m[bins] - 0.03 * h
        # diagnostic only: an offender also within 0.25 O->G of a neighbouring crown sits
        # in an embrasure (papilla not hugging this crown) rather than on a facial/palatal face
        inter = 0
        for other in SEGMENT:
            if other != fdi and bad.any():
                dn, _ = teeth[other]["tree"].query(p[bad])
                inter = max(inter, int((dn < 0.25 * teeth[other]["h"]).sum()))
        worst = float(((t_m[bins] - ts)[bad]).max() / h) if bad.any() else 0.0
        overhang_by_tooth[fdi] = {"vertices": int(bad.sum()), "interproximal": inter,
                                  "worst_incisal_of_margin_OG": round(worst, 4)}
        overhang += int(bad.sum())
    report["checks"]["no_tissue_on_biting_side"] = {
        "description": "gingiva vertices outside the crowns, within 0.25 O->G of a crown, lying more than 0.03 O->G incisal of that crown's measured margin",
        "per_tooth": overhang_by_tooth, "total": overhang,
        "passed": overhang <= TARGETS["biting_side_tissue_vertices"],
    }

    # ---- papilla tips between contact and cervical line -------------------------------------
    tips = {}
    ok_tips = True
    for a, b in PAIRS:
        A, B = teeth[a], teeth[b]
        h = 0.5 * (A["h"] + B["h"])
        d, j = B["tree"].query(A["S"])
        # contact: centroid of the contact zone (samples within 0.02 O->G of the closest
        # approach), which is stable where a single closest pair is not
        zone = d <= d.min() + 0.02 * h
        contact = 0.5 * (A["S"][zone].mean(axis=0) + B["S"][j[zone]].mean(axis=0))
        i = int(np.argmin(d))
        u = A["u"] + B["u"]; u /= np.linalg.norm(u)
        da, _ = A["tree"].query(GV); db, _ = B["tree"].query(GV)
        emb = outside & (np.abs(da - db) < 0.12 * h) & (da < 0.35 * h) & (db < 0.35 * h)
        s = (GV - contact) @ u
        s_g = ((np.array(frames[a]["G"]) + np.array(frames[b]["G"])) / 2 - contact) @ u
        if emb.any():
            s_tip = float(s[emb].min())
            ok = (-0.02 * h <= s_tip <= s_g)
        else:
            s_tip, ok = None, False
        ok_tips &= ok
        tips[f"{a}-{b}"] = {
            "contact_gap": round(float(d[i]), 4),
            "tip_above_contact_OG": None if s_tip is None else round(s_tip / h, 4),
            "cervical_line_above_contact_OG": round(float(s_g / h), 4),
            "between_contact_and_cervical_line": bool(ok),
        }
    report["checks"]["papilla_tips"] = {
        "description": "incisal-most papilla vertex lies between the contact point (tolerance 0.02 O->G) and the cervical line",
        "per_embrasure": tips, "passed": bool(ok_tips),
    }

    report["overall_passed"] = all(v.get("passed", True) for v in report["checks"].values())
    report["note"] = ("Engineering targets for an illustrative prototype; passing them is not visual or clinical "
                      "approval. Units are unverified; tolerances are fractions of each tooth's O->G length.")
    (OUT / "d6d-1r-validation-report.json").write_text(json.dumps(report, indent=2) + "\n")
    summary = {k: v.get("passed") for k, v in report["checks"].items()}
    print(json.dumps({"overall_passed": report["overall_passed"], "checks": summary}, indent=2))


if __name__ == "__main__":
    main()
