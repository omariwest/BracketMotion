"""D6D-3: full-arch crown-conforming gingiva (upper FDI 17-27, lower 37-47).

Extends the accepted D6D-2 volumetric generator (build_static_volume.py) from the
six anterior teeth to a complete arch, generated directly from each case's own
crowns and frames (``--case 0|1 --arch upper|lower``):

* collar, margin cone, rolled free margin, papilla wedge and rounded tip, recessed
  alveolus, mucogingival line and mucosal relief: the D6D-2 constructions, now for
  every tooth and every embrasure of the arch;
* tooth-family rules (incisor / canine / premolar / molar) where anatomy differs:
  zenith shift, papilla tip height, root size, eminence, tuberosity (upper) and
  retromolar pad (lower) behind the last molar;
* upper: palate vault over the whole horseshoe with incisive papilla, palatal rugae
  and a faint midpalatal raphe; flat, rounded model base above the vault;
* lower: lingual alveolar surfaces only: an open horseshoe, no mandibular "palate";
* one transverse posterior trim behind the last molars, rounded.

Scales. Heights relative to a crown use that tooth's own O->G length h (as in
D6D-2 and the validators). Tissue thicknesses use S = (h + H)/2, where H is the
mean O->G of the arch's six anterior teeth (D6D-2's h_mean). Molar O->G is about
half an incisor's, so scaling tissue thickness by h alone would make posterior
tissue implausibly thin; for anterior teeth S ~ h, which keeps the accepted D6D-2
anterior construction. Global quantities (voxel, base, palate) use H.

Field evaluation is narrow-band: the field is evaluated on a coarse lattice, then
exactly at every fine voxel whose interpolated value lies within BAND fine voxels
of the surface (a bound larger than the field's slope times the interpolation
error); elsewhere only the sign is kept. This keeps memory within reach on a 16 GB
machine and does not change the marching-cubes surface.

    python build_full_arch.py --case 1 --arch upper [--voxel 0.015] [--pose pose.json --tag name]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import time
from pathlib import Path

import numpy as np
import trimesh
from scipy.interpolate import CubicSpline
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes

from arch_common import ANTERIOR_REF, ARCH_TEETH, apply_pose, case_paths, family, load_crowns, load_frames, pairs, sha256

P = {
    "voxel_fraction_of_H": 0.015,
    "narrow_band_voxels": 14,
    "coarse_stride": 3,
    # ---- margin (fractions of the tooth's own h) -------------------------------------
    "facial_zenith_tau": 0.94,
    "facial_cover_range": [0.06, 0.10],
    # D6D-3R1: posterior crowns end in wide flat cervical caps (no cervical constriction in the
    # reconstruction); 0.06-0.10 of a molar's short O->G left ~0.35 units of tissue on the crown and
    # the crown read as perched on the tissue. Posterior cover moves into the upper half of the
    # unchanged validation range [0.05, 0.15]; incisors and canines keep the D6D-2 values.
    "facial_cover_range_by_family": {"incisor": [0.06, 0.10], "canine": [0.06, 0.10],
                                     "premolar": [0.08, 0.12], "molar": [0.10, 0.135]},
    "zenith_distal_shift_deg": {"incisor_central": 9, "incisor_lateral": 3, "canine": 8, "premolar": 3, "molar": 0},
    "dome_clearance": 0.05,
    "palatal_margin_drop": 0.06,
    "distal_end_margin_drop": 0.04,      # last molar: margin on its distal surface (no papilla)
    "papilla_tip_above_contact": 0.07,
    # interdental papilla height decreases posteriorly (broader, lower interproximal crest/col)
    "papilla_tip_max_height": {"incisor": 0.50, "canine": 0.45, "premolar": 0.40, "molar": 0.33},
    "scallop_exponent": 1.75,
    # ---- collar / free margin (S) --------------------------------------------------------
    "collar_edge_thickness": 0.035,
    "collar_full_thickness": 0.10,
    "collar_ramp": 0.30,                 # h
    "free_groove_height": 0.15,          # h
    "free_groove_depth": 0.007,
    "free_groove_width": 0.035,
    # ---- papilla (thickness offsets in S of the pair; heights in h of the pair) ----------------
    "papilla_facial_offset": 0.05,
    "papilla_palatal_offset": 0.07,
    "papilla_bulge": 0.095,
    "papilla_tip_rounding": 0.06,
    "papilla_tip_exponent": 1.5,
    "papilla_tip_halfwidth": 0.06,
    "papilla_apical_limit": 0.18,
    "papilla_apical_draw_in": 0.6,
    "papilla_edge_round": 0.06,
    "papilla_chord_floor": 0.2,          # D6D-3R1: min fraction of the wedge's facial/palatal extent at the contact
    "septum_lateral": 0.45,              # D6D-3R1 interdental septum: half-width (fraction of E)
    "septum_inset": 0.02,                # facial / palatal inset from the wedge's cervical extent (s units)
    "septum_depth_h": 0.9,               # apical extent below the cervical line (h)
    "septum_recede": 0.35,               # facial / palatal recession at full depth (h), quadratic
    "k_septum": 0.35,                    # H, smooth union with the alveolus
    "cone_free_facial_h": 0.35,          # D6D-3R1: cone-free zone beyond the papilla wedge, facial (h)
    "cone_free_palatal_h": 0.20,         # and palatal / lingual (h)
    "margin_cone_slope": 0.5,
    "margin_cone_offset": 0.045,         # local h (blended tooth O->G)
    "margin_cone_cap": 0.22,             # local h: cone height limit (reached ~0.5 h from the crown)
    "cut_fade_start_H": 0.45,            # margin constraint fades out beyond this distance from all crowns
    "cut_fade_width_H": 0.35,
    # ---- alveolus (S unless noted) ------------------------------------------------------------
    "alveolus_taper_depth": 0.16,
    "alveolus_taper_height": 0.50,       # h
    "root_scale": {"incisor": 0.84, "canine": 0.98, "premolar": 0.90, "molar": 0.88},
    "root_length_H": {"incisor": 1.55, "canine": 1.9, "premolar": 1.55, "molar": 1.45},
    "root_taper": 0.5,
    "root_palatal_tilt": 0.22,
    # frames are unverified and some lower molar axes lean ~40 deg; the alveolar process is
    # modelled halfway between the tooth axis and the arch's gingival direction
    "root_axis_to_arch_vertical": 0.5,
    "root_cover_facial": {"incisor": 0.05, "canine": 0.05, "premolar": 0.08, "molar": 0.10},
    "root_cover_palatal": 0.20,
    "eminence_amplitude_H": {"incisor": 0.035, "canine": 0.065, "premolar": 0.04, "molar": 0.03},
    "eminence_width": 0.55,              # x cervical mesiodistal half-width a_m
    # continuous alveolar ridge: half-width = k_a * cervical facial half-width a_f + k_s * S
    # buccal half-width narrower than the cervical width so root and canine eminences stand
    # proud of the ridge (a ridge as wide as the crowns gave a flat buccal wall); lingual unchanged
    # D6D-3R1: buccal half-widths raised (canine 0.56/0.05, premolar 0.80/0.10, molar 0.90/0.14 in D6D-3): the
    # continuous ridge now carries the buccal contour between the root / neck bodies (facial pits, and the
    # canine-premolar step where a premolar body stood proud of the canine tissue)
    "ridge_half_width": {"incisor": [0.64, 0.05], "canine": [0.72, 0.08], "premolar": [0.92, 0.12], "molar": [1.04, 0.16]},
    "ridge_half_width_lingual": {"incisor": [0.80, 0.05], "canine": [0.78, 0.05], "premolar": [0.95, 0.10], "molar": [1.00, 0.14]},
    "ridge_crest_below_G": 0.10,         # h, apical of the gingival landmark (recessed under the collar)
    # D6D-3R1: posterior crest deeper; the crown-derived footprint skirt forms the cervical emergence
    # there, and a ridge crest near the margin level formed a flat shelf beside the crowns
    "ridge_crest_below_G_by_family": {"incisor": 0.10, "canine": 0.10, "premolar": 0.30, "molar": 0.45},
    "ridge_round": 0.25,
    "ridge_end_beyond_H": 0.45,          # ridge ends this far beyond the last cervical centroid
    "tuberosity_radii_H": [0.40, 0.40, 0.36],      # distal, bucco-lingual, vertical
    # D6D-3R2: smaller, more central retromolar pad (R1 0.42/0.32/0.30 with a 0.10 H lingual shift stood
    # lingually of the end molar as part of a tall lingual column)
    "retromolar_pad_radii_H": [0.36, 0.28, 0.26],
    # D6D-3R1: the alveolar ridge ends in a rounded heel (quarter ellipsoid in plan and elevation)
    # instead of a vertical end face: beyond end_start past the last cervical centroid the
    # cross-section narrows and the crest descends towards the base over end_length
    "lower_base_parallel_to_cervical_plane": True,
    "pad_column_flare": 0.25,
    "pad_column_flare_distal": 1.50,     # distal side of the pad column: a long slope the heel envelope then rounds
    "heel_envelope_start_H": -0.05,      # lower: from the end tooth's distal extreme (no flat shelf)
    # D6D-3R2 lower: R1 (1.15 H, exponent 2.2: a long flat-topped block) shortened and rounder, so the
    # retromolar region descends from the end molar's distal margin as a gradual mound; upper unchanged
    "heel_envelope_length_H": {"upper": 0.75, "lower": 0.85},
    "heel_envelope_exponent": {"upper": 2.2, "lower": 1.6},
    # profile: superellipse (R1; vertical tangent at its end, i.e. a vertical end wall down to the base) or
    # D6D-3R2 power: top x (1 - (1 - floor) x^p), flat at the crown, a finite end slope down to floor x top
    # at the envelope end, then the gentle continuation; the trim leaves a short edge
    "heel_envelope_profile": {"upper": "superellipse", "lower": "power"},
    "heel_envelope_floor": 0.30,
    "heel_envelope_top_above_G_h": 0.0,  # envelope top (at its start) relative to the end tooth's distal margin
    # ridge end per arch (D6D-3R2 lower: narrows and descends from the distal extreme over 1.1 H instead of
    # from 0.25 H beyond it over 2.0 H, which carried the full molar width far behind the crown)
    "ridge_end_start_H": {"upper": 0.25, "lower": 0.0},           # beyond the end tooth's distal extreme
    "ridge_end_length_H": {"upper": 2.00, "lower": 1.10},
    "ridge_end_drop_H": {"upper": 0.20, "lower": 0.30},
    "ridge_end_narrow": {"upper": 0.45, "lower": 0.45},
    "posterior_pad_offset_H": 0.05,                 # beyond the last crown's distal extreme
    "posterior_pad_lingual_shift_H": {"upper": 0.10, "lower": 0.03},
    # D6D-3R1: per arch. Upper: one transverse border behind the tuberosities (model trimming).
    # Lower: the side trims lie behind the rounded heel, so they no longer cut a vertical face.
    "posterior_trim_beyond_H": {"upper": 0.62, "lower": 1.00},
    # ---- mucosa (H) ---------------------------------------------------------------------------
    "mucosa_relief_amplitude": 0.012,
    "mucosa_relief_spacing": 0.42,
    "mucosa_relief_start_above_margin": 0.30,
    "mucosa_relief_seed": 20261225,
    "mgj_height_above_cervical_line": 0.34,
    "mgj_depth": 0.005,
    "mgj_width": 0.07,
    # ---- palate (upper; H) --------------------------------------------------------------------
    "palate_rise": 0.80,
    "palate_lambda": 0.55,
    "palate_band": 0.30,
    "palate_min_base_thickness": 0.28,
    "palate_smoothing_H": 0.30,
    "incisive_papilla": [0.20, 0.0, 0.18],
    "incisive_papilla_behind_margin": 0.45,
    "incisive_papilla_proud": 0.07,
    "rugae_radius": 0.065,
    "rugae_proud": 0.06,
    "rugae": [[0.58, 0.75, 0.30], [0.78, 0.90, 0.40], [0.98, 0.80, 0.45]],
    "raphe_proud": 0.012,
    "raphe_width": 0.10,
    # ---- base and blending (H) -----------------------------------------------------------------
    "base_height_above_G": 0.82,
    # the facial alveolar mucosa curves inward toward the vestibule fold near the base, so the
    # model ends in a rounded rim instead of a vertical wall
    "vestibule_draw": 0.12,
    "vestibule_start": 0.45,             # normalised height above the cervical line where it begins
    "vestibule_width": 0.55,
    "k_collar_papilla": 0.10,
    "k_alveolus": 0.40,
    "k_palate": 0.38,
    "k_pad": 0.30,
    "margin_round": 0.05,
    "trim_round": 0.10,
    "posterior_trim_round": 0.12,
    "blend_sigma": 0.22,                 # h
    "own_margin_gate": 0.15,             # h: a tooth's own margin applies within this of the nearest crown
    "own_margin_softmax": 0.01,          # H
    "bound_H": 0.9,
    "triangle_budget": {"upper": 80000, "lower": 64000},
    "local_region_margin_H": 1.3,        # local regeneration: box around moved teeth and their neighbours
    # ---- D6D-3R1: tissue frame for strongly inclined (posterior) teeth --------------------------
    # The margin ring stays on the crown (tooth frame); the tissue beyond it (cut, cone, collar
    # ramp, alveolar recess) is measured along an axis tilted from the crown axis towards the arch
    # vertical. With the crown axis itself (D6D-3) a lower molar leaning 35-43 deg extrapolated its
    # margin as a 40-deg plane: tissue climbed buccally (block, horn) and fell away lingually
    # (unsupported lingual neck, uncovered dome at 37/47). Teeth leaning less than tilt_lo keep
    # their own axis, so the accepted anterior construction is unchanged.
    "tissue_axis_tilt_deg": [10.0, 30.0],   # smoothstep range of the crown axis tilt from vertical
    "tissue_axis_to_vertical": 0.85,        # fraction of the way to the arch vertical at full tilt
    # molars only: on lingually tipped premolars (case 0 45, 28 deg) the near-vertical tissue axis let
    # the lingual tissue cover the crown far past its designed margin (self-review of the final run)
    "tissue_frame_families": ["molar"],
    # alveolar body under posterior crowns widens apically (buccal shelf / lingual alveolus):
    # half-width grows by flare x depth below the crest (a vertical wall made crowns look perched)
    "ridge_flare_buccal": {"incisor": 0.0, "canine": 0.0, "premolar": 0.12, "molar": 0.22},
    "ridge_flare_lingual": {"incisor": 0.0, "canine": 0.0, "premolar": 0.04, "molar": 0.08},
    "ridge_flare_depth_H": 0.55,            # flare saturates this far below the crest
    # rounded (not flat) posterior ridge crest: the crest descends by dome x q^2 / half-width with the
    # lateral distance q from the cervical centre line, so the tissue falls away from the crown
    # instead of forming a horizontal shelf at the margin level
    "ridge_crest_dome": {"incisor": 0.0, "canine": 0.0, "premolar": 0.25, "molar": 0.35},
    # posterior pads at the gingival level (D6D-3 placed them 0.30 h above the crown's cervical
    # centroid with a 0.34 H vertical radius: a horn standing above the trimmed ridge)
    "pad_centre_beyond_G_H": 0.28,          # apical of the last tooth's G, along the arch vertical
    # neck footprint support (premolars, molars): crown-derived, so it follows the actual crown
    # whatever its frame; inflated by the collar thickness at the neck and flaring apically
    "footprint_families": ["premolar", "molar"],
    "footprint_thickness": 0.02,            # S, at the most occlusal neck point (the collar shapes the margin)
    "footprint_skirt_H": 0.26,              # convex skirt (lingual): widening w (1 - exp(-depth / lambda))
    "footprint_skirt_facial_H": 0.08,       # facial side
    "footprint_family_scale": {"premolar": 0.7, "molar": 1.0},
    "footprint_skirt_lambda_H": 0.30,
    "k_footprint": 0.30,                    # H, smooth union with the alveolus (fills open-embrasure pits)
    # ---- D6D-3R2: cervical (cap) frame for posterior teeth ------------------------------------------
    # The reconstructed crowns are closed meshes whose cervical end is a synthetic, nearly planar cap.
    # On premolars and molars the cap lies within 0-16 deg of the arch vertical while the (protected,
    # unchanged) frame axes lean 10-43 deg, so a margin designed along the frame axis is inclined to the
    # crown's own cervical end: it exposes one side of the cap (case 0 45 lingual) and its plane disagrees
    # with the neighbours' (lingual steps / nicks where the cut changes owner). For these families the
    # margin and cut are designed along the cap normal measured from the crown itself; the cervical line
    # is the cap rim (outermost cap sample per sector). Root / alveolar bodies keep the R1 axes.
    "cap_frame_families": ["premolar", "molar"],
    "cap_detect_dot": 0.5,                  # cap normal: mean normal of samples with n.g > this ...
    "cap_detect_band_h": 0.30,              # ... within this of the crown's apical-most extent along g
    "cap_rim_dot": 0.6,                     # rim: outermost sample per sector with n.n_cap > this
    "cap_max_tilt_deg": 25.0,               # cap normal beyond this from the arch vertical: not a cap (R1 rule)
    # cover above the rim (h) on the lingual / palatal side and at the distal end of the arch. The D6D
    # rule (dome 0.05 + palatal 0.06 above the apical-most extent) measured from the rim of a flaring
    # posterior crown raised tall lingual tissue on the short reconstructed lingual crowns.
    "cap_frame_palatal_cover": {"premolar": 0.04, "molar": 0.05},
    "cap_frame_distal_cover": 0.03,
    "cap_distal_flat_dot": 0.90,            # end tooth distal node: flat cap only (n.n_cap > 0.90, ~26 deg)
    # ---- D6D-3R2: ridge medial-axis smoothing ----------------------------------------------------------
    # The ridge's lateral coordinate is the distance to the arch curve. On the concave side of a tight bend,
    # once the offset exceeds the local radius of curvature, that distance (and the curve parameter that
    # carries crest height and half-widths) has a corner: a vertical crease in the lingual tissue (case 0
    # 43-44). Evaluated from a 2D lattice smoothed with a Gaussian; a Gaussian leaves a linear distance
    # field unchanged, so the straight and gently curved ridge is unaltered.
    "ridge_smooth_H": 0.15,
    "ridge_grid_H": 0.03,
    # ---- D6D-3R2: lingual fall-away at posterior teeth ------------------------------------------------
    # With the margin level on the cap rim, the posterior alveolar body (ridge, neck support, root cover)
    # stood up to the rim as a flat lingual ledge 0.15-0.25 H wide (in R1 the tilted margin plane cut it
    # away, and with it the lingual cap of 45). Lingually of cap-frame teeth the margin cone is steeper,
    # so the tissue falls away from the rim over a bounded depth (the cone cap); facial side unchanged.
    "cone_slope_lingual_extra": 0.6,     # added to margin_cone_slope, lingual side of cap-frame teeth
    "cone_cap_lingual_extra": 0.10,      # added to margin_cone_cap (h), same weighting
    "cone_cap_round_lingual_extra": 0.6, # added to the cap blend radius (fraction of the cap), same weighting
    "cone_free_between": [0.15, 0.40],   # posterior embrasures: distance ratio range over which the zone fades in
    # posterior embrasures (gated to between the crowns, above): palatal extension. 0.35 h was tried against the
    # dark lingual nicks at 45-46 / 46-47 (their cause was the papilla tip cut, see field()) and left a flat
    # lingual lip 0.1-0.25 H lingual of 45; the R1 value is kept.
    "cone_free_palatal_h_posterior": 0.20,
    # posterior papilla tip cut: facio-lingual half-width (h) of the column around the tip where the frame-axis
    # bound also applies (keeps the tip apical of the contact; outside it the arch-vertical bound alone)
    "tip_cut_frame_column_h": 0.30,
    # facial half of these families keeps the R1 margin, blended to the cap-frame margin between the two angles
    # from facial (arch-vertical frame): full R1 within the first, full cap frame beyond the second
    "cap_frame_facial_r1_families": ["premolar"],
    "cap_frame_facial_r1_deg": [60.0, 100.0],
    # same families: the cap-frame margin alone only in the lingual core (beyond the second angle from facial);
    # up to the first, the stricter of R1 and cap frame
    "cap_frame_lingual_core_deg": [110.0, 150.0],
    # ... and only away from the crown: no effect within the first distance (H), full beyond the second
    "cap_frame_strict_dist_H": [0.06, 0.12],
}


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b * (1 - h) + a * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def log(msg, _t0=[None]):
    if _t0[0] is None:
        _t0[0] = time.time()
    print(f"[{time.time() - _t0[0]:7.1f}s] {msg}", flush=True)


def zenith_shift(fdi):
    fam = family(fdi)
    if fam == "incisor":
        fam = "incisor_central" if fdi[1] == "1" else "incisor_lateral"
    return P["zenith_distal_shift_deg"][fam]


# ----------------------------------------------------------------------------- context
def tooth_data(meshes, frames, H, g_arch):
    teeth = {}
    for fdi, mesh in meshes.items():
        fr = frames[fdi]
        O, G = np.array(fr["O"], float), np.array(fr["G"], float)
        u = np.array(fr["long_axis"], float); u /= np.linalg.norm(u)
        f = np.array(fr["facial"], float); f -= f.dot(u) * u; f /= np.linalg.norm(f)
        m = np.cross(u, f)
        md = np.array(fr["mesiodistal"], float); md -= md.dot(u) * u; md /= np.linalg.norm(md)
        h = float(np.linalg.norm(G - O))
        V = np.asarray(mesh.vertices)
        t = (V - O) @ u
        band = V[(t > 0.78 * h) & (t < 0.95 * h)]
        c = band.mean(axis=0)
        q = band - c
        a_m = float(np.percentile(np.abs(q @ m), 95)); a_f = float(np.percentile(np.abs(q @ f), 95))
        # D6D-3R1: for strongly inclined frames the band sliced along the crown axis catches only one
        # side of the crown's cervical end (case 0 47: centroid ~0.5 H buccal of the real neck), and
        # the alveolar body built around it left the opposite side unsupported. The cervical band,
        # centroid and half-widths are taken along the tissue axis instead, blended by beta (beta = 0:
        # the D6D-3 values exactly).
        tilt = float(np.degrees(np.arccos(np.clip(u @ g_arch, -1, 1))))
        lo_t, hi_t = P["tissue_axis_tilt_deg"]
        xb = float(np.clip((tilt - lo_t) / (hi_t - lo_t), 0, 1))
        beta = P["tissue_axis_to_vertical"] * xb * xb * (3 - 2 * xb)
        if beta > 1e-6:
            uc = u + beta * (g_arch - u); uc /= np.linalg.norm(uc)
            fc = f - (f @ uc) * uc; fc /= np.linalg.norm(fc)
            mc = np.cross(uc, fc)
            tc = (V - O) @ uc
            bandc = V[(tc > tc.max() - 0.22 * h) & (tc < tc.max() - 0.05 * h)]
            cc = bandc.mean(axis=0); qc = bandc - cc
            w = beta / P["tissue_axis_to_vertical"]
            c = (1 - w) * c + w * cc
            a_m = (1 - w) * a_m + w * float(np.percentile(np.abs(qc @ mc), 95))
            a_f = (1 - w) * a_f + w * float(np.percentile(np.abs(qc @ fc), 95))
        samples, faces = trimesh.sample.sample_surface_even(mesh, 60000, seed=7)
        normals = mesh.face_normals[faces]
        # crown extent per 5 deg from dense surface samples, not vertices: where large
        # triangles span a bin (case 1, 27 facial) the vertex maximum understated the crown's
        # cervical extent and dragged the margin down the crown
        Sv = np.asarray(samples)
        ang = np.arctan2((Sv - c) @ m, (Sv - c) @ f)
        bins = ((ang + np.pi) / (2 * np.pi) * 72).astype(int) % 72
        ext = np.full(72, -np.inf); np.maximum.at(ext, bins, (Sv - O) @ u)
        for _ in range(3):
            empty = ~np.isfinite(ext)
            if empty.any():
                ext[empty] = np.maximum(np.roll(ext, 1), np.roll(ext, -1))[empty]
        ext = (np.roll(ext, 1) + 2 * ext + np.roll(ext, -1)) / 4
        S = np.asarray(samples)
        teeth[fdi] = dict(fdi=fdi, family=family(fdi), O=O, G=G, u=u, f=f, m=m, md=md, h=h, s=0.5 * (h + H), c=c,
                          a_m=a_m, a_f=a_f, S=S, N=np.asarray(normals), tree=cKDTree(S), t_ext=ext,
                          lo=S.min(0), hi=S.max(0), rmax=float(np.linalg.norm(V - c, axis=1).max()),
                          n_cap=cap_normal(S, np.asarray(normals), g_arch, h))
    return teeth


def cap_normal(S, N, g_arch, h):
    """D6D-3R2: normal of the crown's synthetic cervical cap (pointing apically), from dense samples.

    Mean normal of the samples facing apically (n.g > cap_detect_dot) within cap_detect_band_h of the
    crown's apical-most extent along the arch vertical (uniform area samples, so area-weighted). None when
    no cap is found or it leans more than cap_max_tilt_deg from the arch vertical.
    """
    tg = S @ g_arch
    sel = (N @ g_arch > P["cap_detect_dot"]) & (tg > tg.max() - P["cap_detect_band_h"] * h)
    if sel.sum() < 50:
        return None
    n = N[sel].mean(0); n /= np.linalg.norm(n)
    if np.degrees(np.arccos(np.clip(n @ g_arch, -1, 1))) > P["cap_max_tilt_deg"]:
        return None
    return n


def contact_and_tip(teeth, a, b, H):
    A, B = teeth[a], teeth[b]
    d, j = B["tree"].query(A["S"])
    i = int(np.argmin(d))
    contact = (A["S"][i] + B["S"][j[i]]) / 2
    u = A["u"] + B["u"]; u /= np.linalg.norm(u)
    h = (A["h"] + B["h"]) / 2
    s = (A["s"] + B["s"]) / 2
    cervical = (A["G"] + B["G"]) / 2
    tip = contact + u * (P["papilla_tip_above_contact"] * h)
    hmax = 0.5 * (P["papilla_tip_max_height"][A["family"]] + P["papilla_tip_max_height"][B["family"]])
    max_incisal = cervical - u * (hmax * h)
    if (tip - max_incisal) @ u < 0:
        tip = tip + u * ((max_incisal - tip) @ u)
    heights = np.linspace(-0.2 * h, 1.4 * h, 33)
    sa, sb = (A["S"] - contact) @ u, (B["S"] - contact) @ u
    gaps = []
    for z in heights:
        ia, ib = np.abs(sa - z) < 0.04 * h, np.abs(sb - z) < 0.04 * h
        gaps.append(float(cKDTree(B["S"][ib]).query(A["S"][ia])[0].min()) if ia.sum() > 20 and ib.sum() > 20 else np.nan)
    gaps = np.array(gaps); ok = np.isfinite(gaps)
    gaps = np.interp(heights, heights[ok], gaps[ok])
    e = B["c"] - A["c"]; e -= e.dot(u) * u
    E = 0.5 * float(np.linalg.norm(e)); e /= np.linalg.norm(e)
    w = np.cross(u, e)
    if w.dot(A["f"] + B["f"]) < 0:
        w = -w
    fac, pal = [], []
    for z in heights:
        fa = pa = fb = pb = np.nan
        for S, sign in ((A["S"], -1), (B["S"], 1)):
            rel = S - contact
            lat = sign * (rel @ e)
            sel = (np.abs(rel @ u - z) < 0.05 * h) & (lat > 0.12 * E) & (lat < 0.40 * E)
            if sel.sum() > 8:
                qq = rel[sel] @ w
                if sign < 0:
                    fa, pa = qq.max(), qq.min()
                else:
                    fb, pb = qq.max(), qq.min()
        fac.append(np.nanmean([fa, fb])); pal.append(np.nanmean([pa, pb]))
    fac, pal = np.array(fac), np.array(pal)
    for arr in (fac, pal):
        ok = np.isfinite(arr)
        arr[:] = np.interp(heights, heights[ok], arr[ok])
    # D6D-3R1: gingival of the contact the chords follow crown samples inside the lateral window; between
    # diverging crowns (case 0, 26-27: gap 0.75 O->G at the tip) only facial cusp samples remain there and
    # the palatal chord crossed the papilla axis, so the wedge ended below its own tip and the distance
    # cone cut a notch through the papilla. Gingival of the contact the wedge keeps at least
    # chord_floor of its facial / palatal extent at the contact.
    i0 = int(np.argmin(np.abs(heights)))
    fl_ = P["papilla_chord_floor"]
    up_ = heights > 0
    if fac[i0] > 0:
        fac[up_] = np.maximum(fac[up_], fl_ * fac[i0])
    if pal[i0] < 0:
        pal[up_] = np.minimum(pal[up_], fl_ * pal[i0])
    s_cerv = float((cervical - contact) @ u)
    return dict(a=a, b=b, contact=contact, tip=tip, u=u, h=h, s=s, gap_heights=heights, gaps=np.maximum(gaps, 0.0),
                contact_gap=float(d[i]), e=e, w=w, E=E, facial_chord=fac, palatal_chord=pal, s_cerv=s_cerv,
                s_tip=float((tip - contact) @ u),
                lo=np.minimum(A["lo"], B["lo"]) - 0.6 * H, hi=np.maximum(A["hi"], B["hi"]) + 0.6 * H)


def margin_profile(T, tips, is_end, palatal_cover=None, distal_cover=None, distal_ext=None):
    """Margin t(phi) around (c, u). palatal_cover / distal_cover (D6D-3R2, cap frame): cover above the
    crown's extent on the palatal side / at the arch's distal end, in h (default: the D6D rule,
    dome_clearance + palatal_margin_drop / + distal_end_margin_drop). distal_ext (D6D-3R2): the extent used
    for the end tooth's distal node (default: the same extent as elsewhere)."""
    h = T["h"]
    if palatal_cover is None:
        palatal_cover = P["dome_clearance"] + P["palatal_margin_drop"]
    if distal_cover is None:
        distal_cover = P["dome_clearance"] + P["distal_end_margin_drop"]
    phis = np.linspace(-np.pi, np.pi, 360, endpoint=False)
    def ext_at(phi):
        return float(np.interp(phi, np.linspace(-np.pi, np.pi, 72, endpoint=False), T["t_ext"], period=2 * np.pi))
    distal_ang = float(np.arctan2(T["md"] @ T["m"], T["md"] @ T["f"]))
    zen_phi = np.sign(distal_ang) * np.radians(zenith_shift(T["fdi"]))
    cov_lo, cov_hi = P["facial_cover_range_by_family"][T["family"]]
    zen_ext = ext_at(zen_phi)
    zen_t = zen_ext - float(np.clip(zen_ext - P["facial_zenith_tau"] * h, cov_lo * h, cov_hi * h))
    zen_t = min(zen_t, zen_ext - P["dome_clearance"] * h)
    pal_t = ext_at(np.pi) - palatal_cover * h
    nodes = [(zen_phi, zen_t, "valley"), (np.pi - 1e-6, pal_t, "valley"), (-np.pi + 1e-6, pal_t, "valley")]
    nodes += [(a, t, "tip") for a, t, _ in tips]
    if is_end:
        d_ext = ext_at(distal_ang) if distal_ext is None else float(
            np.interp(distal_ang, np.linspace(-np.pi, np.pi, 72, endpoint=False), distal_ext, period=2 * np.pi))
        nodes.append((distal_ang, d_ext - distal_cover * h, "valley"))
    nodes = sorted(nodes)
    out = np.empty_like(phis)
    for k, phi in enumerate(phis):
        val = pal_t
        for (a0, t0, k0), (a1, t1, k1) in zip(nodes, nodes[1:]):
            if a0 <= phi <= a1:
                s = (phi - a0) / max(a1 - a0, 1e-9)
                if k0 == "valley" and k1 == "tip":
                    val = t0 + (t1 - t0) * s ** P["scallop_exponent"]
                elif k0 == "tip" and k1 == "valley":
                    val = t1 + (t0 - t1) * (1 - s) ** P["scallop_exponent"]
                else:
                    val = t0 + (t1 - t0) * (0.5 - 0.5 * np.cos(np.pi * s))
                break
        out[k] = min(val, ext_at(phi) - P["dome_clearance"] * h)
    return phis, out, dict(zenith_t=zen_t, palatal_t=pal_t, distal_angle=distal_ang,
                           tips=[(float(a), float(t), o) for a, t, o in tips])


