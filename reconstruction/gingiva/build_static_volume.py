"""D6D-2 (from D6D-1R): crown-conforming static gingiva volume, FDI 13-23,
generated directly from any case's crowns and frames (``--case 0|1``).
D6D-2 additions: margin cone, recessed alveolus taper, rounded papilla wedge
and tapered tip, blended mucogingival line, deterministic mucosal relief.

Offline generator (reconstruction virtualenv; requires numpy, scipy, trimesh,
scikit-image). It writes an intermediate marching-cubes surface in the shared
H5/GLB data frame plus the derived anatomical parameters. Blender then budgets,
presents and exports it (``static_scene.py``).

Construction (signed distance field, negative inside tissue):

* collar     - each crown dilated by a thickness that is thin at the free
               gingival margin and thickens apically: tissue conforms to the
               actual crown around its full circumference;
* papilla    - distance-sum lens between neighbouring crowns using the
               measured interproximal gap at every height, so the tissue fills
               the embrasure without bulging past the crowns;
* alveolus   - tapered root volumes along each tooth's own long axis, thinly
               covered: canine eminences and interradicular depressions;
* palate     - palatal shelf rising from the palatal margins, with an
               incisive papilla behind 11/21;
* margin     - an individually scalloped margin per tooth (zenith, pointed
               papillae, palatal margin), always kept incisal of that crown's
               own artificial cervical dome so the dome is enclosed;
* trims      - rounded cast-style base and segment trims.

Every dimension is a fraction of the tooth's own O->G length (units are
unverified). Tissue intentionally passes into the opaque crowns below the
margin; the visible margin is where the tissue surface meets enamel.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

import numpy as np
import trimesh
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes

from scipy.ndimage import map_coordinates

from gingiva_common import NEIGHBOURS, SEGMENT, case_paths
from gingiva_common import load_crowns as _load_case_crowns

# Set by main() from --case; the generator is otherwise identical for every case.
CROWN_GLB = FRAMES = WORK = None
PAIRS = (("14", "13"), ("13", "12"), ("12", "11"), ("11", "21"), ("21", "22"), ("22", "23"), ("23", "24"))
CASE = None

# Anatomical parameters: fractions of each tooth's O->G length unless noted.
P = {
    "voxel_fraction_of_mean_OG": 0.0125,
    "facial_zenith_tau": 0.94,           # facial margin height measured from O along O->G
    # D6D-2: the facial zenith also keeps the covered cervical band of each crown
    # (dome extremity to margin) within a natural range, so long artificial domes
    # (e.g. laterals) do not make the tissue creep incisally.
    "facial_cover_range": [0.06, 0.10],  # design band; the measured cover runs ~0.02-0.03 higher (rounded margin, scallop)
    "zenith_distal_shift_deg": {"11": 9, "21": 9, "13": 8, "23": 8, "12": 3, "22": 3},
    "dome_clearance": 0.05,              # margin always this far incisal of the crown's dome
    "palatal_margin_drop": 0.06,         # palatal margin below the palatal dome extremity
    "papilla_tip_above_contact": 0.07,   # tip stays gingival of the contact point
    "papilla_tip_max_height": 0.50,      # tip no more than this far incisal of the cervical line
    "scallop_exponent": 1.75,            # >1: rounded zenith, pointed papilla
    "collar_edge_thickness": 0.035,
    "collar_full_thickness": 0.10,
    "collar_ramp": 0.30,                 # convex ramp: rolled free gingival margin
    "free_groove_height": 0.15,
    "free_groove_depth": 0.007,
    "free_groove_width": 0.035,
    "papilla_facial_offset": 0.05,      # papilla face relative to the crowns' facial chord
    "papilla_palatal_offset": 0.07,
    "papilla_bulge": 0.095,              # convex fullness at the embrasure centre, mid-height
    "papilla_tip_rounding": 0.06,
    "papilla_tip_exponent": 1.5,         # <2: a gently pointed (not flat) papilla tip
    "papilla_tip_halfwidth": 0.06,
    "papilla_apical_limit": 0.18,        # wedge ends this far above the cervical line
    "papilla_apical_draw_in": 0.6,       # inward slope of the papilla faces apical of the cervical line
    "papilla_edge_round": 0.06,
    # D6D-2: tissue may exist at distance d outside a crown only gingival of the
    # margin by slope*d, so every margin is a thin edge from which the surface
    # rises; no flat ledges or overhanging shelves on the biting side.
    "margin_cone_slope": 0.5,
    "margin_cone_offset": 0.045,         # rolled free margin keeps about this thickness before the cone applies
    # D6D-2: the alveolar volume is recessed at the margin and grows smoothly to its
    # full eminence over this height, so the free and attached gingiva (collar)
    # define the margin and no step or horizontal ridge appears where bone begins.
    "alveolus_taper_depth": 0.16,
    "alveolus_taper_height": 0.50,
    "root_scale": {"13": 0.98, "23": 0.98, "default": 0.84},
    "root_length": {"13": 1.9, "23": 1.9, "default": 1.55},
    "root_taper": 0.5,
    "root_palatal_tilt": 0.22,           # alveolar facial plate converges palatally toward the apex
    "root_cover_facial": {"13": 0.05, "23": 0.05, "default": 0.05},
    "root_cover_palatal": 0.20,
    "mucosa_relief_amplitude": 0.012,    # low, irregular relief of the alveolar mucosa (fraction of mean O->G)
    "mucosa_relief_spacing": 0.42,
    "mucosa_relief_start_above_margin": 0.30,
    "mucosa_relief_seed": 20261225,
    "palate_rise": 0.95,
    "palate_lambda": 0.55,
    "palate_band": 0.30,                 # facial limit of the palatal field, buried inside crowns and collars
    "incisive_papilla": [0.20, 0.0, 0.18],    # lateral and antero-posterior extent (horizontal plane)
    "incisive_papilla_behind_margin": 0.45,
    "incisive_papilla_proud": 0.07,
    "rugae_radius": 0.065,
    "rugae_proud": 0.06,
    # (distance behind the margin at the midline, lateral length, backward sweep), fractions of mean O->G
    "rugae": [[0.58, 0.75, 0.30], [0.78, 0.90, 0.40], [0.98, 0.80, 0.45]],
    "mgj_height_above_cervical_line": 0.34,
    "mgj_depth": 0.005,
    "mgj_width": 0.07,
    "base_height_above_G": 0.75,
    "palatal_extent_behind_canines": 0.95,
    "k_collar_papilla": 0.10,
    "k_alveolus": 0.40,
    "k_palate": 0.38,
    "margin_round": 0.05,
    "trim_round": 0.06,
    "blend_sigma": 0.22,
}


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b * (1 - h) + a * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def load_crowns():
    return _load_case_crowns(CASE, SEGMENT + NEIGHBOURS)


def value_noise(pts, spacing, seed):
    """Deterministic smooth noise in [-1, 1]: cubic interpolation of a seeded lattice."""
    lo = pts.min(axis=0) - 2 * spacing
    coords = ((pts - lo) / spacing).T
    shape = np.ceil((pts.max(axis=0) - lo) / spacing).astype(int) + 4
    lattice = np.random.default_rng(seed).uniform(-1, 1, size=shape)
    out = np.empty(len(pts))
    for s in range(0, len(pts), 2_000_000):
        out[s:s + 2_000_000] = map_coordinates(lattice, coords[:, s:s + 2_000_000], order=3, mode="nearest")
    return out / 0.55  # cubic interpolation of uniform values has std ~0.3: rescale to ~[-1, 1]


def tooth_frames(meshes, frames):
    teeth = {}
    for fdi in SEGMENT + NEIGHBOURS:
        fr = frames[fdi]["frame"]
        O, G = np.array(fr["O"]), np.array(fr["G"])
        u = np.array(fr["long_axis"]); u /= np.linalg.norm(u)
        f = np.array(fr["facial"]); f -= f.dot(u) * u; f /= np.linalg.norm(f)
        m = np.cross(u, f)
        h = float(np.linalg.norm(G - O))
        V = np.asarray(meshes[fdi].vertices)
        t = (V - O) @ u
        band = V[(t > 0.78 * h) & (t < 0.95 * h)]
        c = band.mean(axis=0)
        c = O + u * ((c - O) @ u) + (c - O - u * ((c - O) @ u))  # cervical centroid
        q = band - c
        a_m = float(np.percentile(np.abs(q @ m), 95))
        a_f = float(np.percentile(np.abs(q @ f), 95))
        samples, faces = trimesh.sample.sample_surface_even(meshes[fdi], 60000, seed=7)
        normals = meshes[fdi].face_normals[faces]
        teeth[fdi] = dict(O=O, G=G, u=u, f=f, m=m, h=h, c=c, a_m=a_m, a_f=a_f,
                          S=np.asarray(samples), N=np.asarray(normals), tree=cKDTree(samples))
        # cervical dome extremity profile around the axis (72 bins)
        ang = np.arctan2((V - c) @ m, (V - c) @ f)
        bins = ((ang + np.pi) / (2 * np.pi) * 72).astype(int) % 72
        ext = np.full(72, -np.inf)
        np.maximum.at(ext, bins, t)
        for _ in range(3):  # fill empty bins, then smooth circularly
            empty = ~np.isfinite(ext)
            if empty.any():
                ext[empty] = np.maximum(np.roll(ext, 1), np.roll(ext, -1))[empty]
        ext = (np.roll(ext, 1) + 2 * ext + np.roll(ext, -1)) / 4
        teeth[fdi]["t_ext"] = ext
    return teeth


def contact_and_tip(teeth, a, b):
    A, B = teeth[a], teeth[b]
    d, j = B["tree"].query(A["S"])
    i = int(np.argmin(d))
    contact = (A["S"][i] + B["S"][j[i]]) / 2
    u = A["u"] + B["u"]; u /= np.linalg.norm(u)
    h = (A["h"] + B["h"]) / 2
    cervical = (A["G"] + B["G"]) / 2
    # Embrasure midline: from the contact toward the cervical line, centred between crowns.
    tip = contact + u * (P["papilla_tip_above_contact"] * h)
    max_incisal = cervical - u * (P["papilla_tip_max_height"] * h)
    if (tip - max_incisal) @ u < 0:
        tip = tip + u * ((max_incisal - tip) @ u)
    # local gap profile along u, used by the papilla lens
    heights = np.linspace(-0.2 * h, 1.4 * h, 33)
    sa, sb = (A["S"] - contact) @ u, (B["S"] - contact) @ u
    gaps = []
    for s in heights:
        ia, ib = np.abs(sa - s) < 0.04 * h, np.abs(sb - s) < 0.04 * h
        if ia.sum() > 20 and ib.sum() > 20:
            gaps.append(float(cKDTree(B["S"][ib]).query(A["S"][ia])[0].min()))
        else:
            gaps.append(np.nan)
    gaps = np.array(gaps)
    valid = np.isfinite(gaps)
    gaps = np.interp(heights, heights[valid], gaps[valid])
    # Interdental wedge frame: e across the embrasure (a -> b), w facial.
    e = B["c"] - A["c"]; e -= e.dot(u) * u
    E = 0.5 * float(np.linalg.norm(e)); e /= np.linalg.norm(e)
    w = np.cross(u, e)
    if w.dot(A["f"] + B["f"]) < 0:
        w = -w
    # Facial and palatal chords measured on both crowns beside the contact, per height.
    fac, pal = [], []
    for s in heights:
        fa = pa = fb = pb = np.nan
        for S, sign in ((A["S"], -1), (B["S"], 1)):
            rel = S - contact
            lat = sign * (rel @ e)
            sel = (np.abs(rel @ u - s) < 0.05 * h) & (lat > 0.12 * E) & (lat < 0.40 * E)
            if sel.sum() > 8:
                q = rel[sel] @ w
                if sign < 0:
                    fa, pa = q.max(), q.min()
                else:
                    fb, pb = q.max(), q.min()
        fac.append(0.5 * (fa + fb)); pal.append(0.5 * (pa + pb))
    fac, pal = np.array(fac), np.array(pal)
    for arr in (fac, pal):
        ok = np.isfinite(arr)
        arr[:] = np.interp(heights, heights[ok], arr[ok])
    return dict(contact=contact, tip=tip, u=u, h=h, gap_heights=heights, gaps=np.maximum(gaps, 0.0),
                contact_gap=float(d[i]), e=e, w=w, E=E, facial_chord=fac, palatal_chord=pal)


def margin_profile(teeth, fdi, embrasures):
    """Margin height (t from O) over 360 bins of angle around the tooth axis."""
    T = teeth[fdi]
    h = T["h"]
    phis = np.linspace(-np.pi, np.pi, 360, endpoint=False)
    nodes = []
    shift = np.radians(P["zenith_distal_shift_deg"].get(fdi, 0))
    tip_angles = []
    for key, e in embrasures.items():
        if fdi in key:
            v = e["tip"] - T["c"]
            ang = float(np.arctan2(v @ T["m"], v @ T["f"]))
            t_tip = float((e["tip"] - T["O"]) @ T["u"])
            other = key[0] if key[1] == fdi else key[1]
            tip_angles.append((ang, t_tip, other))
    # distal = side of the more distal neighbour (larger FDI digit)
    distal = max(tip_angles, key=lambda x: int(x[2][1]))
    zen_dir = np.sign(distal[0]) if distal[0] != 0 else 1.0
    def ext_at(phi):
        return float(np.interp(phi, np.linspace(-np.pi, np.pi, 72, endpoint=False), T["t_ext"], period=2 * np.pi))
    zen_phi = zen_dir * shift
    pal_phi = np.pi
    cov_lo, cov_hi = P["facial_cover_range"]
    zen_ext = ext_at(zen_phi)
    zen_t = zen_ext - float(np.clip(zen_ext - P["facial_zenith_tau"] * h, cov_lo * h, cov_hi * h))
    zen_t = min(zen_t, zen_ext - P["dome_clearance"] * h)
    pal_t = ext_at(pal_phi) - (P["dome_clearance"] + P["palatal_margin_drop"]) * h
    nodes = sorted([(zen_phi, zen_t, "valley"), (np.pi - 1e-6, pal_t, "valley"), (-np.pi + 1e-6, pal_t, "valley")]
                   + [(a, t, "tip") for a, t, _ in tip_angles])
    out = np.empty_like(phis)
    for k, phi in enumerate(phis):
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
        else:
            val = pal_t
        # never let the margin climb onto the artificial dome
        out[k] = min(val, ext_at(phi) - P["dome_clearance"] * h)
    return phis, out, dict(zenith_t=zen_t, palatal_t=pal_t, tips=[(float(a), float(t), o) for a, t, o in tip_angles])


def log(msg, _t0=[None]):
    import time
    if _t0[0] is None:
        _t0[0] = time.time()
    print(f"[{time.time() - _t0[0]:6.1f}s] {msg}", flush=True)


def main():
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("--voxel", type=float, default=P["voxel_fraction_of_mean_OG"],
                    help="voxel size as a fraction of mean O->G (coarser for iteration)")
    ap.add_argument("--debug-skip", default="", help="comma list of primitives to omit (diagnostics only)")
    ap.add_argument("--case", default="1", choices=("0", "1"))
    args = ap.parse_args()
    global CROWN_GLB, FRAMES, WORK, CASE
    paths = case_paths(args.case)
    CASE, CROWN_GLB, FRAMES, WORK = args.case, paths["crown_glb"], paths["frames"], paths["work"]
    P["voxel_fraction_of_mean_OG"] = args.voxel
    skip = set(filter(None, args.debug_skip.split(",")))
    log("start")
    WORK.mkdir(parents=True, exist_ok=True)
    frames = {t["fdi"]: t for t in json.loads(FRAMES.read_text())["teeth"]}
    meshes = load_crowns()
    teeth = tooth_frames(meshes, frames)
    log("tooth frames + surface samples")
    h_mean = float(np.mean([teeth[f]["h"] for f in SEGMENT]))
    embrasures = {pair: contact_and_tip(teeth, *pair) for pair in PAIRS}
    margins = {f: margin_profile(teeth, f, embrasures) for f in SEGMENT}
    log("embrasures + margin profiles")
    for (a, b), e in embrasures.items():
        print(f"   {a}-{b}: contact gap {e['contact_gap']:.2f}, tip height above contact "
              f"{(e['tip'] - e['contact']) @ e['u'] / e['h']:.2f} OG", flush=True)

    # ---- grid ----------------------------------------------------------------
    vox = P["voxel_fraction_of_mean_OG"] * h_mean
    allpts = np.vstack([teeth[f]["S"] for f in SEGMENT])
    y_base = max(teeth[f]["G"][1] for f in SEGMENT) + P["base_height_above_G"] * h_mean
    tip_y = min(e["tip"][1] for e in embrasures.values())
    z_back = min(teeth["13"]["c"][2], teeth["23"]["c"][2]) - P["palatal_extent_behind_canines"] * h_mean
    lo = np.array([allpts[:, 0].min() - 0.4 * h_mean, tip_y - 0.15 * h_mean, z_back - 0.1 * h_mean])
    hi = np.array([allpts[:, 0].max() + 0.4 * h_mean, y_base + 0.1 * h_mean, allpts[:, 2].max() + 0.35 * h_mean])
    lo -= 0.371 * vox  # never let an analytic trim plane coincide with a grid layer
    shape = np.ceil((hi - lo) / vox).astype(int) + 1
    xs, ys, zs = (lo[i] + vox * np.arange(shape[i]) for i in range(3))
    X, Y, Z = np.meshgrid(xs, ys, zs, indexing="ij")
    PTS = np.stack([X, Y, Z], axis=-1).reshape(-1, 3).astype(np.float64)
    n = len(PTS)
    log(f"grid {tuple(shape)} = {n/1e6:.1f}M voxels, voxel {vox:.3f}")

    # ---- crown signed distances (bounded) -------------------------------------
    BOUND = 0.9 * h_mean
    sdf = {}
    for fdi in SEGMENT + NEIGHBOURS:
        T = teeth[fdi]
        box = np.all((PTS > T["S"].min(0) - BOUND) & (PTS < T["S"].max(0) + BOUND), axis=1)
        idx = np.nonzero(box)[0]
        d, j = T["tree"].query(PTS[idx], distance_upper_bound=BOUND, workers=-1)
        near = np.isfinite(d)
        out = np.full(n, BOUND, dtype=np.float32)
        sel = idx[near]
        sign = np.sign(np.einsum("ij,ij->i", PTS[sel] - T["S"][j[near]], T["N"][j[near]]))
        out[sel] = (d[near] * sign).astype(np.float32)
        sdf[fdi] = out
        log(f"crown sdf {fdi}")
    # ---- per-tooth margin field, collars, roots --------------------------------
    dmin = np.min(np.stack([np.maximum(sdf[f], 0) for f in SEGMENT]), axis=0)
    wsum = np.zeros(n, np.float32); cut = np.zeros(n, np.float32)
    hsum = np.zeros(n, np.float32); fsum = np.zeros(n, np.float32); asum = np.zeros(n, np.float32)
    collar = np.full(n, 1e3, np.float32); alveolus = np.full(n, 1e3, np.float32)
    for fdi in SEGMENT:
        T = teeth[fdi]; h = T["h"]
        rel = PTS - T["c"]
        t = (PTS - T["O"]) @ T["u"]
        phi = np.arctan2(rel @ T["m"], rel @ T["f"])
        phis, prof, _ = margins[fdi]
        M = np.interp(phi, phis, prof, period=2 * np.pi)
        above = t - M  # height above this tooth's margin
        w = np.exp(-(np.maximum(sdf[fdi], 0) - dmin) / (P["blend_sigma"] * h)).astype(np.float32)
        wsum += w; cut += w * (M - t).astype(np.float32)
        # blended fields: normalised height above the cervical line, facial-ness and
        # height above the margin (for the mucogingival line and the mucosal relief)
        facial = np.clip((rel @ T["f"]) / (T["a_f"] + 0.2 * h), 0, 1)
        hsum += w * ((t - h) / h).astype(np.float32)
        fsum += w * facial.astype(np.float32)
        asum += w * (above / h).astype(np.float32)
        ramp = np.clip(above / (P["collar_ramp"] * h), 0, 1)
        ramp = 1 - (1 - ramp) ** 3  # convex: a rolled, not wedge-shaped, free margin
        thick = (P["collar_edge_thickness"] + (P["collar_full_thickness"] - P["collar_edge_thickness"]) * ramp) * h
        groove = P["free_groove_depth"] * h * np.exp(-((above - P["free_groove_height"] * h) / (P["free_groove_width"] * h)) ** 2)
        collar = np.minimum(collar, (sdf[fdi] - thick + groove).astype(np.float32))
        # root volume: tapered elliptical cone from the cervical centroid, tilted palatally
        L = P["root_length"].get(fdi, P["root_length"]["default"]) * h
        ur = T["u"] - P["root_palatal_tilt"] * T["f"]; ur /= np.linalg.norm(ur)
        fr_ = T["f"] - T["f"].dot(ur) * ur; fr_ /= np.linalg.norm(fr_)
        s = rel @ ur
        k = 1 - P["root_taper"] * np.clip(s / L, 0, 1)
        rs = P["root_scale"].get(fdi, P["root_scale"]["default"])
        am, af = rs * T["a_m"] * k, rs * T["a_f"] * k
        fx = rel @ fr_
        rr = np.sqrt(((rel @ T["m"]) / am) ** 2 + (fx / af) ** 2)
        root = (rr - 1) * np.minimum(am, af)
        root = np.maximum(root, s - L)  # rounded-off apex region (trimmed by base anyway)
        # facial-to-palatal cover thickness changes smoothly around the root (no step)
        blend = np.clip(0.5 + fx / (2.0 * af), 0, 1)
        blend = blend * blend * (3 - 2 * blend)
        cf = P["root_cover_facial"].get(fdi, P["root_cover_facial"]["default"])
        cover = (P["root_cover_palatal"] + (cf - P["root_cover_palatal"]) * blend) * h
        # the alveolar volume is recessed at this tooth's margin and grows smoothly apically
        xs_ = np.clip(above / (P["alveolus_taper_height"] * h), 0, 1)
        recess = P["alveolus_taper_depth"] * h * (1 - xs_ * xs_ * (3 - 2 * xs_))
        root = root - cover + recess
        alveolus = smin(alveolus, root.astype(np.float32), P["k_alveolus"] * h_mean)
    wsafe = np.maximum(wsum, 1e-9)
    cut /= wsafe; H = hsum / wsafe; facial_b = fsum / wsafe; above_b = asum / wsafe
    # mucogingival junction: a quiet line at a smooth blended height above the cervical line
    mgj = (P["mgj_depth"] * h_mean * facial_b
           * np.exp(-((H - P["mgj_height_above_cervical_line"]) / P["mgj_width"]) ** 2)).astype(np.float32)
    # irregular low relief of the alveolar mucosa (facial, apical of the attached gingiva)
    s0 = P["mucosa_relief_start_above_margin"]
    fade = np.clip((above_b - s0) / 0.25, 0, 1)
    fade = fade * fade * (3 - 2 * fade)
    relief_m = (P["mucosa_relief_amplitude"] * h_mean * facial_b * fade
                * value_noise(PTS, P["mucosa_relief_spacing"] * h_mean, P["mucosa_relief_seed"])).astype(np.float32)
    # thin-edge margin: the cut rises with distance outside the nearest crown
    d_off = P["margin_cone_offset"] * h_mean
    xh = dmin - d_off
    cone = 0.5 * (xh + np.sqrt(xh * xh + (0.03 * h_mean) ** 2))  # smooth hinge: no crease where the cone starts
    cut = (cut + P["margin_cone_slope"] * cone).astype(np.float32)
    log("margin field, collars, alveolus")

    # ---- papillae: interdental wedge bounded by measured facial/palatal chords ---
    # The wedge spans crown centre to crown centre (its interior is hidden inside
    # the opaque crowns); its facial and palatal faces follow chords measured on
    # both neighbouring crowns at every height, with a gentle convex fullness.
    papilla = np.full(n, 1e3, np.float32)
    tip_cuts = []
    for (a, b), e in embrasures.items():
        rel = PTS - e["contact"]
        s = rel @ e["u"]; lat = rel @ e["e"]; q = rel @ e["w"]
        fac = np.interp(s, e["gap_heights"], e["facial_chord"])
        pal = np.interp(s, e["gap_heights"], e["palatal_chord"])
        x = np.clip(lat / (0.9 * e["E"]), -1, 1)
        s_tip = (e["tip"] - e["contact"]) @ e["u"]
        s_cerv = (0.5 * (teeth[a]["G"] + teeth[b]["G"]) - e["contact"]) @ e["u"]
        v = np.clip((s - s_tip) / max(s_cerv - s_tip, 1e-6), 0, 1)
        full = (1 - x * x) * np.sin(np.pi * np.clip(0.15 + 0.85 * v, 0, 1)) ** 0.6  # fullest mid-height
        # D6D-2: apical of the cervical line the papilla faces draw inward, so the papilla
        # merges into the alveolar surface instead of ending in a horizontal ledge
        draw_in = P["papilla_apical_draw_in"] * np.maximum(s - (s_cerv - 0.10 * e["h"]), 0)
        fac = fac + (P["papilla_facial_offset"] + P["papilla_bulge"] * full) * e["h"] - draw_in
        pal = pal - (P["papilla_palatal_offset"] + P["papilla_bulge"] * full) * e["h"] + draw_in
        kw = P["papilla_edge_round"] * e["h"]  # D6D-2: rounded wedge edges (no vertical creases)
        wedge = smax(smax(np.abs(lat) - 0.9 * e["E"], q - fac, kw), pal - q, kw)
        # stop above the cervical line; the alveolus takes over apically
        wedge = smax(wedge, s - (s_cerv + P["papilla_apical_limit"] * e["h"]), 0.22 * e["h"])
        papilla = np.minimum(papilla, wedge.astype(np.float32))
        # rounded papilla tip: within the embrasure the margin rises gently away from the midline
        half = 0.5 * float(np.interp(s_tip, e["gap_heights"], e["gaps"])) + P["papilla_tip_halfwidth"] * e["h"]
        inside = (np.abs(lat) < half) & (s < s_tip + 0.3 * e["h"])
        rise = P["papilla_tip_rounding"] * e["h"] * np.abs(lat / half) ** P["papilla_tip_exponent"]
        tipcut = np.where(inside, (s_tip + rise) - s, -1e3).astype(np.float32)
        tip_cuts.append(tipcut)

    # ---- palate ------------------------------------------------------------------
    qs = []
    for fdi in SEGMENT:
        T = teeth[fdi]
        pal_t = margins[fdi][2]["palatal_t"]
        q = T["c"] - T["f"] * (T["a_f"] + 0.05 * T["h"])
        q = q + T["u"] * (pal_t + 0.10 * T["h"] - (q - T["O"]) @ T["u"])
        qs.append(q)
    qs = np.array(qs)
    chord = np.r_[0, np.cumsum(np.linalg.norm(np.diff(qs[:, [0, 2]], axis=0), axis=1))]
    spl = CubicSpline(chord, qs, bc_type="natural")
    ss = np.linspace(-0.8 * h_mean, chord[-1] + 0.8 * h_mean, 1500)
    curve = spl(ss)
    tang = spl(ss, 1)
    tree2 = cKDTree(curve[:, [0, 2]])
    d2, j2 = tree2.query(PTS[:, [0, 2]], workers=-1)
    centre = qs[:, [0, 2]].mean(axis=0)
    tvec = tang[j2][:, [0, 2]]
    rvec = PTS[:, [0, 2]] - curve[j2][:, [0, 2]]
    cross = tvec[:, 0] * rvec[:, 1] - tvec[:, 1] * rvec[:, 0]
    cref_r = centre - curve[len(curve) // 2][[0, 2]]
    cref = tang[len(curve) // 2][0] * cref_r[1] - tang[len(curve) // 2][2] * cref_r[0]
    d_in = d2 * np.sign(cross) * np.sign(cref)  # + toward the palate
    lam = P["palate_lambda"] * h_mean
    rise = P["palate_rise"] * h_mean
    def palate_height(base_y, din):
        # vault rising palatally; toward the teeth the shelf keeps descending with the same
        # slope (C1 at the spline), so it meets the crowns at the palatal margin with no ledge
        return base_y + np.where(din > 0, rise * (1 - np.exp(-np.maximum(din, 0) / lam)), rise / lam * din)
    y_pal = palate_height(curve[j2][:, 1], d_in)
    slope = np.where(d_in > 0, rise / lam * np.exp(-np.maximum(d_in, 0) / lam), rise / lam)
    palate = smax((y_pal - PTS[:, 1]) / np.sqrt(1 + slope ** 2), -(d_in + P["palate_band"] * h_mean), 0.1 * h_mean)

    # incisive papilla: a low teardrop on the palatal slope behind 11/21
    mid_xz = ((qs[2] + qs[3]) / 2)[[0, 2]]
    inward = centre - mid_xz; inward /= np.linalg.norm(inward)
    # Surface relief is applied as smooth displacement of the palatal field, so it
    # follows the curved palatal slope instead of sitting on it as a separate solid.
    xz = PTS[:, [0, 2]]
    ip_xz = mid_xz + inward * P["incisive_papilla_behind_margin"] * h_mean
    rx, _ry, rz = (np.array(P["incisive_papilla"]) * h_mean)
    along = (xz - ip_xz) @ inward
    across = (xz - ip_xz) @ np.array([inward[1], -inward[0]])
    width = rx * (1 - 0.3 * np.clip(along / rz, -1, 1))  # teardrop: narrower posteriorly
    relief = P["incisive_papilla_proud"] * h_mean * np.exp(-(across / width) ** 2 - (along / rz) ** 2)
    # palatal rugae: short wavy ridges radiating laterally and backwards from the
    # incisive papilla, lower and narrower toward their lateral ends
    ridge_xz, ridge_v = [], []
    lateral = np.array([1.0, 0.0])
    for k_r, (start, length, back_off) in enumerate(P["rugae"]):
        for side in (-1, 1):
            for v in np.linspace(0, 1, 120):
                wave = 0.06 * np.sin(v * 2.2 * np.pi + 1.3 * k_r + (0.7 if side > 0 else 0.0))
                ridge_xz.append(mid_xz + inward * (start + back_off * v + wave) * h_mean
                                + side * lateral * (0.16 + length * v) * h_mean)
                ridge_v.append(v)
    ridge_v = np.array(ridge_v)
    rd, ri = cKDTree(np.array(ridge_xz)).query(xz, distance_upper_bound=0.5 * h_mean, workers=-1)
    rd = np.where(np.isfinite(rd), rd, 0.5 * h_mean)
    v_near = ridge_v[np.minimum(ri, len(ridge_v) - 1)]
    fade = 1.0 - 0.7 * v_near
    radius = P["rugae_radius"] * h_mean * (1.0 - 0.45 * v_near)
    relief = relief + P["rugae_proud"] * h_mean * fade * np.exp(-(rd / radius) ** 2)
    palate = palate - (relief * (d_in > 0)).astype(np.float32)

    # ---- assemble ------------------------------------------------------------------
    big = np.full(n, 1e3, np.float32)
    if "papilla" in skip: papilla = big
    if "alveolus" in skip: alveolus = big
    if "palate" in skip: palate = big
    tissue = smin(collar, papilla, P["k_collar_papilla"] * h_mean)
    tissue = smin(tissue, alveolus, P["k_alveolus"] * h_mean)
    tissue = smin(tissue, palate.astype(np.float32), P["k_palate"] * h_mean)
    tissue = smax(tissue, cut, P["margin_round"] * h_mean)
    for tc in tip_cuts:
        tissue = smax(tissue, tc, 0.5 * P["margin_round"] * h_mean)
    tissue = tissue + mgj + relief_m
    # cast-style trims: base, segment ends through the distal embrasures, palatal back
    r = P["trim_round"] * h_mean
    tissue = smax(tissue, (PTS[:, 1] - y_base).astype(np.float32), r)
    for pair, sign_fdi in ((("14", "13"), "13"), (("23", "24"), "23")):
        e = embrasures[pair]
        nrm = teeth[pair[0]]["c"] - teeth[pair[1]]["c"] if sign_fdi == "13" else teeth[pair[1]]["c"] - teeth[pair[0]]["c"]
        nrm[1] = 0; nrm /= np.linalg.norm(nrm)
        tissue = smax(tissue, ((PTS - e["tip"]) @ nrm).astype(np.float32), r)
    tissue = smax(tissue, (z_back - PTS[:, 2]).astype(np.float32), r)

    log("assembled field")
    vol = tissue.reshape(tuple(shape))
    vol[0, :, :] = vol[-1, :, :] = vol[:, 0, :] = vol[:, -1, :] = vol[:, :, 0] = vol[:, :, -1] = 1.0
    verts, faces, _n, _v = marching_cubes(vol, level=0.0, spacing=(vox, vox, vox))
    verts += lo
    mesh = trimesh.Trimesh(verts, faces[:, ::-1], process=True)
    parts = mesh.split(only_watertight=False)
    mesh = max(parts, key=lambda m: m.area)
    dropped = sorted((p for p in parts if p is not mesh), key=lambda m: -m.area)
    for p in dropped[:5]:
        log(f"   dropped fragment area={p.area:.3f} centroid={np.round(p.centroid, 2)}")
    edges = mesh.edges_sorted
    _, counts = np.unique(edges, axis=0, return_counts=True)
    log(f"   main surface: boundary edges={int((counts == 1).sum())}, non-manifold edges={int((counts > 2).sum())}")
    trimesh.smoothing.filter_taubin(mesh, lamb=0.5, nu=-0.53, iterations=8)
    if mesh.volume < 0:
        mesh.invert()
    log(f"surface: {len(mesh.vertices)} v, {len(mesh.faces)} f, components dropped={len(parts)-1}, watertight={mesh.is_watertight}")
    mesh.export(WORK / "gingiva-raw.glb")

    def ser(x):
        if isinstance(x, np.ndarray): return x.tolist()
        if isinstance(x, (np.floating,)): return float(x)
        raise TypeError(type(x))
    params_blob = json.dumps(P, sort_keys=True).encode()
    derived = {
        "case": CASE,
        "params": P,
        "params_sha256": hashlib.sha256(params_blob).hexdigest(),
        "crown_glb_sha256": hashlib.sha256(CROWN_GLB.read_bytes()).hexdigest(),
        "frames_sha256": hashlib.sha256(FRAMES.read_bytes()).hexdigest(),
        "mean_OG": h_mean, "voxel": vox, "base_y": y_base,
        "embrasures": {f"{a}-{b}": {"contact": e["contact"], "tip": e["tip"], "contact_gap": e["contact_gap"]}
                       for (a, b), e in embrasures.items()},
        "margins": {f: {"phis": margins[f][0], "t": margins[f][1], **margins[f][2]} for f in SEGMENT},
        "removed_components": len(parts) - 1,
    }
    (WORK / "gingiva-params.json").write_text(json.dumps(derived, default=ser, indent=1))


if __name__ == "__main__":
    main()
