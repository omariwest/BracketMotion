"""D6D-3R2 diagnostic: orientation of each crown's artificial cervical closing surface (read-only).

    python diagnose_caps.py --case 0 --arch lower [--json out.json]

The reconstructed crowns are closed meshes: the cervical end is a synthetic cap, not anatomy.
For each tooth this reports the cap's own plane (area-weighted mean normal of crown faces facing
apically, n.g_arch > 0.5, within 0.30 h of the crown's apical-most extent along that direction)
and compares three axes:

* the clinical frame long axis u (frames are protected and unchanged);
* the arch vertical g (the R1 tissue frame blends u towards g, molars only);
* the cap normal n_cap (geometry of the protected crown itself).

The angle u vs n_cap says how far a margin designed along u is inclined to the crown's actual
cervical end: a margin plane inclined to the cap by alpha drops by about tan(alpha) x the cap
radius on one side (exposed cap) and rises on the other (tissue climbing the crown).
"""
import argparse
import json

import numpy as np
import trimesh

from arch_common import ARCH_TEETH, family, load_crowns, load_frames


def cap_plane(mesh, g, h):
    n = mesh.face_normals; a = mesh.area_faces; c = mesh.triangles_center
    t = c @ g
    down = n @ g > 0.5
    sel = down & (t > t.max() - 0.30 * h)
    if sel.sum() < 3:
        return None
    nc = (n[sel] * a[sel, None]).sum(0); nc /= np.linalg.norm(nc)
    flat = sel & (n @ nc > 0.95)                      # the flat cap proper (within ~18 deg of its mean normal)
    rim = c[sel]
    tt = (rim - rim.mean(0)) @ nc
    return dict(n=nc, area_frac=float(a[flat].sum() / a.sum()), flat_frac_of_down=float(a[flat].sum() / max(a[sel].sum(), 1e-9)),
                planarity_h=float((np.percentile(tt, 95) - np.percentile(tt, 5)) / h))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--case", default="0"); ap.add_argument("--arch", default="lower"); ap.add_argument("--json", default="")
    a = ap.parse_args()
    frames = load_frames(a.case); ids = ARCH_TEETH[a.arch]
    meshes = load_crowns(a.case, ids)
    g = np.array([0, 1.0 if a.arch == "upper" else -1.0, 0])
    rows = {}
    for f in ids:
        fr = frames[f]
        u = np.array(fr["long_axis"], float); u /= np.linalg.norm(u)
        h = float(np.linalg.norm(np.array(fr["G"]) - np.array(fr["O"])))
        cp = cap_plane(meshes[f], g, h)
        deg = lambda x, y: round(float(np.degrees(np.arccos(np.clip(x @ y, -1, 1)))), 1)
        rows[f] = {"family": family(f), "h": round(h, 3), "u_vs_g_deg": deg(u, g),
                   "cap_vs_g_deg": deg(cp["n"], g) if cp else None, "u_vs_cap_deg": deg(u, cp["n"]) if cp else None,
                   "cap_area_fraction": round(cp["area_frac"], 3) if cp else None,
                   "cap_flat_fraction": round(cp["flat_frac_of_down"], 3) if cp else None,
                   "cap_normal": [round(float(x), 4) for x in cp["n"]] if cp else None}
        print(f, json.dumps({k: v for k, v in rows[f].items() if k != "cap_normal"}))
    if a.json:
        with open(a.json, "w") as fh:
            json.dump({"case": a.case, "arch": a.arch, "teeth": rows}, fh, indent=1)


if __name__ == "__main__":
    main()