def crown_extent(S, c, O, u, f, m, N=None, u_crown=None, cap_dot=0.6):
    """Gingival-most crown extent per 5 deg around (c, u) from dense surface samples (as tooth_data).

    N given (D6D-3R1, tissue frame): the extent at the outer rim of the crown's closed cervical
    end. The reconstructed posterior crowns end in a flat cap; when the cap is not perpendicular
    to u, the gingival-most point of a sector on its high side lies on the cap's interior and a
    margin designed from it lies below the rim. Cap samples are those whose normal faces apically
    along u (n.u > 0.6) within 0.4 h of the sector's extent; per sector the outermost cap sample
    gives the rim height (sectors without cap samples keep the gingival-most extent).

    u_crown given: a cap sample must also face apically along the crown's own axis (n.u_crown >
    0.5). On a strongly tipped molar (case 1 47, 36 deg) the overhanging lingual wall faces down
    along the near-vertical tissue axis but lies parallel to the crown axis; without this test it
    was taken as cap, its outermost sample (near the lingual cusp) became the lingual margin and
    the lingual tissue climbed to cusp level.
    """
    ang = np.arctan2((S - c) @ m, (S - c) @ f)
    bins = ((ang + np.pi) / (2 * np.pi) * 72).astype(int) % 72
    t = (S - O) @ u
    ext = np.full(72, -np.inf)
    np.maximum.at(ext, bins, t)
    if N is not None:
        h_est = float(t.max() - t.min())
        rel = S - c
        r = np.linalg.norm(rel - np.outer(rel @ u, u), axis=1)
        cap = (N @ u > cap_dot) & (t > ext[bins] - 0.4 * h_est)
        if u_crown is not None:
            cap &= N @ u_crown > 0.5
        idx = np.nonzero(cap)[0]
        if len(idx):
            o = idx[np.lexsort((r[idx], bins[idx]))]          # per bin, outermost cap sample last
            last = o[np.r_[np.diff(bins[o]) != 0, True]]
            ext[bins[last]] = t[last]
    for _ in range(3):
        empty = ~np.isfinite(ext)
        if empty.any():
            ext[empty] = np.maximum(np.roll(ext, 1), np.roll(ext, -1))[empty]
    return (np.roll(ext, 1) + 2 * ext + np.roll(ext, -1)) / 4


