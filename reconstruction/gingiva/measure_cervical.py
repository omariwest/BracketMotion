"""D6D-3R2 independent cervical measurements (frame-independent; informative, not a validator check).

    python measure_cervical.py --case 0 --arch lower --mesh a.glb [--mesh b.glb ...] [--teeth 43,44,45] [--json out]

Per tooth, measured in the arch-vertical frame and against the crown's own geometry, so the result does not
depend on the (unverified, protected) frame axes:

* cap_exposed: fraction of the crown's synthetic cervical cap that is not covered by tissue. The cap is the
  set of dense crown samples facing apically along the cap normal (n.n_cap > 0.8) within 0.30 h of the
  apical-most extent (build_full_arch.cap_normal). A visible cap = an artificial crown closure.
* cover_<sector>: per 90-deg sector around the cervical centroid (facial, mesial, lingual, distal), the
  fraction of the crown's vertical height (occlusal-most to apical-most along the arch vertical) that the
  tissue covers, from the apical end up to the highest covered sample in that sector (tissue climbing the
  crown); median over the sector's 5-deg bins.
* climb_<sector>: [median, p90] over the sector's 5-deg bins around the cap normal of (highest tissue-covered
  crown sample - cap rim), in the tooth's own O->G (h), measured along the cap normal. 0 = tissue ends at the
  cervical closure; positive = tissue covers the crown wall above it (natural cuff ~0.1-0.2 h; climbing well
  beyond); negative = the rim is exposed. Teeth without a detected cap (incisors, canines) report none.
* covered_crown_area: fraction of crown surface samples covered by tissue.
"""
import argparse
import json
from pathlib import Path

import numpy as np
import trimesh

from arch_common import ARCH_TEETH, load_crowns, load_frames
from build_full_arch import cap_normal
from gingiva_common import winding_inside
from validate_static_gingiva import load_gum


def tooth_metrics(crown, fr, g, gum):
    S, fi = trimesh.sample.sample_surface_even(crown, 20000, seed=21)
    S = np.asarray(S); N = crown.face_normals[fi]
    h = float(np.linalg.norm(np.array(fr["G"]) - np.array(fr["O"])))
    n_cap = cap_normal(S, N, g, h)
    cov = winding_inside(gum.vertices, gum.faces, S)
    tg = S @ g
    out = {}
    if n_cap is not None:
        tc = S @ n_cap
        cap = (N @ n_cap > 0.8) & (tc > tc.max() - 0.30 * h)
        out["cap_samples"] = int(cap.sum())
        out["cap_exposed"] = round(float((cap & ~cov).sum() / max(cap.sum(), 1)), 4)
        # climb above the cervical closure, in the crown's own cap frame (independent of the frame axis):
        # per 5-deg bin around n_cap, highest covered crown sample minus the cap rim (highest cap sample),
        # in h; sector values = median and 90th percentile over the sector's bins
        a = (tc.max() - tc) / h
        fc = np.array(fr["facial"], float); fc -= (fc @ n_cap) * n_cap; fc /= np.linalg.norm(fc)
        mc = np.cross(n_cap, fc)
        cc = S[cap].mean(0) if cap.any() else S.mean(0)
        angc = np.degrees(np.arctan2((S - cc) @ mc, (S - cc) @ fc))
        mdc = np.array(fr["mesiodistal"], float)
        dang_c = float(np.degrees(np.arctan2(mdc @ mc, mdc @ fc)))
        climbs = {}
        for b0 in range(-180, 180, 5):
            sel = (angc >= b0) & (angc < b0 + 5)
            if not (sel & cap).any() or not (sel & cov).any():
                continue
            climbs[b0 + 2.5] = float(a[sel & cov].max() - a[sel & cap].max())
        for name, centre in (("facial", 0.0), ("lingual", 180.0), ("distal", dang_c), ("mesial", dang_c + 180.0)):
            v = [c for b, c in climbs.items() if abs((b - centre + 180) % 360 - 180) < 45]
            out[f"climb_{name}"] = [round(float(np.median(v)), 3), round(float(np.percentile(v, 90)), 3)] if v else None
    else:
        out["cap_samples"], out["cap_exposed"] = 0, None
    top, bot = tg.min(), tg.max()                 # occlusal-most, apical-most along g
    height = bot - top
    c = S[tg > bot - 0.25 * height].mean(0)
    f = np.array(fr["facial"], float); f -= (f @ g) * g; f /= np.linalg.norm(f)
    md = np.array(fr["mesiodistal"], float); md -= (md @ g) * g; md /= np.linalg.norm(md)
    m = np.cross(g, f)
    ang = np.degrees(np.arctan2((S - c) @ m, (S - c) @ f))
    dang = float(np.degrees(np.arctan2(md @ m, md @ f)))        # distal direction
    rel = (ang - dang + 180) % 360 - 180                          # 0 = distal
    sectors = {"distal": 0, "lingual": None, "mesial": 180, "facial": None}
    fang = float((0 - dang + 180) % 360 - 180)                    # facial direction in rel
    sectors["facial"] = fang; sectors["lingual"] = (fang + 360) % 360 - 180
    for name, centre in sectors.items():
        d = (rel - centre + 180) % 360 - 180
        vals = []
        for b0 in range(-45, 45, 5):
            sel = (d >= b0) & (d < b0 + 5)
            if not sel.any():
                continue
            cs = sel & cov
            vals.append(0.0 if not cs.any() else float((bot - tg[cs].min()) / height))
        out[f"cover_{name}"] = round(float(np.median(vals)), 4) if vals else None
    out["covered_crown_area"] = round(float(cov.mean()), 4)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--case", default="0"); ap.add_argument("--arch", default="lower")
    ap.add_argument("--mesh", action="append", required=True); ap.add_argument("--label", action="append")
    ap.add_argument("--teeth", default=""); ap.add_argument("--json", default="")
    a = ap.parse_args()
    ids = [t for t in a.teeth.split(",") if t] or list(ARCH_TEETH[a.arch])
    frames = load_frames(a.case); crowns = load_crowns(a.case, ids)
    g = np.array([0, 1.0 if a.arch == "upper" else -1.0, 0])
    labels = a.label or [Path(m).parent.name + "/" + Path(m).name for m in a.mesh]
    res = {}
    for lab, mp in zip(labels, a.mesh):
        gum = load_gum(Path(mp))
        res[lab] = {f: tooth_metrics(crowns[f], frames[f], g, gum) for f in ids}
    keys = ["cap_exposed", "cover_facial", "cover_lingual", "cover_mesial", "cover_distal", "covered_crown_area"]
    ck = ["climb_facial", "climb_lingual", "climb_mesial", "climb_distal"]
    print("tooth  " + "  ".join(f"{k:>13s}" for k in keys) + "  " + "  ".join(f"{k + ' p90':>18s}" for k in ck))
    for f in ids:
        for lab in labels:
            r = res[lab][f]
            print(f"{f} {lab[:6]:6s} " + "  ".join(f"{(r[k] if r[k] is not None else float('nan')):13.3f}" for k in keys) + "  "
                  + "  ".join(f"{(r.get(k) or [float('nan')] * 2)[1]:18.3f}" for k in ck))
    if a.json:
        Path(a.json).write_text(json.dumps({"case": a.case, "arch": a.arch, "results": res,
                                            "definitions": __doc__}, indent=1))


if __name__ == "__main__":
    main()
