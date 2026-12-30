"""V1-03 step 1: is the viewer's model really the documented fit, converted once and correctly?
  python provenance.py [records dir]     (records: the pinned public repository, optional)
"""
import sys
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from common import *

records = Path(sys.argv[1]) if len(sys.argv) > 1 else None
OTHER_FITS = {"52b94a7b": "18C3C five-photo refit, case 0", "68817877": "v108 five-photo refit, case 0", "692c8e6b": "rollback rerun of v108"}
fails = 0


def check(name, ok, note=""):
    global fails
    fails += not ok
    print(f"  {'ok  ' if ok else 'FAIL'} {name}{'  ' + note if note else ''}")


def distance(crowns, clouds, teeth):
    return np.array([np.median(cKDTree(clouds[f]).query(crowns[f].vertices)[0]) for f in teeth])


F, C = {}, {}
for case in (0, 1):
    F[case], C[case] = fit(case), viewer_crowns(case)
for case in (0, 1):
    f, crowns, man = F[case], C[case], manifest(case)
    h5 = REPO / f"reconstruction/upstream/demo-tag={case}.h5"
    print(f"case {case}")
    digest = sha(h5)
    check("H5 is the file the frame manifest names", digest == man["h5_sha256"], digest[:12])
    check("GLB is the file the frame manifest names", sha(REPO / f"public/appliance-preview/case{case}.glb") == man["glb_sha256"])
    check("H5 is not one of our own five-photo refits", digest[:8] not in OTHER_FITS)
    if records:
        check("H5 equals the published demonstration fit at the pinned commit", sha(records / f"demo/h5/demo-tag={case}.h5") == digest)
    check("RELA_R / RELA_T equal the manifest", np.allclose(f["RELA_R"], man["lower_relative_rotation"]) and np.allclose(f["RELA_T"], man["lower_relative_translation"]))
    R = f["RELA_R"]
    check("RELA_R is a proper rotation, no scale or mirror", np.allclose(R @ R.T, np.eye(3), atol=1e-6) and np.linalg.det(R) > 0.999999)

    clouds = fit_clouds(f)
    right = distance(crowns, clouds, FDI_ORDER)
    check("all 28 crowns lie on their own fitted cloud", right.max() < 0.2, f"median distance {right.min():.3f} to {right.max():.3f}")
    # Identity: each crown must be nearest to its own cloud, not to a neighbour or its mirror tooth.
    nearest = {t: min(FDI_ORDER, key=lambda k: np.median(cKDTree(clouds[k]).query(crowns[t].vertices[::7])[0])) for t in FDI_ORDER}
    check("every crown's best match among all 28 clouds is its own FDI number", all(a == b for a, b in nearest.items()))
    ratio = [np.ptp(crowns[t].vertices, 0) / np.ptp(clouds[t], 0) for t in FDI_ORDER]
    check("size kept by export (crown / cloud extents)", 0.97 < np.min(ratio) and np.max(ratio) < 1.05, f"{np.min(ratio):.3f} to {np.max(ratio):.3f}")
    worst = max(np.linalg.norm(cKDTree(crowns[t].vertices).query(clouds[t])[0], np.inf) for t in FDI_ORDER)
    print(f"       largest gap from any fitted point to the drawn crown: {worst:.3f}")

    print("  negative controls (each must fail to match)")
    for times in (0, 2):
        bad = clouds | {t: pose_lower(f["LOWER_PRED"][i], f, times) for i, t in enumerate(LOWER)}
        d = distance(crowns, bad, LOWER)
        check(f"lower pose applied {times} times is rejected", d.min() > 1.0, f"{d.min():.2f} to {d.max():.2f}")
    inv = clouds | {t: f["LOWER_PRED"][i] @ R.T + f["RELA_T"] for i, t in enumerate(LOWER)}
    d = distance(crowns, inv, LOWER)
    print(f"       lower rotation transposed: {d.min():.2f} to {d.max():.2f} (correct pose {right[14:].min():.2f} to {right[14:].max():.2f})")
    mirrored = {t: clouds[t] * [-1, 1, 1] for t in FDI_ORDER}
    d = distance(crowns, mirrored, FDI_ORDER)
    check("left-right mirror is rejected", np.median(d) > 1.0, f"median {np.median(d):.2f}, least {d.min():.2f}")
    d = distance(crowns, fit_clouds(F[1 - case]), FDI_ORDER)
    check("the other case's fit is rejected", np.median(d) > 0.4, f"median {np.median(d):.2f}, least {d.min():.2f}")
    print(f"       the 0.5 limit in appliance_frames.py passes {int((d <= 0.5).sum())} of 28 teeth of the wrong case")

    # Does the stored geometry follow from the stored fit parameters? (scale, rotation, translation per tooth)
    mu = np.vstack([f["UPPER_INIT"], f["LOWER_INIT"]]); pred = np.vstack([f["UPPER_PRED"], f["LOWER_PRED"]]); err = []
    for i in range(28):
        s, Rr, t = similarity(mu[i], pred[i])
        err.append(abs(s - f["SCALES"][i]))
    print(f"       template-to-fit scale versus stored SCALES: largest difference {max(err):.3f} (the rest is shape change)")
    if records:
        A = author_crowns(records, case, f)
        d = np.array([np.median(cKDTree(A[t].vertices).query(crowns[t].vertices)[0]) for t in FDI_ORDER])
        check("our crowns match the authors' own mesh export of the same fit", d.max() < 0.12, f"median distance up to {d.max():.3f}")
print("FAILED" if fails else "all provenance checks passed")
sys.exit(bool(fails))