def tissue_frame(T, emb_tips, is_end, g_arch):
    """D6D-3R1: tissue axis uc and the margin designed in the tissue frame.

    For teeth whose crown axis leans more than tilt_lo from the arch vertical, the margin
    (same family rules: zenith, cover, palatal drop, papilla tips, dome clearance) is designed
    around uc: the crown's gingival-most extent is taken along uc, so on a crown whose cervical
    end is far from perpendicular to its frame axis (case 0 47) the margin still climbs onto the
    side walls instead of following the closed cervical end. beta = 0: the tooth-frame margin.
    """
    u, f = T["u"], T["f"]
    tilt = float(np.degrees(np.arccos(np.clip(u @ g_arch, -1, 1))))
    lo, hi = P["tissue_axis_tilt_deg"]
    x = float(np.clip((tilt - lo) / (hi - lo), 0, 1))
    beta = P["tissue_axis_to_vertical"] * x * x * (3 - 2 * x)
    if T["family"] not in P["tissue_frame_families"]:
        beta = 0.0
    T["tilt_deg"], T["tissue_beta"] = tilt, beta
    # root / alveolar body axis: the R1 tissue axis, unchanged by D6D-3R2
    ur = u + beta * (g_arch - u); T["uroot"] = ur / np.linalg.norm(ur)
    # D6D-3R2: cervical (cap) frame for premolars and molars: the margin axis is the crown's own cap normal
    n_cap = T.get("n_cap")
    cap_frame = T["family"] in P["cap_frame_families"] and n_cap is not None
    T["cap_frame"] = cap_frame
    T["cap_vs_u_deg"] = float(np.degrees(np.arccos(np.clip(u @ n_cap, -1, 1)))) if n_cap is not None else None
    if cap_frame:
        uc = n_cap
    elif beta > 1e-6:
        uc = u + beta * (g_arch - u); uc /= np.linalg.norm(uc)
    else:
        T["uc"], T["fc"], T["mc"] = u, f, T["m"]
        return None
    fc = f - (f @ uc) * uc; fc /= np.linalg.norm(fc)
    mc = np.cross(uc, fc)
    mdc = T["md"] - (T["md"] @ uc) * uc; mdc /= np.linalg.norm(mdc)
    if cap_frame:
        # cap rim, with the cap identified against its own normal (a lingual wall overhanging along a
        # tilted axis is not cap); D6D-3R2 lingual / distal cover above that rim
        ext = crown_extent(T["S"], T["c"], T["O"], uc, fc, mc, N=T["N"], cap_dot=P["cap_rim_dot"])
        covers = dict(palatal_cover=P["cap_frame_palatal_cover"][T["family"]], distal_cover=P["cap_frame_distal_cover"])
        if is_end:
            # end tooth's distal surface: seal at the edge of the flat cap, below the rounded distal fillet of the
            # truncated reconstructed end molars (R1: tissue covered ~half the distal crown height)
            covers["distal_ext"] = crown_extent(T["S"], T["c"], T["O"], uc, fc, mc, N=T["N"], cap_dot=P["cap_distal_flat_dot"])
    else:
        # R1 (molars without a detected cap): cap-rim extent along the tissue axis
        ext = crown_extent(T["S"], T["c"], T["O"], uc, fc, mc, N=T["N"] if T["family"] == "molar" else None, u_crown=u)
        covers = {}
    Tc = dict(T, u=uc, f=fc, m=mc, md=mdc, t_ext=ext)
    tips_c = []
    for tip, other in emb_tips:
        v = tip - T["c"]
        tips_c.append((float(np.arctan2(v @ mc, v @ fc)), float((tip - T["O"]) @ uc), other))
    prof = margin_profile(Tc, tips_c, is_end, **covers)
    if not cap_frame:
        T["uc"], T["fc"], T["mc"] = uc, fc, mc
        return prof
    return vertical_margin(T, prof, uc, fc, mc, g_arch)


def assign_margin(T, margin, mc_):
    """Margin used by the field: the tissue-frame / cap-frame profile when tissue_frame returned one, else the
    tooth-frame profile. D6D-3R2: premolars in cap_frame_facial_r1_families also keep the R1 (tooth-frame)
    profile; field() uses it on the facial side (blended to the cap frame towards lingual). The cap frame is
    needed lingually (exposed lingual caps); facially R1 already covered the rim, while the cap-frame margin,
    carried level along the arch vertical, let the 43-44 facial papilla reach the 43 bracket (case 0)."""
    T["marginc"] = (margin[0], margin[1]) if mc_ is None else (mc_[0], mc_[1])
    T.pop("marginc_r1", None)
    if T.get("cap_frame") and T["family"] in P["cap_frame_facial_r1_families"] and T["tissue_beta"] <= 1e-6:
        T["marginc_r1"] = (margin[0], margin[1])


def vertical_margin(T, prof, uc, fc, mc, g_arch):
    """D6D-3R2: the cap-frame margin ring re-expressed as heights along the arch vertical.

    The ring (designed around the cap normal, on the crown's rim) is placed on the crown: per 5 deg the
    crown's outer radius at the designed margin height. Its points are then parametrised by angle and
    height in the arch-vertical frame. The cut extrapolates the margin level outward (the margin cone
    then slopes the tissue down) instead of along an oblique cap plane, and every posterior tooth shares
    one cut axis, so neighbouring margins do not disagree where the nearest crown changes.
    """
    phis, M, info = prof
    psi_u, Mg, Q = ring_to_vertical(T, phis, M, uc, fc, mc, g_arch)
    fg = T["f"] - (T["f"] @ g_arch) * g_arch; fg /= np.linalg.norm(fg)
    T["uc"], T["fc"], T["mc"] = g_arch.copy(), fg, np.cross(g_arch, fg)
    T["margin_ring"] = Q
    return psi_u, Mg, info


