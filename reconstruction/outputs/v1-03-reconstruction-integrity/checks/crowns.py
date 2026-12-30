"""V1-03 step 2, stages A and B: crowns alone, then crowns in the registered original bite. No appliances.
  python crowns.py <records dir> <case> <overlaps | placement | teeth | cause>

The reference meshes are the ones the authors measured their own fit against. Each reference arch is
centred on its own origin, so it can test tooth shape and same-arch relations but NOT the bite.
"""
import sys

import numpy as np

from common import *
from export_emopt import poisson_tooth_mesh

records, case, section = Path(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
F, V, R = fit(case), viewer_crowns(case), reference_crowns(records, case)
clouds = fit_clouds(F, posed=False)
frames = {int(k["fdi"]): {n: np.array(v) for n, v in k["frame"].items()} for k in manifest(case)["teeth"]}
KEY = {0: ((21, 31), (43, 44)), 1: ((27, 37), (43, 44))}[case]


def solid(points):
    m = poisson_tooth_mesh(points, 10000)
    return trimesh.Trimesh(np.asarray(m.vertices), np.asarray(m.triangles), process=False)


def place(meshes, use=lambda f: True, scale=True, fixed=None):
    """Reference crowns onto the fitted arches: one similarity per arch, then the H5 bite for the lower arch."""
    out, sizes = {}, []
    for teeth in (UPPER, LOWER):
        s, Rr, t = register({f: np.asarray(meshes[f].vertices)[::3] * (fixed or 1) for f in teeth if use(f)}, {f: clouds[f] for f in teeth if use(f)}, scale=scale)
        for f in teeth:
            m = meshes[f].copy(); p = s * np.asarray(m.vertices) * (fixed or 1) @ Rr + t
            m.vertices = p if upper(f) else pose_lower(p, F); out[f] = m
        sizes.append(s * (fixed or 1))
    return out, sizes


def same_arch(M):
    return {k: d for teeth in (UPPER, LOWER) for k, d in overlaps({f: M[f] for f in teeth}, .5)[1].items()}


print(f"===== case {case}, {section} =====")
P, sizes = place(R)

if section == "overlaps":
    A = author_crowns(records, case, F)
    print("viewer crowns against the authors' own export of the same fit: largest vertex distance",
          f"{max(cKDTree(A[f].vertices).query(V[f].vertices)[0].max() for f in FDI_ORDER):.4f}")
    opp, adj = overlaps(V)
    radj = same_arch(R)
    print("\nSAME ARCH, unaffected by the bite")
    print("  viewer crowns    ", listing(adj))
    print("  reference crowns ", listing(radj))
    print("  pairs overlapping by more than 0.2: viewer", sum(d > .2 for d in adj.values()), "| reference", sum(d > .2 for d in radj.values()))
    print("\nOPPOSING, registered original bite")
    print("  viewer crowns    ", listing(opp))
    popp, _ = overlaps(P)
    print("  reference crowns on the fitted arches, same bite", listing(popp))
    print(f"  reference to fit scale: upper {sizes[0]:.4f}, lower {sizes[1]:.4f}")

    other = reference_crowns(records, 1 - case)
    gap = lambda M: np.mean([np.abs(signed(scene(M[f]), V[f].vertices[::5])).mean() for f in FDI_ORDER])
    print(f"\nCONTROL mean surface distance, fit to its own reference {gap(P):.3f}, to the other case's reference {gap(place(other)[0]):.3f}")

if section == "placement":
    print("\nDOES THAT DEPEND ON HOW THE REFERENCE IS PLACED?")
    ways = {"all teeth": {}, "anterior teeth only (1 to 3)": dict(use=lambda f: f % 10 <= 3), "posterior teeth only (4 to 7)": dict(use=lambda f: f % 10 >= 4),
            "without second molars": dict(use=lambda f: f % 10 < 7), "one scale for both arches": dict(scale=False, fixed=float(np.mean(sizes)))}
    a, b = KEY[0]
    for name, kw in ways.items():
        Q, z = place(R, **kw); po = {p: depth(Q[p[0]], Q[p[1]]) for p in ((a, b), (11, 41), (12, 42), (16, 46), (17, 47), (26, 36), (27, 37))}
        print(f"  {name:32s}", " ".join(f"{x}/{y} {d:5.2f}" for (x, y), d in po.items()), "  scale", " ".join(f"{s:.3f}" for s in z))
    print("  one crown replaced at a time:", f"{a}/{b} as fitted {depth(V[a], V[b]):.2f}, reference {a} {depth(P[a], V[b]):.2f}, reference {b} {depth(V[a], P[b]):.2f}, both {depth(P[a], P[b]):.2f}")

if section == "teeth":
    print("\nPER TOOTH, fit minus reference after one similarity per arch")
    print("  turn is split about the long axis (spin), the mesiodistal axis (torque) and the facial axis (tip), degrees")
    print("  fdi  surface  p95   shift  mesial  facial  occlusal    spin  torque    tip   size  surface left after moving the tooth")
    rows = []
    for f in FDI_ORDER:
        p, q, fr = np.asarray(V[f].vertices), np.asarray(P[f].vertices), frames[f]
        d = np.r_[np.abs(signed(scene(P[f]), p)), np.abs(signed(scene(V[f]), q))]
        best = None  # crowns are nearly round in section, so start from several spins and keep the best
        for spin in (-30, -15, 0, 15, 30):
            T = Rotation.from_rotvec(np.radians(spin) * fr["long_axis"]).as_matrix().T
            q0 = (q - q.mean(0)) @ T + q.mean(0)
            s, Rr, t = register({f: q0[::4]}, {f: p[::4]}, rounds=25)
            left = cKDTree(p).query(s * q0[::4] @ Rr + t)[0].mean()
            if best is None or left < best[0]: best = (left, s, T @ Rr)
        left, s, Rr = best
        v = np.degrees(Rotation.from_matrix(Rr.T).as_rotvec()); shift = p.mean(0) - q.mean(0)
        rows.append((f, d.mean(), np.percentile(d, 95), np.linalg.norm(shift), -shift @ fr["mesiodistal"], shift @ fr["facial"], -shift @ fr["long_axis"],
                     v @ fr["long_axis"], v @ fr["mesiodistal"], v @ fr["facial"], s, left))
        print("  {}  {:6.2f} {:6.2f} {:6.2f} {:7.2f} {:7.2f} {:8.2f} {:9.1f} {:7.1f} {:7.1f} {:6.3f} {:8.2f}".format(*rows[-1]))
    r = np.array(rows)
    print(f"  all  mean surface {r[:, 1].mean():.2f}, mean p95 {r[:, 2].mean():.2f}, shift median {np.median(r[:, 3]):.2f}, worst {r[:, 3].max():.2f} at {int(r[r[:, 3].argmax(), 0])}")
    order = r[np.argsort(-np.abs(r[:, 7]))][:4]
    print("  largest spins:", ", ".join(f"{int(x[0])} {x[7]:.0f}" for x in order))

if section == "cause":
    adj, radj = same_arch(V), same_arch(R)
    print("\nWHICH PART OF THE FIT MAKES A SAME-ARCH OVERLAP (template = average crowns at average spacing)")
    mu = dict(zip(FDI_ORDER, np.vstack([F["UPPER_INIT"], F["LOWER_INIT"]])))
    pick = [p for p, d in sorted(adj.items(), key=lambda x: -x[1])][:2]
    for x, y in pick + [p for p in ((43, 44),) if p not in pick]:
        out = {}
        for name in ("template", "shape only", "pose only", "shape and pose"):
            m = []
            for f in (x, y):
                i = FDI_ORDER.index(f); c = mu[f].mean(0); rot = Rotation.from_rotvec(F["ROT_VEC_XYZS"][i]).as_matrix().T
                p = (clouds[f] - F["TRANS_VEC_XYZS"][i] - c) @ rot.T / F["SCALES"][i] + c if "shape" in name else mu[f]
                m.append(solid(F["SCALES"][i] * (p - c) @ rot + F["TRANS_VEC_XYZS"][i] + c if "pose" in name else p))
            out[name] = depth(*m)
        print(f"  {x}/{y}: " + ", ".join(f"{k} {v:.2f}" for k, v in out.items()) + f"; reference {radj.get((x, y), float('nan')):.2f}  (negative = gap)")
