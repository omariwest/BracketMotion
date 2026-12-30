"""V1-03 step 3: do the photographs support the model, and how firmly do they fix the bite?
  python photos.py <records dir> <case> <section>      section: outlines | hidden | arch:<0|1> | bite:<fitted|reference>:<views>
           aim|flip|cross|stretch:<fitted|reference>:<view>  (own record | mirrored other side | the OTHER case's record | own, image proportions freed) | profile:<x|y|z>

A measuring aid, not a fitting pipeline: only cameras and WHOLE arches move, never a tooth, and nothing
is exported. The photographs are not opened, only the authors' tooth outlines (which carry their own error).
"""
import sys

from scipy.optimize import least_squares

from photo import *

records, case, section = Path(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
F, V = fit(case), viewer_crowns(case)
RT = lambda p, q: p @ Rotation.from_rotvec(q[:3]).as_matrix().T + q[3:]
REL = np.r_[Rotation.from_matrix(F["RELA_R"].T).as_rotvec(), F["RELA_T"]]


def own_frame(M):
    """Crowns with the lower arch back in its own frame, as the occlusal photo and the optimiser see it."""
    out = {f: m.copy() for f, m in M.items()}
    for f in LOWER: out[f].vertices = (np.asarray(M[f].vertices) - F["RELA_T"]) @ F["RELA_R"].T
    return out


def reference_in_fit_frame():
    R, clouds, out, moves = reference_crowns(records, case), fit_clouds(F, posed=False), {}, []
    for teeth in (UPPER, LOWER): moves.append(register({f: np.asarray(R[f].vertices)[::3] for f in teeth}, {f: clouds[f] for f in teeth}))
    s = np.mean([m[0] for m in moves])
    for teeth in (UPPER, LOWER):
        _, Rr, t = register({f: s * np.asarray(R[f].vertices)[::3] for f in teeth}, {f: clouds[f] for f in teeth}, scale=False)
        for f in teeth: m = R[f].copy(); m.vertices = s * np.asarray(m.vertices) @ Rr + t; out[f] = m
    return out


def posed(M, view, low):
    return {f: (M[f] if upper(f) or view == 1 else trimesh.Trimesh(RT(np.asarray(M[f].vertices), low), M[f].faces, process=False)) for f in SEEN[view]}


OBS, FLIP, RECORD = {}, set(), case   # FLIP: read the other buccal record mirrored, to test a left/right mix-up
def observed(view):
    """Annotated outline pixels that belong to a closed tooth region, in fit pixels."""
    if view not in OBS:
        reg, line = outlines(records, RECORD, 5 - view if view in FLIP else view)
        if view in FLIP: reg, line = reg[:, ::-1], line[:, ::-1]
        q = to_grid(np.argwhere(line)[::2])
        near = q[cKDTree(q).query(q, 9)[1]]; near = near - near.mean(1, keepdims=True)
        OBS[view] = (reg, q, np.linalg.eigh(np.einsum("nki,nkj->nij", near, near))[1][:, :, 0])   # outline normal
    return OBS[view]


def rims(M, view, cam, low, step=2):
    """3D points on each crown's own silhouette (where it is the nearer surface), and their pixels."""
    lab, z = see(posed(M, view, low), cam, step); z = np.where(np.isfinite(z), z, 1e4); X, P, T = [], [], []
    rim = np.zeros(lab.shape, bool)
    for ax in (0, 1):
        for d in (1, -1):
            n, zn = np.roll(lab, d, ax), np.roll(z, d, ax); rim |= (lab > 0) & (n != lab) & (z < zn)
    rim[[0, -1]] = False; rim[:, [0, -1]] = False
    vu = np.argwhere(rim); r = rays(cam, step)[rim]; pts = r[:, :3] + r[:, 3:] * z[rim][:, None]
    return pts, vu[:, ::-1] * float(step), lab[rim]


def resect(M, views, cams, low, move_low, fixed=None, rounds=14, keep=.92, only=None, zoom=False, stretch=False):
    """Alternate nearest-outline matching and least squares on camera poses (and one lower-arch pose)."""
    cams, low = {v: dict(cams[v]) for v in views}, low.copy()
    for k in range(rounds):
        J = []
        for v in views:
            X, P, T = rims(M, v, cams[v], low); pick = slice(None, None, max(1, len(X) // 1500)); X, P, T = X[pick], P[pick], T[pick]
            q, nq = observed(v)[1:]; pick = slice(None, None, max(1, len(q) // 1500)); q, nq = q[pick], nq[pick]; tree = cKDTree(q)
            use = np.ones(len(X), bool) if only is None else np.isin(T, only)
            d, i = tree.query(P); ok = use & (d <= max(2., np.quantile(d[use], keep)))
            d2, j = cKDTree(P).query(q); ok2 = (d2 <= max(2., np.quantile(d2, keep))) & use[j]
            X_, t_, f_ = np.r_[X[ok], X[j[ok2]]], np.r_[q[i[ok]], q[ok2]], np.r_[T[ok], T[j[ok2]]]
            n_ = np.r_[nq[i[ok]], nq[ok2]]
            isl = np.isin(f_, LOWER) & (v != 1); X_ = X_.copy(); X_[isl] = (X_[isl] - low[3:]) @ Rotation.from_rotvec(low[:3]).as_matrix()
            J.append((v, X_, t_, isl, n_))
        def unpack(p):
            c = {v: p[6 * n:6 * n + 6] for n, v in enumerate(views)}; l = low.copy()
            if move_low:
                l = p[-6:].copy()
                if fixed: l[3 + fixed[0]] = fixed[1]
            return c, l
        def res(p):
            c, l = unpack(p); out = []
            for v, X_, t_, isl, n_ in J:
                w = X_.copy(); w[isl] = RT(w[isl], l); q = RT(w, c[v]); a = cams[v]; f = a["f"] * (np.exp(p[-1]) if zoom else 1); f = np.array([f, f * a.get("a", 1) * (np.exp(p[-2]) if stretch else 1)])
                e = q[:, :2] / q[:, 2:] * f / a["d"] + [a["u"], a["v"]] - t_; out.append(np.r_[(e * n_).sum(1), .25 * (e[:, 0] * n_[:, 1] - e[:, 1] * n_[:, 0])])   # across the outline, and lightly along it
            return np.concatenate(out)
        p0 = np.concatenate([np.r_[cams[v]["r"], cams[v]["t"]] for v in views] + ([low] if move_low else []) + ([[0.]] if stretch else []) + ([[0.]] if zoom else []))
        p = least_squares(res, p0, loss="soft_l1", f_scale=3., x_scale="jac", max_nfev=12).x
        c, low = unpack(p)
        for v in views: cams[v]["r"], cams[v]["t"] = c[v][:3], c[v][3:]; cams[v]["f"] *= np.exp(p[-1]) if zoom else 1; cams[v]["a"] = cams[v].get("a", 1) * (np.exp(p[-2]) if stretch else 1)
    return cams, low


def score(M, view, cam, low):
    """Outline disagreement for each tooth whose region is closed in the annotation, and over the whole view."""
    lab, _ = see(posed(M, view, low), cam); reg, q, _ = observed(view); names, _ = name_regions(reg, lab)
    per = {f: (disagreement(edge(lab == f), edge_1440(reg == r)), iou) for r, (f, iou) in names.items() if iou > .45}
    X, P, T = rims(M, view, cam, low, 1); return per, (cKDTree(P).query(q)[0].mean() + cKDTree(q).query(P)[0].mean()) / 2


def moved(low):
    """How far the lower arch sits from its published place, at the front and at both sides, (right-left, up, forward)."""
    L = own_frame(V); out = []
    for t in ((31, 41), (36, 37), (46, 47)):
        p = np.mean([L[f].vertices.mean(0) for f in t], 0)[None]; out.append((RT(p, low) - RT(p, REL))[0])
    return out


FITTED = own_frame(V); cams = {v: camera(F, v) for v in range(5)}
print(f"===== case {case}, {section} =====")
if section == "outlines":
    for v in range(5):
        per, whole = score(FITTED, v, cams[v], REL)
        print(f"  {VIEWS[v]:15s} whole outline {whole:4.1f} px |", " ".join(f"{f}:{d:.1f}" for f, (d, _) in sorted(per.items())))
        mm = np.median(project(np.vstack([m.vertices for m in posed(FITTED, v, REL).values()]), F, v)[1]) * F["DPIX"][v] / F["FOCLTH"][v]
        print(f"  {'':15s} 1 px is about {mm:.3f} model units here; teeth without a closed outline: {[f for f in SEEN[v] if f not in per]}")
if section == "hidden":
    print("  share of each lower crown's biting-edge region (top fifth) the model itself shows to a photo that also shows the upper arch")
    for f in (31, 41, 32, 42, 33, 43, 44, 34, 36, 46, 37, 47):
        p = np.asarray(FITTED[f].vertices); top = p[p[:, 1] > p[:, 1].max() - .2 * np.ptp(p[:, 1])]; s = []
        for v in (2, 3, 4):
            if f not in SEEN[v]: s.append("not used"); continue
            lab, z = see(posed(FITTED, v, REL), cams[v]); q = RT(RT(top, REL), np.r_[cams[v]["r"], cams[v]["t"]]); uv = np.rint(q[:, :2] / q[:, 2:] * cams[v]["f"] / cams[v]["d"] + [cams[v]["u"], cams[v]["v"]]).astype(int)
            ok = ((uv >= 0) & (uv < [W, H])).all(1); vis = np.zeros(len(top), bool); vis[ok] = (lab[uv[ok, 1], uv[ok, 0]] == f) & (z[uv[ok, 1], uv[ok, 0]] > q[ok, 2] - .4); s.append(f"{100 * vis.mean():.0f}%")
        print(f"  {f}: left {s[0]}, right {s[1]}, frontal {s[2]}")
if section.startswith("arch"):
    REF, v = reference_in_fit_frame(), int(section[-1])
    print("  one arch, one photo, camera re-aimed for each set of crowns. Mean outline distance, px")
    for zoom in (False, True):
        for name, M in (("fitted crowns", FITTED), ("reference crowns", REF)):
            c, _ = resect(M, [v], cams, REL, False, zoom=zoom); per, whole = score(M, v, c[v], REL)
            print(f"  {VIEWS[v]:15s} {name:17s} {'focal length freed' if zoom else 'saved focal length'} whole {whole:4.2f} |", " ".join(f"{f}:{d:.1f}" for f, (d, _) in sorted(per.items())))
if section.startswith("bite"):
    _, name, which = section.split(":"); views = [int(x) for x in which]
    M = FITTED if name == "fitted" else reference_in_fit_frame()
    # Aim each camera from the upper arch alone, then with both arches in the published bite, then free the lower arch.
    c0 = {v: resect(M, [v], cams, REL, False, rounds=10, only=UPPER, zoom=True)[0][v] for v in views}
    alone = {v: score(M, v, c0[v], REL)[0] for v in views}
    c1, _ = resect(M, views, c0, REL, False, rounds=6); before = [score(M, v, c1[v], REL)[1] for v in views]
    c, low = resect(M, views, c0, REL, True, rounds=12); after = [score(M, v, c[v], low) for v in views]
    W_ = {f: trimesh.Trimesh(RT(np.asarray(m.vertices), low) if not upper(f) else np.asarray(m.vertices), m.faces, process=False) for f, m in M.items()}
    print(f"  {name} crowns, photos: {', '.join(VIEWS[v] for v in views)}; outline {np.mean(before):.2f} px in the published bite -> {np.mean([a[1] for a in after]):.2f} px")
    for where, m in zip(("front", "left molars", "right molars"), moved(low)): print(f"    lower arch moved at {where:12s} right-left {m[0]:+.2f}, up {m[1]:+.2f}, forward {m[2]:+.2f}")
    print("    depth inside:", " ".join(f"{a}/{b} {depth(W_[a], W_[b]):.2f}" for a, b in ((21, 31), (11, 41), (12, 42), (13, 44), (16, 46), (17, 47), (26, 36), (27, 37))))
    for v, a in zip(views, after):
        print(f"    {VIEWS[v]}: upper arch alone {np.mean([d for f, (d, _) in alone[v].items() if upper(f)]):.1f} px; per tooth", " ".join(f"{f}:{x:.1f}" for f, (x, _) in sorted(a[0].items())))
if section.startswith(("aim", "flip", "cross", "stretch")):
    kind, name, v = section.split(":"); v = int(v); M = FITTED if name == "fitted" else reference_in_fit_frame()
    if kind == "flip": FLIP.add(v)
    if kind == "cross": RECORD = 1 - case
    arch, best = LOWER if v == 1 else UPPER, []
    print(f"  {name} crowns, {VIEWS[v]} teeth against { {'flip': 'the MIRRORED opposite', 'cross': 'the OTHER case', 'aim': 'their own', 'stretch': 'their own'}[kind] } record; camera re-aimed on one arch from three directions")
    for turn in (-14, 0, 14):
        c = dict(cams[v]); mid = np.vstack([M[f].vertices for f in SEEN[v] if f in arch]).mean(0); q = np.r_[c["r"], c["t"]]
        spin = Rotation.from_rotvec([0, np.radians(turn), 0]); R0 = Rotation.from_rotvec(c["r"]); c["r"] = (R0 * spin).as_rotvec(); c["t"] = RT(mid[None], q)[0] - (R0 * spin).apply(mid)
        if kind in ("flip", "cross"):   # start with the record's own centre, since the framing differs
            here, there = rims(M, v, c, REL)[1].mean(0), observed(v)[1].mean(0); c["t"] = c["t"] + np.r_[(there - here) * c["t"][2] * c["d"] / c["f"], 0]
        s, _ = resect(M, [v], cams | {v: c}, REL, False, rounds=11, only=arch, zoom=True, stretch=kind == "stretch"); per, _ = score(M, v, s[v], REL)
        up = [d for f, (d, _) in per.items() if f in arch]; deg = np.degrees((Rotation.from_rotvec(s[v]["r"]) * R0.inv()).magnitude())
        print(f"    start {turn:+3d} deg: {np.mean(up) if up else np.nan:5.2f} px over {len(up)} teeth of that arch, ends {deg:4.1f} deg from the saved camera, focal x{s[v]['f'] / cams[v]['f']:.2f}, height x{s[v].get('a', 1):.2f} |", " ".join(f"{f}:{d:.1f}" for f, (d, _) in sorted(per.items())))
if section.startswith("profile"):
    ax = "xyz".index(section[-1]); word = ("sideways", "up", "forward")[ax]
    print(f"  lower arch held at a fixed offset {word}; cameras and the other five directions re-solved each time")
    c0, l0 = resect(FITTED, [2, 3, 4], cams, REL, True, rounds=8)
    for off in (-1.5, -.75, 0, .75, 1.5):
        start = l0.copy(); start[3 + ax] += off
        c, low = resect(FITTED, [2, 3, 4], c0, start, True, fixed=(ax, l0[3 + ax] + off), rounds=6)
        W_ = {f: trimesh.Trimesh(RT(np.asarray(FITTED[f].vertices), low) if not upper(f) else np.asarray(FITTED[f].vertices), FITTED[f].faces, process=False) for f in (21, 31, 27, 37, 16, 46)}
        print(f"  {off:+.1f}: " + " ".join(f"{VIEWS[v]} {score(FITTED, v, c[v], low)[1]:.2f}" for v in (2, 3, 4)) + f" px | 21/31 {depth(W_[21], W_[31]):.2f}, 27/37 {depth(W_[27], W_[37]):.2f}, 16/46 {depth(W_[16], W_[46]):.2f}")