def ring_to_vertical(T, phis, M, uc, fc, mc, g_arch):
    """Margin t(phi) around (c, uc) -> ring on the crown -> (psi, height along g) in the arch-vertical frame."""
    S, c, O, h = T["S"], T["c"], T["O"], T["h"]
    rel = S - c
    t = (S - O) @ uc
    ang = np.arctan2(rel @ mc, rel @ fc)
    r = np.linalg.norm(rel - np.outer(rel @ uc, uc), axis=1)
    b = ((ang + np.pi) / (2 * np.pi) * 72).astype(int) % 72
    cen = -np.pi + (np.arange(72) + 0.5) * 2 * np.pi / 72
    Mb = np.interp(cen, phis, M, period=2 * np.pi)
    near = np.abs(t - Mb[b]) < 0.04 * h
    rad = np.full(72, -np.inf); np.maximum.at(rad, b[near], r[near])
    for _ in range(4):
        empty = ~np.isfinite(rad)
        if empty.any():
            rad[empty] = np.maximum(np.roll(rad, 1), np.roll(rad, -1))[empty]
    rad[~np.isfinite(rad)] = float(np.median(r))
    rad_phi = np.interp(phis, cen, rad, period=2 * np.pi)
    a0 = (O - c) @ uc
    Q = c + np.outer(a0 + M, uc) + rad_phi[:, None] * (np.outer(np.cos(phis), fc) + np.outer(np.sin(phis), mc))
    fg = T["f"] - (T["f"] @ g_arch) * g_arch; fg /= np.linalg.norm(fg)
    mg = np.cross(g_arch, fg)
    qr = Q - c
    psi = np.arctan2(qr @ mg, qr @ fg)
    tg = (Q - O) @ g_arch
    o = np.argsort(psi)
    psi_u = np.linspace(-np.pi, np.pi, len(phis), endpoint=False)
    Mg = np.interp(psi_u, psi[o], tg[o], period=2 * np.pi)
    return psi_u, Mg, Q


def footprint(T, g_arch, H):
    """D6D-3R1: horizontal footprint of the crown's neck (posterior teeth), as a 2D signed distance grid.

    Neck = crown samples within 0.12 h of the gingival-most extent per 5 deg around the tissue axis.
    Its convex hull, projected along the arch vertical, supports the cervical region from below
    whatever the frame inclination or rotation of the tooth.
    """
    from scipy.ndimage import distance_transform_edt
    from scipy.spatial import ConvexHull
    from skimage.measure import points_in_poly
    S, c, O, uc, fc, mc, h = T["S"], T["c"], T["O"], T["uc"], T["fc"], T["mc"], T["h"]
    ext = crown_extent(S, c, O, uc, fc, mc)
    ang = np.arctan2((S - c) @ mc, (S - c) @ fc)
    b = ((ang + np.pi) / (2 * np.pi) * 72).astype(int) % 72
    neck = S[(S - O) @ uc > ext[b] - 0.12 * h]
    e1 = np.array([1.0, 0, 0]); e1 -= (e1 @ g_arch) * g_arch; e1 /= np.linalg.norm(e1)
    e2 = np.cross(g_arch, e1)
    q = np.stack([neck @ e1, neck @ e2], -1)
    hull = q[ConvexHull(q).vertices]
    sp = 0.02 * H
    lo = q.min(0) - 0.9 * H
    n = np.ceil((q.max(0) + 0.9 * H - lo) / sp).astype(int) + 1
    G1, G2 = np.meshgrid(lo[0] + sp * np.arange(n[0]), lo[1] + sp * np.arange(n[1]), indexing="ij")
    ins = points_in_poly(np.stack([G1.ravel(), G2.ravel()], -1), hull).reshape(G1.shape)
    sdf = (distance_transform_edt(~ins) - distance_transform_edt(ins)) * sp
    return dict(e1=e1, e2=e2, lo=lo, sp=sp, sdf=sdf.astype(np.float32),
                y_top=float((neck @ g_arch).min()), y_neck=float(np.median(neck @ g_arch)))


def context_key(case, arch, pose=None):
    blob = json.dumps({"P": P, "case": case, "arch": arch,
                       "pose": {k: np.asarray(v).round(9).tolist() for k, v in sorted((pose or {}).items())}},
                      sort_keys=True)
    import inspect
    src = hashlib.sha256("".join(inspect.getsource(fn) for fn in (
        tooth_data, cap_normal, contact_and_tip, margin_profile, crown_extent, tissue_frame, vertical_margin, ring_to_vertical,
        assign_margin, footprint, build_context,
        build_ridge, ridge_raw, ridge_grid, place_pads, build_palate)).encode()
    ).hexdigest()[:16]
    return hashlib.sha256((blob + src).encode()).hexdigest()[:24]


def build_context_cached(case, arch, pose=None):
    """D6D-3R1: the context (crown sampling, contacts, margins, palate) is deterministic for a
    (case, arch, pose, parameters, generator source) tuple; cached on disk under _work/<arch>/_ctx."""
    import pickle
    d = case_paths(case, arch)["work_arch"] / "_ctx"
    d.mkdir(parents=True, exist_ok=True)
    f = d / f"ctx-{context_key(case, arch, pose)}.pkl"
    if f.exists():
        with open(f, "rb") as fh:
            return pickle.load(fh), True
    ctx = build_context(case, arch, pose)
    with open(f, "wb") as fh:
        pickle.dump(ctx, fh, protocol=pickle.HIGHEST_PROTOCOL)
    return ctx, False


def build_context(case, arch, pose=None):
    teeth_ids = ARCH_TEETH[arch]
    frames = load_frames(case)
    meshes = load_crowns(case, teeth_ids)
    meshes, frames = apply_pose(meshes, frames, pose)
    g_arch = np.array([0.0, 1.0 if arch == "upper" else -1.0, 0.0])
    H = float(np.mean([np.linalg.norm(np.array(frames[f]["G"]) - np.array(frames[f]["O"])) for f in ANTERIOR_REF[arch]]))
    teeth = tooth_data(meshes, frames, H, g_arch)
    emb = {}
    for a, b in pairs(arch):
        emb[(a, b)] = contact_and_tip(teeth, a, b, H)
    margins = {}
    for k, f in enumerate(teeth_ids):
        tips, raw = [], []
        for key, e in emb.items():
            if f in key:
                v = e["tip"] - teeth[f]["c"]
                other = key[0] if key[1] == f else key[1]
                tips.append((float(np.arctan2(v @ teeth[f]["m"], v @ teeth[f]["f"])),
                             float((e["tip"] - teeth[f]["O"]) @ teeth[f]["u"]), other))
                raw.append((e["tip"], other))
        is_end = k in (0, len(teeth_ids) - 1)
        margins[f] = margin_profile(teeth[f], tips, is_end=is_end)
        mc_ = tissue_frame(teeth[f], raw, is_end, g_arch)
        assign_margin(teeth[f], margins[f], mc_)
        if teeth[f]["family"] in P["footprint_families"]:
            teeth[f]["foot"] = footprint(teeth[f], g_arch, H)
    ctx = dict(case=case, arch=arch, teeth_ids=teeth_ids, teeth=teeth, emb=emb, margins=margins, H=H, g=g_arch,
               sgn=float(g_arch[1]), frames=frames, meshes=meshes)
    # posterior: one transverse trim behind the last molars, tuberosity / retromolar pads
    last = (teeth_ids[0], teeth_ids[-1])
    nb = sum(teeth[f]["md"] for f in last); nb[1] = 0; nb /= np.linalg.norm(nb)
    # plane perpendicular to the line joining the two distal-most crown points, so the border
    # lies equally far behind both last molars on an asymmetric arch
    dp = [teeth[f]["S"][np.argmax(teeth[f]["S"] @ nb)] for f in last]
    lat = dp[1] - dp[0]; lat[1] = 0
    nperp = np.cross(lat, np.array([0.0, 1.0, 0.0])); nperp /= np.linalg.norm(nperp)
    nb = nperp if nperp @ nb > 0 else -nperp
    ctx["n_back"] = nb
    trim_beyond = P["posterior_trim_beyond_H"][arch]
    ctx["d_back"] = max(float((teeth[f]["S"] @ nb).max()) for f in last) + trim_beyond * H
    # lower (open horseshoe): each side is trimmed behind its own last molar; the upper keeps
    # one transverse plane so the palate has a single posterior border
    sides = []
    for f in last:
        n_s = teeth[f]["md"].copy(); n_s[1] = 0; n_s /= np.linalg.norm(n_s)
        sides.append((n_s, float((teeth[f]["S"] @ n_s).max()) + trim_beyond * H))
    ctx["side_trims"] = sides
    ctx["x_mid"] = float(np.mean([teeth[f]["c"][0] for f in ANTERIOR_REF[arch]]))
    # base level along g
    Gs = np.array([teeth[f]["G"] @ g_arch for f in teeth_ids])
    ctx["base_level"] = float(Gs.max() + P["base_height_above_G"] * H)
    # model base plane: field term PTS @ base_n - base_d (> 0 beyond the base). Upper: perpendicular
    # to the arch vertical (D6D-3, unchanged; the upper cervical planes are within 1.2 deg of it).
    # D6D-3R1 lower: parallel to the plane fitted through the cervical centroids. The lower cervical
    # planes rise posteriorly by 5-8 deg in these frames; a base perpendicular to Y made the model
    # ~1.7 H tall under the last molars (tall square posterior blocks).
    ctx["base_n"], ctx["base_d"] = g_arch.copy(), ctx["base_level"]
    if arch == "lower" and P["lower_base_parallel_to_cervical_plane"]:
        cs_ = np.array([teeth[f]["c"] for f in teeth_ids])
        cc_ = cs_.mean(0)
        nrm = np.linalg.svd(cs_ - cc_)[2][2]
        nrm = nrm if nrm @ g_arch > 0 else -nrm
        ctx["base_n"] = nrm
        ctx["base_d"] = float(max(teeth[f]["G"] @ nrm for f in teeth_ids) + P["base_height_above_G"] * H)
    build_ridge(ctx)
    place_pads(ctx)
    if arch == "upper":
        build_palate(ctx)
    # mucosal relief lattice: global, so chunks agree
    ctx["noise_lo"] = np.vstack([teeth[f]["lo"] for f in teeth_ids]).min(0) - 2.0 * H
    rng = np.random.default_rng(P["mucosa_relief_seed"])
    span = np.vstack([teeth[f]["hi"] for f in teeth_ids]).max(0) + 2.0 * H - ctx["noise_lo"]
    shape = np.ceil(span / (P["mucosa_relief_spacing"] * H)).astype(int) + 4
    ctx["noise"] = rng.uniform(-1, 1, size=shape)
    return ctx


def place_pads(ctx):
    """Tuberosity / retromolar pads on the ridge heels (shared by build_context and the movement preview)."""
    teeth, H, g_arch, arch = ctx["teeth"], ctx["H"], ctx["g"], ctx["arch"]
    last = (ctx["teeth_ids"][0], ctx["teeth_ids"][-1])
    radii = P["tuberosity_radii_H"] if arch == "upper" else P["retromolar_pad_radii_H"]
    pads = []
    # D6D-3R1: pads sit on the ridge heel: placed along the heel's own tangent from the end tooth's
    # distal extreme (with the tooth's mesiodistal axis a rotated end molar pointed the pad off the
    # ridge, where the cut left only a thin fin of it)
    for f, (e_xz, t_xz) in zip(last, ctx["ridge"]["ends"]):
        T = teeth[f]
        md = np.array([t_xz[0], 0.0, t_xz[1]]); md -= (md @ g_arch) * g_arch; md /= np.linalg.norm(md)
        bl = np.cross(g_arch, md); bl /= np.linalg.norm(bl)
        if bl @ T["f"] < 0:
            bl = -bl                                   # bl points buccally
        centre = np.array([e_xz[0], 0.0, e_xz[1]]) + md * P["posterior_pad_offset_H"] * H - bl * P["posterior_pad_lingual_shift_H"][arch] * H
        centre = centre + g_arch * ((T["G"] @ g_arch + P["pad_centre_beyond_G_H"] * H) - centre @ g_arch)
        pads.append(dict(centre=centre, axes=np.stack([md, bl, g_arch]), radii=np.array(radii) * H))
    ctx["pads"] = pads


def build_ridge(ctx):
    """Continuous alveolar process swept along the arch through the cervical centroids.

    Root volumes alone leave separate pillars between narrow (lower) incisors and stay
    narrower than posterior crowns. The ridge gives a continuous alveolar surface whose
    buccal and lingual half-widths are interpolated from each tooth's own cervical
    width; roots that are wider than the ridge (canines) add eminences on top of it.
    """
    teeth, H, g = ctx["teeth"], ctx["H"], ctx["g"]
    ids = ctx["teeth_ids"]
    cs = np.array([teeth[f]["c"] for f in ids])
    chord = np.r_[0, np.cumsum(np.linalg.norm(np.diff(cs[:, [0, 2]], axis=0), axis=1))]
    spl = CubicSpline(chord, cs, bc_type="natural")
    ss = np.linspace(-0.7 * H, chord[-1] + 0.7 * H, 2500)
    curve, tang = spl(ss), spl(ss, 1)
    centre = cs[:, [0, 2]].mean(0)
    mid = len(ss) // 2
    rr = curve[mid][[0, 2]] - centre           # outward at the midline
    oref = np.sign(tang[mid][0] * rr[1] - tang[mid][2] * rr[0])
    rw = P["ridge_half_width"]
    bb = np.array([rw[teeth[f]["family"]][0] * teeth[f]["a_f"] + rw[teeth[f]["family"]][1] * teeth[f]["s"] for f in ids])
    rl = P["ridge_half_width_lingual"]
    bl = np.array([rl[teeth[f]["family"]][0] * teeth[f]["a_f"] + rl[teeth[f]["family"]][1] * teeth[f]["s"] for f in ids])
    crest = np.array([teeth[f]["G"] @ g + P["ridge_crest_below_G_by_family"][teeth[f]["family"]] * teeth[f]["h"] for f in ids])
    sc = np.clip(ss, 0, chord[-1])
    t0 = -spl(0.0, 1)[[0, 2]]; t1 = spl(chord[-1], 1)[[0, 2]]
    ends = []
    # D6D-3R1: the heel is measured from the end tooth's distal extreme along the end tangent
    # (from the cervical centroid it began inside the crown's footprint, and the posterior pad,
    # placed from the distal extreme, overhung the ridge end as a horn)
    for fid, tt in ((ids[0], t0), (ids[-1], t1)):
        tt = tt / np.linalg.norm(tt)
        Sx = teeth[fid]["S"][:, [0, 2]]
        cx = teeth[fid]["c"][[0, 2]]
        ends.append((cx + tt * float(((Sx - cx) @ tt).max()), tt))
    fb = np.array([P["ridge_flare_buccal"][teeth[f]["family"]] for f in ids])
    fl = np.array([P["ridge_flare_lingual"][teeth[f]["family"]] for f in ids])
    dm = np.array([P["ridge_crest_dome"][teeth[f]["family"]] for f in ids])
    ctx["ridge"] = dict(curve=curve, tang=tang, tree=cKDTree(curve[:, [0, 2]]), oref=oref,
                        bb=np.interp(sc, chord, bb), bl=np.interp(sc, chord, bl), crest=np.interp(sc, chord, crest),
                        fb=np.interp(sc, chord, fb), fl=np.interp(sc, chord, fl), dome=np.interp(sc, chord, dm), ends=ends)
    ridge_grid(ctx)


RIDGE_KEYS = ("qb", "bb", "bl", "crest", "fb", "fl", "dome")


def ridge_raw(r, xz):
    """Nearest-curve-point ridge quantities at horizontal points xz (the D6D-3 / R1 evaluation)."""
    d, j = r["tree"].query(xz, workers=-1)
    tv = r["tang"][j][:, [0, 2]]; rv = xz - r["curve"][j][:, [0, 2]]
    qb = d * np.sign(tv[:, 0] * rv[:, 1] - tv[:, 1] * rv[:, 0]) * r["oref"]   # + buccal
    return dict(qb=qb, bb=r["bb"][j], bl=r["bl"][j], crest=r["crest"][j], fb=r["fb"][j], fl=r["fl"][j], dome=r["dome"][j])


def ridge_grid(ctx):
    """D6D-3R2: the ridge quantities on a horizontal lattice, Gaussian-smoothed (see ridge_smooth_H)."""
    from scipy.ndimage import gaussian_filter
    r, H = ctx["ridge"], ctx["H"]
    sp = P["ridge_grid_H"] * H
    lo = r["curve"][:, [0, 2]].min(0) - 3.0 * H
    hi = r["curve"][:, [0, 2]].max(0) + 3.0 * H
    n = np.ceil((hi - lo) / sp).astype(int) + 1
    GX, GZ = np.meshgrid(lo[0] + sp * np.arange(n[0]), lo[1] + sp * np.arange(n[1]), indexing="ij")
    raw = ridge_raw(r, np.stack([GX.ravel(), GZ.ravel()], -1))
    sig = P["ridge_smooth_H"] * H / sp
    r["grid"] = dict(lo=lo, sp=sp, shape=n, **{k: gaussian_filter(raw[k].reshape(GX.shape), sig, mode="nearest")
                                              for k in RIDGE_KEYS})


def ridge_field(ctx, PTS):
    r, H = ctx["ridge"], ctx["H"]
    xz = PTS[:, [0, 2]]
    # D6D-3R2: smoothed lattice inside its extent, the raw nearest-point evaluation outside (far from the arch)
    gr = r["grid"]
    q = (xz - gr["lo"]) / gr["sp"]
    ins = np.all((q >= 0) & (q <= gr["shape"] - 1), axis=1)
    vals = {k: np.empty(len(xz)) for k in RIDGE_KEYS}
    if ins.any():
        for k in RIDGE_KEYS:
            vals[k][ins] = map_coordinates(gr[k], q[ins].T, order=1, mode="nearest")
    if (~ins).any():
        raw = ridge_raw(r, xz[~ins])
        for k in RIDGE_KEYS:
            vals[k][~ins] = raw[k]
    qb = vals["qb"]
    depth = PTS @ ctx["g"] - vals["crest"]
    # D6D-3R1: apical flare of the posterior alveolar body (smooth, saturating)
    fd = P["ridge_flare_depth_H"] * H
    xd = np.clip(depth / fd, 0, 1)
    grow = fd * (xd - xd * xd * xd / 3.0) * 1.5          # ~depth near the crest, constant beyond fd
    # D6D-3R1: rounded heel behind the last teeth
    arch = ctx["arch"]
    e0, el = P["ridge_end_start_H"][arch], P["ridge_end_length_H"][arch]
    s_end = np.max(np.stack([(xz - e) @ t for e, t in r["ends"]]), axis=0)
    e_ = np.clip((s_end - e0 * H) / (el * H), 0, 1)
    se = e_ * e_ * (3 - 2 * e_)                           # smooth descent (max slope 1.5 drop/length)
    wsc = 1 - P["ridge_end_narrow"][arch] * se
    bb = (vals["bb"] + vals["fb"] * grow) * wsc
    bl = (vals["bl"] + vals["fl"] * grow) * wsc
    lateral = smax(qb - bb, -qb - bl, P["ridge_round"] * H)
    side = np.where(qb > 0, np.maximum(bb, 1e-6), np.maximum(bl, 1e-6))
    dome = vals["dome"] * np.minimum(qb * qb / side, side)
    vertical = vals["crest"] + dome + P["ridge_end_drop_H"][arch] * H * se - PTS @ ctx["g"]
    beyond = s_end - (e0 + el + 0.3) * H
    return smax(smax(lateral, vertical, P["ridge_round"] * H), beyond, P["ridge_round"] * H)


def build_palate(ctx):
    teeth, H = ctx["teeth"], ctx["H"]
    qs = []
    for f in ctx["teeth_ids"]:
        T = teeth[f]
        pal_t = ctx["margins"][f][2]["palatal_t"]
        q = T["c"] - T["f"] * (T["a_f"] + 0.05 * T["s"])
        q = q + T["u"] * (pal_t + 0.10 * T["h"] - (q - T["O"]) @ T["u"])
        qs.append(q)
    qs = np.array(qs)
    chord = np.r_[0, np.cumsum(np.linalg.norm(np.diff(qs[:, [0, 2]], axis=0), axis=1))]
    spl = CubicSpline(chord, qs, bc_type="natural")
    ss = np.linspace(-0.8 * H, chord[-1] + 0.8 * H, 3000)
    curve, tang = spl(ss), spl(ss, 1)
    centre = qs[:, [0, 2]].mean(axis=0)
    mid = len(curve) // 2
    cref_r = centre - curve[mid][[0, 2]]
    cref = tang[mid][0] * cref_r[1] - tang[mid][2] * cref_r[0]
    rise_cap = ctx["base_level"] - P["palate_min_base_thickness"] * H - float(qs[:, 1].max())
    rise = min(P["palate_rise"] * H, rise_cap)
    lam = P["palate_lambda"] * H
    # Vault height map on a horizontal lattice. The distance to the margin curve has a
    # gradient jump along the horseshoe's medial axis (where the nearest curve point
    # switches sides), which would print a crease into the vault; the height map is
    # therefore smoothed with a Gaussian before it is used.
    from scipy.ndimage import gaussian_filter
    tree = cKDTree(curve[:, [0, 2]])
    sp = 0.08 * H
    gx = np.arange(curve[:, 0].min() - 1.0 * H, curve[:, 0].max() + 1.0 * H, sp)
    gz = np.arange(curve[:, 2].min() - 2.5 * H, curve[:, 2].max() + 1.0 * H, sp)
    GX, GZ = np.meshgrid(gx, gz, indexing="ij")
    gxz = np.stack([GX.ravel(), GZ.ravel()], -1)
    d2, j2 = tree.query(gxz, workers=-1)
    i11, i21 = ctx["teeth_ids"].index("11"), ctx["teeth_ids"].index("21")
    mid_xz = ((qs[i11] + qs[i21]) / 2)[[0, 2]]
    inward = centre - mid_xz; inward /= np.linalg.norm(inward)
    # inside/outside of the open horseshoe: point-in-polygon of the curve closed far behind
    # the arch. (The sign of the tangent cross product at the nearest curve point flips
    # arbitrarily behind the open ends and carved a triangular notch into the posterior vault.)
    from skimage.measure import points_in_poly
    c2 = curve[:, [0, 2]]
    poly = np.vstack([c2, c2[-1] + inward * 6 * H, c2[0] + inward * 6 * H])
    inside = points_in_poly(gxz, poly)
    din = np.where(inside, d2, -d2)
    ypal = curve[j2][:, 1] + np.where(din > 0, rise * (1 - np.exp(-np.maximum(din, 0) / lam)), rise / lam * din)
    ypal = gaussian_filter(ypal.reshape(GX.shape), P["palate_smoothing_H"] * H / sp, mode="nearest")
    dYx, dYz = np.gradient(ypal, sp)
    ridge_xz, ridge_v = [], []
    lateral = np.array([-inward[1], inward[0]])
    for k_r, (start, length, back_off) in enumerate(P["rugae"]):
        for side in (-1, 1):
            for v in np.linspace(0, 1, 120):
                wave = 0.06 * np.sin(v * 2.2 * np.pi + 1.3 * k_r + (0.7 if side > 0 else 0.0))
                ridge_xz.append(mid_xz + inward * (start + back_off * v + wave) * H + side * lateral * (0.16 + length * v) * H)
                ridge_v.append(v)
    ctx["palate"] = dict(qs=qs, curve=curve, tang=tang, tree=tree, cref=cref, rise=rise, lam=lam,
                         grid_lo=np.array([gx[0], gz[0]]), grid_sp=sp, ypal=ypal, din=din.reshape(GX.shape),
                         slope=np.sqrt(dYx ** 2 + dYz ** 2), mid_xz=mid_xz, inward=inward, lateral=lateral,
                         ridge_tree=cKDTree(np.array(ridge_xz)), ridge_v=np.array(ridge_v), rise_capped=bool(rise < P["palate_rise"] * H))


def noise(ctx, pts):
    spacing = P["mucosa_relief_spacing"] * ctx["H"]
    coords = ((pts - ctx["noise_lo"]) / spacing).T
    return map_coordinates(ctx["noise"], coords, order=3, mode="nearest") / 0.55


# ----------------------------------------------------------------------------- field
def field(ctx, PTS, components=None):
    """Tissue signed field (negative inside) at points PTS (n x 3).

    components: optional dict, filled with the intermediate fields (diagnostics only).
    """
    teeth, H, n = ctx["teeth"], ctx["H"], len(PTS)
    BOUND = P["bound_H"] * H
    plo, phi_ = PTS.min(0), PTS.max(0)
    sdf = {}
    for fdi in ctx["teeth_ids"]:
        T = teeth[fdi]
        # D6D-3: beyond the query bound, use a true lower bound of the distance (centroid
        # distance minus the crown's radius) rather than the constant BOUND. With a constant,
        # every far tooth of the arch kept the same non-negligible blend weight and its margin
        # term, measured along its own (unrelated) axis, leaked into the cut everywhere.
        out = np.maximum(BOUND, np.linalg.norm(PTS - T["c"], axis=1) - T["rmax"])
        if np.all(plo < T["hi"] + BOUND) and np.all(phi_ > T["lo"] - BOUND):
            box = np.all((PTS > T["lo"] - BOUND) & (PTS < T["hi"] + BOUND), axis=1)
            idx = np.nonzero(box)[0]
            if len(idx):
                d, j = T["tree"].query(PTS[idx], distance_upper_bound=BOUND, workers=-1)
                near = np.isfinite(d)
                sel = idx[near]
                sign = np.sign(np.einsum("ij,ij->i", PTS[sel] - T["S"][j[near]], T["N"][j[near]]))
                out[sel] = d[near] * sign
        sdf[fdi] = out
    dmin = np.min(np.stack([np.maximum(sdf[f], 0) for f in ctx["teeth_ids"]]), axis=0)
    wsum = np.zeros(n); cut = np.zeros(n); hsum = np.zeros(n); fsum = np.zeros(n); asum = np.zeros(n); hl = np.zeros(n)
    lsum = np.zeros(n)                       # D6D-3R2: lingual side of cap-frame teeth (blend weight)
    own = []
    collar = np.full(n, 1e3); alveolus = np.full(n, 1e3); eminence = np.zeros(n)
    g = ctx["g"]
    for fdi in ctx["teeth_ids"]:
        T = teeth[fdi]; h = T["h"]; s_ = T["s"]; fam = T["family"]
        rel = PTS - T["c"]
        # D6D-3R1: tissue frame (identical to the tooth frame for teeth leaning < 10 deg)
        t = (PTS - T["O"]) @ T["uc"]
        phi = np.arctan2(rel @ T["mc"], rel @ T["fc"])
        phis, prof = T["marginc"]
        M = np.interp(phi, phis, prof, period=2 * np.pi)
        above = t - M
        if "marginc_r1" in T:
            # D6D-3R2 (assign_margin): R1 tooth-frame margin on the facial side, cap frame towards lingual
            t1 = (PTS - T["O"]) @ T["u"]
            M1 = np.interp(np.arctan2(rel @ T["m"], rel @ T["f"]), T["marginc_r1"][0], T["marginc_r1"][1], period=2 * np.pi)
            rh = rel - np.outer(rel @ g, g)
            cps = (rh @ T["fc"]) / np.maximum(np.linalg.norm(rh, axis=1), 1e-9)
            a1 = t1 - M1
            # outside the lingual core the stricter of the two (case 0: 44 stands facial of 43, so the 43
            # bracket lies on 44's lingual-mesial side, where the high cap-frame margin carried level along
            # the vertical let the 43-44 papilla onto the bracket); facially exactly R1
            lo_s, hi_s = np.cos(np.radians(P["cap_frame_lingual_core_deg"]))
            ws = np.clip((cps - hi_s) / (lo_s - hi_s), 0, 1); ws = ws * ws * (3 - 2 * ws)
            # only away from the crown: at the crown the cap-frame margin closes the cap rim (case 0 45 mesial)
            d0, d1 = P["cap_frame_strict_dist_H"]
            wd = np.clip((np.maximum(sdf[fdi], 0) - d0 * H) / ((d1 - d0) * H), 0, 1)
            ws = ws * wd * wd * (3 - 2 * wd)
            above = above + ws * (np.minimum(above, a1) - above)     # smaller t - M = less tissue
            lo_c, hi_c = np.cos(np.radians(P["cap_frame_facial_r1_deg"]))
            wf = np.clip((cps - hi_c) / (lo_c - hi_c), 0, 1); wf = wf * wf * (3 - 2 * wf)
            above = above + wf * (a1 - above)
        w = np.exp(-(np.maximum(sdf[fdi], 0) - dmin) / (P["blend_sigma"] * h))
        wsum += w; cut += w * (-above); hl += w * h
        # own-margin constraint of the teeth nearest to the point (gated, combined by soft max below)
        gate = np.clip(1 - (np.maximum(sdf[fdi], 0) - dmin) / (P["own_margin_gate"] * h), 0, 1)
        own.append(-above - (1 - gate * gate) * 1e3)
        facial = np.clip((rel @ T["f"]) / (T["a_f"] + 0.2 * s_), 0, 1)
        hsum += w * ((t - h) / h); fsum += w * facial; asum += w * (above / h)
        if T.get("cap_frame"):
            lsum += w * np.clip(-(rel @ T["f"]) / (0.3 * T["a_f"]), 0, 1)
        near = sdf[fdi] < BOUND
        if near.any():
            ramp = np.clip(above[near] / (P["collar_ramp"] * h), 0, 1)
            ramp = 1 - (1 - ramp) ** 3
            thick = (P["collar_edge_thickness"] + (P["collar_full_thickness"] - P["collar_edge_thickness"]) * ramp) * s_
            groove = P["free_groove_depth"] * s_ * np.exp(-((above[near] - P["free_groove_height"] * h) / (P["free_groove_width"] * h)) ** 2)
            collar[near] = np.minimum(collar[near], sdf[fdi][near] - thick + groove)
        # alveolar root volume
        L = P["root_length_H"][fam] * H
        ua = T["uroot"] + P["root_axis_to_arch_vertical"] * (g - T["uroot"]); ua /= np.linalg.norm(ua)
        ur = ua - P["root_palatal_tilt"] * T["f"]; ur /= np.linalg.norm(ur)
        fr_ = T["f"] - T["f"].dot(ur) * ur; fr_ /= np.linalg.norm(fr_)
        mr_ = np.cross(ur, fr_)
        sax = rel @ ur
        k = 1 - P["root_taper"] * np.clip(sax / L, 0, 1)
        rs = P["root_scale"][fam]
        am, af = rs * T["a_m"] * k, rs * T["a_f"] * k
        fx = rel @ fr_
        rr = np.sqrt(((rel @ mr_) / am) ** 2 + (fx / af) ** 2)
        root = (rr - 1) * np.minimum(am, af)
        root = np.maximum(root, sax - L)
        blend = np.clip(0.5 + fx / (2.0 * af), 0, 1); blend = blend * blend * (3 - 2 * blend)
        cf = P["root_cover_facial"][fam]
        cover = (P["root_cover_palatal"] + (cf - P["root_cover_palatal"]) * blend) * s_
        xs_ = np.clip(above / (P["alveolus_taper_height"] * h), 0, 1)
        recess = P["alveolus_taper_depth"] * s_ * (1 - xs_ * xs_ * (3 - 2 * xs_))
        alveolus = smin(alveolus, root - cover + recess, P["k_alveolus"] * H)
        # alveolar eminence over the facial root (juga): smooth bulge along the root axis,
        # fading in above the margin and out towards the base; depressions between roots follow
        amp = P["eminence_amplitude_H"][fam] * H
        lat = (rel @ mr_) / (P["eminence_width"] * T["a_m"])
        up = np.clip((sax - 0.15 * h) / (0.35 * h), 0, 1) * np.clip(1 - (sax - 0.6 * L) / (0.5 * L), 0, 1)
        side = np.clip(fx / (0.5 * T["a_f"]), 0, 1)
        eminence = np.maximum(eminence, amp * np.exp(-lat * lat) * up * up * (3 - 2 * up) * side)
    alveolus = smin(alveolus, ridge_field(ctx, PTS), P["k_alveolus"] * H)
    # D6D-3R1: crown-derived neck support for posterior teeth (see footprint())
    for fdi in ctx["teeth_ids"]:
        T = teeth[fdi]
        if "foot" not in T:
            continue
        fp = T["foot"]
        yg = PTS @ g
        if not np.any(yg > fp["y_top"] - 0.3 * H):
            continue
        q1 = (PTS @ fp["e1"] - fp["lo"][0]) / fp["sp"]; q2 = (PTS @ fp["e2"] - fp["lo"][1]) / fp["sp"]
        sd = map_coordinates(fp["sdf"], np.stack([q1, q2]), order=1, mode="nearest")
        # outside the grid: lower bound by the distance to the grid box
        n1, n2 = fp["sdf"].shape
        out = np.maximum(np.maximum(-q1, q1 - (n1 - 1)), 0) + np.maximum(np.maximum(-q2, q2 - (n2 - 1)), 0)
        sd = sd + out * fp["sp"]
        dep = np.maximum(yg - fp["y_top"], 0)
        # anisotropic skirt: full on the lingual (support under lingually inclined crowns), small on
        # the facial (thin facial alveolus; a full facial skirt stood proud of the canine tissue)
        fh = T["f"] - (T["f"] @ g) * g; fh /= np.linalg.norm(fh)
        rh = PTS - T["c"]; rh = rh - np.outer(rh @ g, g)
        cosf = (rh @ fh) / np.maximum(np.linalg.norm(rh, axis=1), 1e-9)
        wfac = 0.5 * (1 + cosf)                               # 1 facial, 0 lingual
        amp = P["footprint_skirt_H"] * (1 - wfac) + P["footprint_skirt_facial_H"] * wfac
        amp = amp * P["footprint_family_scale"][T["family"]]
        skirt = amp * H * (1 - np.exp(-dep / (P["footprint_skirt_lambda_H"] * H)))
        body = sd - (P["footprint_thickness"] * T["s"] + skirt)
        body = smax(body, fp["y_top"] - yg, 0.05 * H)
        alveolus = smin(alveolus, body, P["k_footprint"] * H)
    for pad in ctx["pads"]:
        rel = (PTS - pad["centre"]) @ pad["axes"].T          # (distal, buccal, apical)
        # D6D-3R1: below its centre the pad continues as a slightly flaring elliptical column, so a
        # pad wider than the support beneath it no longer overhangs a vertical wall (mushroom/horn)
        dn = np.maximum(rel[:, 2], 0)
        grow = 1 + P["pad_column_flare"] * dn / pad["radii"][2]
        # distal half: a long slope (the heel envelope rounds it); mesial half stays under the crown
        flare_d = np.where(rel[:, 0] > 0, P["pad_column_flare_distal"], P["pad_column_flare"])
        grow_d = 1 + flare_d * dn / pad["radii"][2]
        q = np.stack([rel[:, 0] / (pad["radii"][0] * grow_d), rel[:, 1] / (pad["radii"][1] * grow),
                      np.minimum(rel[:, 2], 0) / pad["radii"][2]], -1)
        e = (np.linalg.norm(q, axis=1) - 1) * pad["radii"].min()
        alveolus = smin(alveolus, e, P["k_pad"] * H)
    wsafe = np.maximum(wsum, 1e-12)
    cut /= wsafe; Hn = hsum / wsafe; facial_b = fsum / wsafe; above_b = asum / wsafe
    # margin-scale quantities follow the local tooth's own O->G (D6D-2 used the anterior mean,
    # which equals h there; at molars, whose O->G is ~0.55 H, it would thicken the margin)
    h_local = hl / wsafe
    mgj = P["mgj_depth"] * H * facial_b * np.exp(-((Hn - P["mgj_height_above_cervical_line"]) / P["mgj_width"]) ** 2)
    fade = np.clip((above_b - P["mucosa_relief_start_above_margin"]) / 0.25, 0, 1); fade = fade * fade * (3 - 2 * fade)
    relief_m = P["mucosa_relief_amplitude"] * H * facial_b * fade * noise(ctx, PTS)
    xv = np.clip((Hn - P["vestibule_start"]) / P["vestibule_width"], 0, 1)
    relief_m = relief_m + P["vestibule_draw"] * H * facial_b * xv * xv * (3 - 2 * xv)
    xh = dmin - P["margin_cone_offset"] * h_local
    ling = lsum / wsafe
    slope = P["margin_cone_slope"] + P["cone_slope_lingual_extra"] * ling
    cone = slope * 0.5 * (xh + np.sqrt(xh * xh + (0.03 * h_local) ** 2))
    # D6D-3: the cone shapes the tissue edge near a crown. Uncapped it grows with the distance
    # to the nearest crown and, across a wide posterior space (case 1, 46-47), forbade even the
    # alveolar ridge, leaving the end molar's tissue as a detached island. Capped smoothly.
    cap = (P["margin_cone_cap"] + P["cone_cap_lingual_extra"] * ling) * h_local
    # D6D-3R2: on the lingual of cap-frame teeth the steeper cone reached its cap ~0.2 H out with a sharp
    # corner: a near-vertical lingual wall then a flat shelf (case 1 47). A rounder cap blend there gives a
    # convex shoulder; near the crown (cone << cap) the blend has no effect.
    cone = smin(cone, cap, (0.25 + P["cone_cap_round_lingual_extra"] * ling) * cap)
    cut = cut + cone
    # D6D-3: the blended cut averages neighbouring margins. Between posterior teeth of very
    # different O->G and axis it can let tissue climb past the nearest crown's own margin
    # (where the generous smooth unions inflate the tissue). Tissue must also respect the
    # own margin of the tooth (or teeth) it is nearest to; soft max, so no crease forms.
    O = np.stack(own); kk = P["own_margin_softmax"] * H
    mx = O.max(axis=0)
    own_cut = mx + kk * np.log(np.exp((O - mx) / kk).sum(axis=0))
    cut = smax(cut, own_cut + cone, 0.02 * H)
    # the margin constraint is a crown-local one: far from every crown (palate vault, posterior
    # alveolus) the margin terms are measured along unrelated axes and switch abruptly where
    # the nearest tooth changes side (a crease on the palatal midline). Faded out smoothly.
    # Only gingival of the margins (above_b > 0): occlusal of the crowns the cut must stay,
    # it is what removes the occlusal continuation of the root volumes.
    xf = np.clip((dmin - P["cut_fade_start_H"] * H) / (P["cut_fade_width_H"] * H), 0, 1)
    xg = np.clip(above_b / 0.25, 0, 1)
    # D6D-3R1: only inside the palate vault. Elsewhere (tuberosity, retromolar region) releasing
    # the margin constraint let the posterior pads rise again behind the cone-limited tissue: a
    # dip followed by a horn behind 47/37. There the margin (now measured along the near-vertical
    # tissue axis) and the capped cone bound the posterior tissue height smoothly.
    if "palate" in ctx:
        pal = ctx["palate"]
        gc = ((PTS[:, [0, 2]] - pal["grid_lo"]) / pal["grid_sp"]).T
        xi = np.clip(map_coordinates(pal["din"], gc, order=1, mode="nearest") / (0.35 * H), 0, 1)
        xf = xf * xi * xi * (3 - 2 * xi)
    else:
        xf = np.zeros_like(xf)
    cut = cut - xf * xf * (3 - 2 * xf) * xg * xg * (3 - 2 * xg) * 10.0 * H

    papilla = np.full(n, 1e3)
    septum = np.full(n, 1e3)
    cone_free = np.full(n, 1e3)
    tip_cuts = []
    for (a, b), e in ctx["emb"].items():
        sel = np.all((PTS > e["lo"]) & (PTS < e["hi"]), axis=1)
        if not sel.any():
            continue
        idx = np.nonzero(sel)[0]
        rel = PTS[idx] - e["contact"]
        s = rel @ e["u"]; lat = rel @ e["e"]; q = rel @ e["w"]
        fac = np.interp(s, e["gap_heights"], e["facial_chord"])
        pal = np.interp(s, e["gap_heights"], e["palatal_chord"])
        x = np.clip(lat / (0.9 * e["E"]), -1, 1)
        v = np.clip((s - e["s_tip"]) / max(e["s_cerv"] - e["s_tip"], 1e-6), 0, 1)
        full = (1 - x * x) * np.sin(np.pi * np.clip(0.15 + 0.85 * v, 0, 1)) ** 0.6
        draw_in = P["papilla_apical_draw_in"] * np.maximum(s - (e["s_cerv"] - 0.10 * e["h"]), 0)
        fac = fac + (P["papilla_facial_offset"] + P["papilla_bulge"] * full) * e["s"] - draw_in
        pal = pal - (P["papilla_palatal_offset"] + P["papilla_bulge"] * full) * e["s"] + draw_in
        kw = P["papilla_edge_round"] * e["s"]
        wedge = smax(smax(np.abs(lat) - 0.9 * e["E"], q - fac, kw), pal - q, kw)
        wedge = smax(wedge, s - (e["s_cerv"] + P["papilla_apical_limit"] * e["h"]), 0.22 * e["h"])
        papilla[idx] = np.minimum(papilla[idx], wedge)
        # D6D-3R1: cone-free zone = the wedge widened facially / palatally. With the cone suppressed only
        # inside the wedge, the facial side of a wide open embrasure (case 0, 26-27) kept the distance cone
        # and the facial margin dipped into a V notch below the neighbours' margins.
        post = bool(teeth[a].get("cap_frame") or teeth[b].get("cap_frame"))
        pal_h = P["cone_free_palatal_h_posterior"] if post else P["cone_free_palatal_h"]
        wl = smax(smax(np.abs(lat) - 0.9 * e["E"], q - (fac + P["cone_free_facial_h"] * e["h"]), kw),
                  (pal - pal_h * e["h"]) - q, kw)
        wl = smax(wl, s - (e["s_cerv"] + P["papilla_apical_limit"] * e["h"]), 0.22 * e["h"])
        # D6D-3R2: at embrasures of posterior (cap-frame) teeth, only between the two crowns: the zone spans
        # +-0.9 E and so reached over the teeth's own lingual faces, where the suppressed cone left a flat
        # lingual ledge at margin height (case 0 45). A point counts as between the crowns when its distances
        # to them are comparable (ratio of the nearer to the farther above cone_free_between).
        if post:
            dA = np.maximum(sdf[a][idx], 0); dB = np.maximum(sdf[b][idx], 0)
            eps = 0.02 * e["h"]
            ratio = (np.minimum(dA, dB) + eps) / (np.maximum(dA, dB) + eps)
            xb = np.clip((ratio - P["cone_free_between"][0]) / (P["cone_free_between"][1] - P["cone_free_between"][0]), 0, 1)
            wl = wl + (1 - xb * xb * (3 - 2 * xb)) * 0.3 * e["h"]
        cone_free[idx] = np.minimum(cone_free[idx], wl)
        # D6D-3R1: interdental septum. Apical of the cervical line the wedge ends; where the roots of
        # the two teeth diverge (case 0, 47-46: axes 32 deg apart) neither root body nor ridge reached
        # the facial line there and the tissue showed a round pit below the papilla. The septum carries
        # the wedge's facial / palatal extent at the cervical line (slightly inset) down into the alveolus.
        fac_c = float(np.interp(e["s_cerv"], e["gap_heights"], e["facial_chord"])) + (P["papilla_facial_offset"] - P["septum_inset"]) * e["s"]
        pal_c = float(np.interp(e["s_cerv"], e["gap_heights"], e["palatal_chord"])) - (P["papilla_palatal_offset"] - P["septum_inset"]) * e["s"]
        # recedes into the alveolus with depth (no vertical rib or ledge where the alveolar contour
        # slopes away, lower incisors), and ends in a rounded tip
        dep_ = np.maximum(s - e["s_cerv"], 0) / max(P["septum_depth_h"] * e["h"], 1e-6)
        rec_ = P["septum_recede"] * e["h"] * dep_ * dep_
        sep = smax(smax(np.abs(lat) - P["septum_lateral"] * e["E"] * (1 - 0.5 * np.minimum(dep_, 1)), q - (fac_c - rec_), 2 * kw),
                   (pal_c + rec_) - q, 2 * kw)
        sep = smax(sep, (e["s_cerv"] - 0.15 * e["h"]) - s, 0.2 * e["h"])
        sep = smax(sep, s - (e["s_cerv"] + P["septum_depth_h"] * e["h"]), 0.5 * e["h"])
        septum[idx] = np.minimum(septum[idx], sep)
        half = 0.5 * float(np.interp(e["s_tip"], e["gap_heights"], e["gaps"])) + P["papilla_tip_halfwidth"] * e["h"]
        # D6D-3R2: posterior embrasures measure the tip height along the arch vertical (the cervical frame). Along
        # the pair's mean frame axis (46-47: ~27 deg from vertical) lingual tissue at ordinary height counted as
        # occlusal of the tip, and the band (unbounded facio-lingually) cut a vertical-walled slot into the
        # lingual tissue (dark lingual nicks at 45-46, 46-47)
        # Within a narrow facio-lingual column around the tip the frame-axis bound is kept as well (the
        # stricter of the two), so the tip itself stays apical of the contact as in R1.
        dt = s - e["s_tip"]
        if post:
            tip_rel = e["tip"] - e["contact"]
            dg = rel @ ctx["g"] - float(tip_rel @ ctx["g"])
            xq = np.clip(1 - np.abs(q - float(tip_rel @ e["w"])) / (P["tip_cut_frame_column_h"] * e["h"]), 0, 1)
            dt = dg + xq * xq * (3 - 2 * xq) * (np.minimum(dg, dt) - dg)
        inside = (np.abs(lat) < half) & (dt < 0.3 * e["h"])
        rise = P["papilla_tip_rounding"] * e["h"] * np.abs(lat / half) ** P["papilla_tip_exponent"]
        tc = np.full(n, -1e3)
        tc[idx] = np.where(inside, rise - dt, -1e3)
        tip_cuts.append(tc)

    # Inside a papilla wedge the tip cut (and the margin nodes through the tip) bound the
    # tissue height; the distance cone would remove the papilla of an open embrasure whose
    # crowns diverge (case 1: 17-16, 26-27, 36-37, tip ~1.3 units from both crowns).
    pin = np.clip(-cone_free / (0.10 * h_local), 0, 1)
    cut = cut - cone * pin * pin * (3 - 2 * pin)
    tissue = smin(collar, papilla, P["k_collar_papilla"] * H)
    alveolus = smin(alveolus, septum, P["k_septum"] * H)
    tissue = smin(tissue, alveolus, P["k_alveolus"] * H)
    if "palate" in ctx:
        tissue = smin(tissue, palate_field(ctx, PTS), P["k_palate"] * H)
    if components is not None:
        components.update(collar=collar, papilla=papilla, alveolus=alveolus, cut=cut, dmin=dmin,
                          union=tissue.copy(), h_local=h_local, cone=cone, ling=ling, pin=pin, own_cut=own_cut)
    tissue = smax(tissue, cut, P["margin_round"] * h_local)
    for tc in tip_cuts:
        tissue = smax(tissue, tc, 0.5 * P["margin_round"] * h_local)
    tissue = tissue + mgj + relief_m - eminence
    r = P["trim_round"] * H
    tissue = smax(tissue, PTS @ ctx["base_n"] - ctx["base_d"], r)
    if ctx["arch"] == "upper":
        tissue = smax(tissue, PTS @ ctx["n_back"] - ctx["d_back"], P["posterior_trim_round"] * H)
    else:
        (nr, dr), (nl, dl) = ctx["side_trims"]          # first = right distal tooth (47), second = left (37)
        right = PTS[:, 0] < ctx["x_mid"]
        plane = np.where(right, PTS @ nr - dr, PTS @ nl - dl)
        tissue = smax(tissue, plane, P["posterior_trim_round"] * H)
    # D6D-3R1: rounded heel envelope behind the last molars. Beyond the end tooth's distal extreme the
    # allowed height above the model base falls along a quarter superellipse (flat at the crown, rounding
    # down to a short trimmed edge), so the retromolar region / tuberosity descends as a rounded mound
    # instead of ending in a vertical block. Upper: only over the alveolar ridge (the palate keeps its own
    # posterior border).
    arch = ctx["arch"]
    L = P["heel_envelope_length_H"][arch] * H
    above_base = ctx["base_d"] - PTS @ ctx["base_n"]
    # end teeth of the full arch (a movement-preview sub-context lists fewer teeth in teeth_ids)
    end_ids = ctx.get("end_ids", (ctx["teeth_ids"][0], ctx["teeth_ids"][-1]))
    for (e_xz, t_xz), f_end in zip(ctx["ridge"]["ends"], end_ids):
        rel = PTS[:, [0, 2]] - e_xz
        s = rel @ t_xz - P["heel_envelope_start_H"] * H
        T_end = teeth[f_end]
        # shoulder at the end tooth's own designed distal margin (tissue frame), not at its facial G:
        # on an inclined end molar G lies well occlusal of the distal margin (a knob behind 47)
        phis_, prof_ = T_end["marginc"]
        dang = float(np.arctan2(T_end["md"] @ T_end["mc"], T_end["md"] @ T_end["fc"]))
        Md = float(np.interp(dang, phis_, prof_, period=2 * np.pi))
        shoulder = (T_end["O"] + T_end["uc"] * Md) @ ctx["base_n"]
        top = ctx["base_d"] - (shoulder - P["heel_envelope_top_above_G_h"] * T_end["h"])
        x = np.clip(s / L, 0, 1)
        # quarter superellipse: flat at the crown, rounding down to the trimmed base edge (a convex mound)
        pe = P["heel_envelope_exponent"][arch]
        if P["heel_envelope_profile"][arch] == "power":
            fl_ = P["heel_envelope_floor"]
            hmax = top * (1 - (1 - fl_) * x ** pe) - 0.25 * H * np.maximum(s / L - 1, 0)
        else:
            hmax = top * (1 - x ** pe) ** (1 / pe) - 0.25 * H * np.maximum(s / L - 1, 0)
        side = (PTS[:, 0] < ctx["x_mid"]) if f_end == end_ids[0] else (PTS[:, 0] >= ctx["x_mid"])
        env = (above_base - hmax) * 0.6
        if arch == "upper":
            lat = np.abs(rel[:, 0] * t_xz[1] - rel[:, 1] * t_xz[0])      # distance from the end tangent line
            fl = np.clip((lat - 0.9 * H) / (0.5 * H), 0, 1)
            env = env - fl * fl * (3 - 2 * fl) * 3.0 * H
        # fades in over the last 0.15 H before the crown's distal extreme: the crown's own collar and
        # margins (buccal / lingual of the end tooth) are never cut by the heel envelope
        xi = np.clip(1 + s / (0.15 * H), 0, 1); xi = xi * xi * (3 - 2 * xi)
        env = np.where(side & (s > -0.3 * H), env - (1 - xi) * 3.0 * H, -1e3)
        tissue = smax(tissue, env, P["posterior_trim_round"] * H)
    return tissue.astype(np.float32)


def palate_field(ctx, PTS):
    pal, H = ctx["palate"], ctx["H"]
    xz = PTS[:, [0, 2]]
    gc = ((xz - pal["grid_lo"]) / pal["grid_sp"]).T
    d_in = map_coordinates(pal["din"], gc, order=1, mode="nearest")
    y_pal = map_coordinates(pal["ypal"], gc, order=1, mode="nearest")
    slope = map_coordinates(pal["slope"], gc, order=1, mode="nearest")
    f = smax((y_pal - PTS[:, 1]) / np.sqrt(1 + slope ** 2), -(d_in + P["palate_band"] * H), 0.1 * H)
    # relief: incisive papilla, rugae, midpalatal raphe (smooth displacement of the vault)
    ip = pal["mid_xz"] + pal["inward"] * P["incisive_papilla_behind_margin"] * H
    rx, _ry, rz = np.array(P["incisive_papilla"]) * H
    along = (xz - ip) @ pal["inward"]; across = (xz - ip) @ pal["lateral"]
    width = rx * (1 - 0.3 * np.clip(along / rz, -1, 1))
    relief = P["incisive_papilla_proud"] * H * np.exp(-(across / width) ** 2 - (along / rz) ** 2)
    rd, ri = pal["ridge_tree"].query(xz, distance_upper_bound=0.5 * H, workers=-1)
    rd = np.where(np.isfinite(rd), rd, 0.5 * H)
    v_near = pal["ridge_v"][np.minimum(ri, len(pal["ridge_v"]) - 1)]
    radius = P["rugae_radius"] * H * (1.0 - 0.45 * v_near)
    relief = relief + P["rugae_proud"] * H * (1.0 - 0.7 * v_near) * np.exp(-(rd / radius) ** 2)
    a_mid = (xz - pal["mid_xz"]) @ pal["inward"]
    x_mid = (xz - pal["mid_xz"]) @ pal["lateral"]
    raphe_on = np.clip((a_mid - 0.6 * H) / (0.4 * H), 0, 1) * np.clip((ctx["d_back"] - 0.6 * H - PTS @ ctx["n_back"]) / H, 0, 1)
    relief = relief + P["raphe_proud"] * H * raphe_on * np.exp(-(x_mid / (P["raphe_width"] * H)) ** 2)
    return f - relief * np.clip(d_in / (0.1 * H), 0, 1)


# ----------------------------------------------------------------------------- grid + surface
def grid_spec(ctx):
    teeth, H = ctx["teeth"], ctx["H"]
    vox = P["voxel_fraction_of_H"] * H
    allS = np.vstack([teeth[f]["S"] for f in ctx["teeth_ids"]])
    tips_y = [e["tip"][1] for e in ctx["emb"].values()]
    lo = allS.min(0) - 0.55 * H; hi = allS.max(0) + 0.55 * H
    # the occlusal grid limit must clear every tooth's margin zone, not only the papilla tips:
    # leaning end molars (case 1: 47, 37) carry margins far occlusal of the tips, and a limit at
    # the tips clipped their collars (the grid boundary is forced to "outside")
    mz = []
    for f in ctx["teeth_ids"]:
        T = teeth[f]
        tt = (T["S"] - T["O"]) @ T["u"]
        mz.append(T["S"][tt > min(ctx["margins"][f][1]) - 0.1 * T["h"]][:, 1])
    mz = np.concatenate(mz)
    if ctx["sgn"] > 0:
        lo[1] = min(min(tips_y), float(mz.min())) - 0.15 * H; hi[1] = ctx["base_level"] + 0.1 * H
    else:
        lo[1] = -ctx["base_level"] - 0.1 * H; hi[1] = max(max(tips_y), float(mz.max())) + 0.15 * H
    hi = np.minimum(hi, hi)  # keep
    back = ctx["n_back"]
    # extend behind the arch to the posterior trim plane
    for k in (0, 2):
        if back[k] > 0.3:
            hi[k] = max(hi[k], ctx["d_back"] / back[k] + 0.2 * H)
        if back[k] < -0.3:
            lo[k] = min(lo[k], ctx["d_back"] / back[k] - 0.2 * H)
    if ctx["sgn"] < 0:
        # D6D-3R1: tilted lower base plane: cover its deepest point over the lattice's x-z extent
        n = ctx["base_n"]
        ys = [(ctx["base_d"] - n[0] * x - n[2] * z) / n[1] for x in (lo[0], hi[0]) for z in (lo[2], hi[2])]
        lo[1] = min(ys) - 0.1 * H
    lo -= 0.371 * vox
    shape = np.ceil((hi - lo) / vox).astype(int) + 1
    return lo, vox, shape


def eval_points(ctx, pts, chunk=350_000):
    out = np.empty(len(pts), np.float32)
    for s in range(0, len(pts), chunk):
        out[s:s + chunk] = field(ctx, pts[s:s + chunk])
    return out


def narrow_band_volume(ctx, lo, vox, shape, region=None, rest_vol=None, region_depth=None):
    """Fine volume: exact field within the narrow band, sign elsewhere.

    region (optional, local regeneration): boolean function on fine index boxes; voxels
    outside it keep rest_vol, voxels inside are recomputed; a 4-voxel ramp at the region
    boundary blends new into rest values so the surface is continuous.
    """
    c = P["coarse_stride"]
    ci = [np.arange(0, shape[k] + c - 1, c) for k in range(3)]
    ci = [np.minimum(a, shape[k] - 1) for k, a in enumerate(ci)]
    CX, CY, CZ = np.meshgrid(*[lo[k] + vox * ci[k] for k in range(3)], indexing="ij")
    cpts = np.stack([CX, CY, CZ], -1).reshape(-1, 3)
    if region is not None:
        ins = region(cpts)
        cf = np.full(len(cpts), np.nan, np.float32)
        cf[ins] = eval_points(ctx, cpts[ins])
    else:
        cf = eval_points(ctx, cpts)
    Fc = cf.reshape(CX.shape)
    log(f"coarse field {Fc.shape} ({len(cpts)/1e6:.2f}M points)")
    vol = np.ones(tuple(shape), np.float32) if rest_vol is None else rest_vol.copy()
    band_thr = P["narrow_band_voxels"] * vox
    ys, zs = lo[1] + vox * np.arange(shape[1]), lo[2] + vox * np.arange(shape[2])
    YY, ZZ = np.meshgrid(ys, zs, indexing="ij")
    jy, jz = np.meshgrid(np.arange(shape[1]) / c, np.arange(shape[2]) / c, indexing="ij")
    nband = 0
    slab = max(1, int(4_000_000 // (shape[1] * shape[2])))
    for x0 in range(0, shape[0], slab):
        xs_i = np.arange(x0, min(shape[0], x0 + slab))
        nx = len(xs_i)
        coords = np.stack([np.repeat(xs_i / c, shape[1] * shape[2]),
                           np.tile(jy.ravel(), nx), np.tile(jz.ravel(), nx)])
        Fi = map_coordinates(np.nan_to_num(Fc, nan=0.0), coords, order=1, mode="nearest").reshape(nx, shape[1], shape[2])
        pts = np.stack([np.repeat(lo[0] + vox * xs_i, shape[1] * shape[2]),
                        np.tile(YY.ravel(), nx), np.tile(ZZ.ravel(), nx)], -1)
        if region is not None:
            reg = region(pts).reshape(nx, shape[1], shape[2])
        else:
            reg = np.ones((nx, shape[1], shape[2]), bool)
        band = (np.abs(Fi) < band_thr) & reg
        sub = vol[x0:x0 + nx]
        flat = band.ravel()
        newv = np.where(Fi > 0, band_thr, -band_thr).astype(np.float32)
        if flat.any():
            newv.ravel()[flat] = eval_points(ctx, pts[flat])
        if region is None:
            sub[:] = newv
        else:
            # blend new into rest over a 4-voxel ramp inside the region boundary (continuous seam)
            ramp = np.clip(region_depth(pts).reshape(nx, shape[1], shape[2]) / (4 * vox), 0, 1)
            sub[reg] = (ramp * newv + (1 - ramp) * sub)[reg]
        nband += int(flat.sum())
    log(f"fine band: {nband/1e6:.2f}M exact evaluations of {np.prod(shape)/1e6:.1f}M voxels")
    return vol


def surface_from_volume(vol, lo, vox):
    v = vol.copy()
    v[0], v[-1], v[:, 0], v[:, -1], v[:, :, 0], v[:, :, -1] = 1, 1, 1, 1, 1, 1
    verts, faces, _n, _v = marching_cubes(v, level=0.0, spacing=(vox, vox, vox))
    del v
    verts += lo
    mesh = trimesh.Trimesh(verts, faces[:, ::-1], process=True)
    parts = mesh.split(only_watertight=False)
    main = max(parts, key=lambda m: m.area)
    dropped = [p for p in parts if p is not main]
    log(f"marching cubes: {len(mesh.faces)} faces, components {len(parts)} (dropped areas: "
        f"{[round(p.area, 3) for p in sorted(dropped, key=lambda m: -m.area)[:5]]})")
    trimesh.smoothing.filter_taubin(main, lamb=0.5, nu=-0.53, iterations=8)
    if main.volume < 0:
        main.invert()
    return main, len(parts) - 1


def decimate(mesh, budget):
    import open3d as o3d
    m = o3d.geometry.TriangleMesh(o3d.utility.Vector3dVector(mesh.vertices), o3d.utility.Vector3iVector(mesh.faces))
    m = m.simplify_quadric_decimation(target_number_of_triangles=int(budget * 0.98))
    m.remove_degenerate_triangles(); m.remove_duplicated_triangles(); m.remove_duplicated_vertices()
    m.remove_non_manifold_edges(); m.remove_unreferenced_vertices()
    out = trimesh.Trimesh(np.asarray(m.vertices), np.asarray(m.triangles), process=True)
    out.fix_normals()
    return out


def topology(mesh):
    _, counts = np.unique(mesh.edges_sorted, axis=0, return_counts=True)
    return {"triangles": int(len(mesh.faces)), "watertight": bool(mesh.is_watertight),
            "boundary_edges": int((counts == 1).sum()), "non_manifold_edges": int((counts > 2).sum()),
            "bodies": int(len(mesh.split(only_watertight=False)))}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--case", default="1", choices=("0", "1"))
    ap.add_argument("--arch", default="upper", choices=("upper", "lower"))
    ap.add_argument("--voxel", type=float, default=P["voxel_fraction_of_H"])
    ap.add_argument("--pose", default="", help="json: fdi -> 4x4 rigid matrix (data frame); regeneration at a moved pose")
    ap.add_argument("--tag", default="", help="output tag for posed / experimental runs")
    ap.add_argument("--local-from", default="", help="local regeneration: rest volume npz of the same case/arch")
    ap.add_argument("--keep-volume", action="store_true", help="store the fine volume (for local regeneration)")
    ap.add_argument("--keep-dense", action="store_true", help="D6D-3R1: also store the dense (pre-decimation) surface")
    ap.add_argument("--grid-from", default="", help="use the lattice of this stored volume (full posed regeneration)")
    ap.add_argument("--crop", default="", help="diagnostic preview: comma list of FDI; lattice limited to a box around them")
    ap.add_argument("--crop-margin", type=float, default=1.3, help="crop box margin, in H")
    a = ap.parse_args()
    P["voxel_fraction_of_H"] = a.voxel
    paths = case_paths(a.case, a.arch)
    work = paths["work_arch"] / (a.tag or "rest")
    work.mkdir(parents=True, exist_ok=True)
    pose = {k: np.array(v) for k, v in json.loads(Path(a.pose).read_text()).items()} if a.pose else None
    log(f"case {a.case} {a.arch}{' pose ' + a.pose if pose else ''}")
    ctx, cached = build_context_cached(a.case, a.arch, pose)
    log(f"context{' (cached)' if cached else ''}: H={ctx['H']:.3f}, base level {ctx['base_level']:.2f}"
        + (f", palate rise {ctx['palate']['rise']/ctx['H']:.2f} H (capped={ctx['palate']['rise_capped']})" if "palate" in ctx else ""))
    print("   root axes (R1 tissue frame): " + ", ".join(f"{f} tilt {ctx['teeth'][f]['tilt_deg']:.0f} beta {ctx['teeth'][f]['tissue_beta']:.2f}"
                                                   for f in ctx["teeth_ids"] if ctx["teeth"][f]["tissue_beta"] > 0.01), flush=True)
    print("   cap frames (margin axis = cap normal; angle to frame axis): " + ", ".join(
        f"{f} {ctx['teeth'][f]['cap_vs_u_deg']:.0f}" for f in ctx["teeth_ids"] if ctx["teeth"][f]["cap_frame"]), flush=True)
    for (x, y), e in ctx["emb"].items():
        print(f"   {x}-{y}: contact gap {e['contact_gap']:.2f}, tip above contact {e['s_tip']/e['h']:.2f} h, "
              f"cervical above contact {e['s_cerv']/e['h']:.2f} h", flush=True)
    grid_src = a.local_from or a.grid_from
    if grid_src:
        g0 = np.load(grid_src)
        lo, vox, shape = g0["lo"], float(g0["vox"]), tuple(int(s) for s in g0["shape"])   # same lattice as rest
    else:
        lo, vox, shape = grid_spec(ctx)
    if a.crop:
        # diagnostic previews only: restrict the lattice (x, z) to a box around the named teeth;
        # the box faces are closed by marching cubes and are not anatomy
        sel = [f.strip() for f in a.crop.split(",")]
        cS = np.vstack([ctx["teeth"][f]["S"] for f in sel])
        clo, chi = cS.min(0) - a.crop_margin * ctx["H"], cS.max(0) + a.crop_margin * ctx["H"]
        i0 = np.clip(np.floor((clo - lo) / vox).astype(int), 0, np.array(shape) - 1)
        i1 = np.clip(np.ceil((chi - lo) / vox).astype(int), 0, np.array(shape) - 1)
        i0[1], i1[1] = 0, shape[1] - 1
        lo = lo + i0 * vox
        shape = tuple(int(x) for x in (i1 - i0 + 1))
    log(f"grid {tuple(shape)} = {np.prod(shape)/1e6:.1f}M voxels, voxel {vox:.4f}")
    t_field = time.time()
    if a.local_from:
        rest = g0
        moved = sorted(pose)
        ids = ctx["teeth_ids"]
        affected = set()
        for f in moved:
            k = ids.index(f)
            affected.update(ids[max(0, k - 1):k + 2])
        boxes = [(ctx["teeth"][f]["lo"] - P["local_region_margin_H"] * ctx["H"],
                  ctx["teeth"][f]["hi"] + P["local_region_margin_H"] * ctx["H"]) for f in affected]
        def region(p):
            r = np.zeros(len(p), bool)
            for blo, bhi in boxes:
                r |= np.all((p > blo) & (p < bhi), axis=1)
            return r
        def region_depth(p):
            d = np.zeros(len(p))
            for blo, bhi in boxes:
                d = np.maximum(d, np.minimum((p - blo).min(axis=1), (bhi - p).min(axis=1)))
            return d
        vol = narrow_band_volume(ctx, lo, vox, shape, region=region, rest_vol=rest["vol"], region_depth=region_depth)
        local_info = {"moved": moved, "recomputed_teeth_regions": sorted(affected),
                      "region_margin_H": P["local_region_margin_H"]}
    else:
        vol = narrow_band_volume(ctx, lo, vox, shape)
        local_info = None
    field_s = time.time() - t_field
    if a.keep_volume:
        np.savez(work / "volume.npz", vol=vol, lo=lo, vox=vox, shape=shape)
    mesh, dropped = surface_from_volume(vol, lo, vox)
    del vol
    dense = topology(mesh)
    log(f"dense surface {dense}")
    if a.keep_dense:
        mesh.export(work / "gingiva-dense.glb")
    budget = P["triangle_budget"][a.arch]
    gum = decimate(mesh, budget)
    topo = topology(gum)
    log(f"budgeted surface {topo}")
    gum.export(work / "gingiva-budget.glb")
    def ser(x):
        if isinstance(x, np.ndarray): return x.tolist()
        if isinstance(x, (np.floating, np.integer)): return x.item()
        raise TypeError(type(x))
    derived = {
        "case": a.case, "arch": a.arch, "teeth": ctx["teeth_ids"], "params": P,
        "params_sha256": hashlib.sha256(json.dumps(P, sort_keys=True).encode()).hexdigest(),
        "crown_glb_sha256": sha256(paths["crown_glb"]), "frames_sha256": sha256(paths["frames"]),
        "H": ctx["H"], "voxel": vox, "grid": list(map(int, shape)), "base_level": ctx["base_level"],
        "palate_rise_H": (ctx["palate"]["rise"] / ctx["H"]) if "palate" in ctx else None,
        "embrasures": {f"{x}-{y}": {"contact": e["contact"], "tip": e["tip"], "contact_gap": e["contact_gap"]}
                       for (x, y), e in ctx["emb"].items()},
        "margins": {f: {"phis": ctx["margins"][f][0], "t": ctx["margins"][f][1], **ctx["margins"][f][2]} for f in ctx["teeth_ids"]},
        "removed_components": dropped, "dense_topology": dense, "budget_topology": topo,
        "field_seconds": round(field_s, 1), "pose": {k: v.tolist() for k, v in pose.items()} if pose else None,
        "local_regeneration": local_info,
        "tissue_frames": {f: {"crown_axis_tilt_deg": round(ctx["teeth"][f]["tilt_deg"], 2),
                              "root_axis_beta": round(ctx["teeth"][f]["tissue_beta"], 4),
                              "cap_frame": bool(ctx["teeth"][f]["cap_frame"]),
                              "cap_normal_vs_frame_axis_deg": (round(ctx["teeth"][f]["cap_vs_u_deg"], 2)
                                                               if ctx["teeth"][f]["cap_vs_u_deg"] is not None else None)}
                          for f in ctx["teeth_ids"]},
        "crop": a.crop or None,
    }
    (work / "gingiva-params.json").write_text(json.dumps(derived, default=ser, indent=1))
    log("done")


if __name__ == "__main__":
    main()
