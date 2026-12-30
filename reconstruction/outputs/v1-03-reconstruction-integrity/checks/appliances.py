"""V1-03 stages C, D and E: attachments, wires and other parts, and the bite-raiser preview.
  python appliances.py <records dir> <case> <section>
    placement        attachment frames rebuilt from the H5 and the landmarks; slots against neighbours
    product          the viewer's own contact list beside an independent measurement, and what it never lists
    region           43-44: every part against the crowns, as published, on reference crowns, and with the lower arch moved
    brackets         43-44: can any reasonable bracket position on these crowns clear the wire?
    raisers          pads at 36 and 46, and why they differ
    axis             clearance of lower attachments for a range of assumed opening axes
Parts are built by parts.mjs with the product's code and measured here by a separate method (Open3D signed distance).
What-if crowns and poses exist only in a temporary folder. Nothing in the repository changes.
"""
import sys

import numpy as np

sys.stdout.reconfigure(encoding="utf-8")
from parts import *
from appliance_frames import derive_frame, load_h5_world_clouds, transfer_landmarks, validate_landmark_dataset

records, case, section = Path(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
K = Prepared(records, case); POSES, FRAMES, build, reference_set = K.poses, K.frames, K.build, K.reference_set
print(f"===== case {case}, {section} =====")

REGION = ["wire 44-43", "elastic tie 43", "steel tie 43", "chain on 43", "chain 44-43", "chain on 44", "spring 44-43", "wire 43-42", "wire 45-44"]

if section == "placement":
    marks = validate_landmark_dataset(REPO / "reconstruction/landmarks/bracket-landmarks-v2.json", REPO / "public/research/canonical-ssm-means.json")
    world = dict(zip(FDI_ORDER, load_h5_world_clouds(REPO / f"reconstruction/upstream/demo-tag={case}.h5", True)))
    worst = max(np.abs(derive_frame(f, transfer_landmarks(f, world[f], marks.by_fdi[f]), world[f])[k] - FRAMES[f][k]).max() for f in FDI_ORDER for k in ("long_axis", "facial", "mesiodistal", "facial_centre"))
    print(f"frames rebuilt from the H5 and the landmarks differ from the published ones by at most {worst:.1e}")
    V, S = viewer_crowns(case), {}
    height = {f: angle(POSES[f][:3, 1] * (-1 if f % 10 > 5 else 1), FRAMES[f]["long_axis"]) for f in FDI_ORDER}; facing = {f: angle(-POSES[f][:3, 2], FRAMES[f]["facial"]) for f in FDI_ORDER}
    print(f"bracket directions against the landmark frame: height at most {max(height.values()):.2f} deg, facing at most {max(facing.values()):.2f} deg")
    print("slot line against the line between neighbouring brackets, degrees (0 = wire runs straight through):")
    for teeth in (sorted(UPPER[:7], reverse=True) + list(UPPER[7:]), sorted(LOWER[7:], reverse=True) + list(LOWER[:7])):
        at = {f: POSES[f][:3, 3] for f in teeth}; row = []
        for i, f in enumerate(teeth[1:-1], 1):
            a = angle(POSES[f][:3, 0], at[teeth[i + 1]] - at[teeth[i - 1]]); row.append(f"{f} {min(a, 180 - a):.0f}")
        print("   ", "  ".join(row))
    print("free length in front of each lower right slot end before the nearest crown (ray along the slot, middle of the wire):")
    for f in (42, 43, 44, 45):
        o = apply(POSES[f], np.array([[0, 0, -4.8 - .75]]))[0]; x = unit(POSES[f][:3, 0]); s = np.linalg.norm(POSES[f][:3, 0]); row = []
        for sign in (1, -1):
            d = x * sign; near = min(((float(scene(V[g]).cast_rays(o3d.core.Tensor(np.r_[o, d][None].astype(np.float32)))["t_hit"].numpy()[0]), g) for g in LOWER if g != f)); side = "distal" if d @ FRAMES[f]["mesiodistal"] > 0 else "mesial"
            row.append(f"{side}: {'open' if not np.isfinite(near[0]) or near[0] > 12 else f'crown {near[1]} at {near[0] - 9.4 * s:.2f} beyond the bracket'}")
        print(f"    {f}:", "; ".join(sorted(row)))

if section == "product":
    notes, parts = build([("now", {}, {})], attachments=True, pads=True, product=True)["now"]
    V = viewer_crowns(case); S = {f: scene(m) for f, m in V.items()}; prod = notes["product"]; M = np.array(notes["opening"]["matrix"]).reshape(4, 4).T
    mine = {}
    for name, (arch, p) in parts.items():
        if name.startswith("attachment"): f = int(name.split()[1]); mine.update({(f, g): d for g, d in inside(p, V, S, LOWER if upper(f) else UPPER).items() if d > .02})
    theirs = {(int(x["fdi"]), int(x["against"])): x["depth"] for x in prod["original"]["attachments"]}
    print(f"attachments inside opposing crowns, original bite: viewer lists {len(theirs)} pairs on {len({a for a, _ in theirs})} teeth, independent {len(mine)} pairs; largest difference", f"{max([abs(theirs.get(k, 0) - mine.get(k, 0)) for k in set(theirs) | set(mine)], default=0):.3f}")
    print("   ", listing(mine))
    crown = {(int(x["against"]), int(x["fdi"])): x["depth"] for x in prod["original"]["crowns"]}; opp, adj = overlaps(V)
    print(f"crown on crown, opposing: the viewer's check finds {len(crown)} pairs, independent {sum(d > .02 for d in opp.values())}; largest difference", f"{max(abs(crown.get(k, 0) - d) for k, d in opp.items() if d > .02):.3f}")
    print("   ", listing(opp, .02))
    print(f"crown on crown, same arch: {sum(d > .02 for d in adj.values())} pairs, {sum(d > .2 for d in adj.values())} deeper than 0.2. The product has no check for these")
    print("   ", listing(adj, .2))
    print("wire inside a crown of its own arch, viewer:", ", ".join(f"{x['span']} in {x['against']} {x['depth']:.2f}" for x in prod["original"]["sameArch"]) or "none")
    print("raised preview, viewer:", {k: len(v) for k, v in prod["raised"].items()})
    low = {f: V[f].copy().apply_transform(M) for f in LOWER}
    print("raised preview, crowns, independent:", listing(overlaps({**{f: V[f] for f in UPPER}, **low})[0], .02))

if section == "region":
    V, ref, moved_pose = reference_set(); new = {f: moved_pose(f) for f in (42, 43, 44, 45)}
    turn = rigid(Rotation.from_euler("xyz", (4, -3, 2), degrees=True).as_matrix(), (.8, -1.1, .6), V[41].vertices.mean(0))
    move = {f: V[f].copy().apply_transform(turn) for f in LOWER}
    pick = lambda *t: ({f: new[f] for f in t}, {f: ref[f] for f in t})
    runs = [("as published", {}, {}), ("whole lower arch moved (4,-3,2 deg; 0.8,-1.1,0.6)", {f: turn @ POSES[f] for f in LOWER}, move),
            ("reference crown at 43 only", *pick(43)), ("reference crown at 44 only", *pick(44)), ("reference crowns at 43 and 44", *pick(43, 44)), ("reference crowns 42 to 45", *pick(42, 43, 44, 45))]
    got = build(runs, only=["42", "43", "44", "45"], elastics=["right"], size=(sys.argv[4:] or ["016"])[0])
    for (name, P, C) in runs:
        M = {**V, **C}; S = {f: scene(M[f]) for f in (41, 42, 43, 44, 45, 46, *UPPER[:7])}; notes, parts = got[name]
        print(f"\n{name}: crowns 43/44 {depth(M[43], M[44]):+.2f}")
        for part in REGION: print(f"    {part:16s} same arch: {show({f: d for f, d in inside(parts[part][1], M, S, (41, 42, 43, 44, 45, 46)).items() if not (part.startswith(('elastic', 'steel', 'chain on')) and str(f) in part)}, -.35):40s} opposing: {show(inside(parts[part][1], M, S, UPPER[:7]), 0)}" if part in parts else f"    {part:16s} {notes.get(part)}")
        for k, v in notes.items():
            if "elastic" in k: print(f"    {k}: {v}")
        for part in parts:
            if "absent" in part: print(f"    {part}: that path would be inside {show(inside(parts[part][1], M, S, (42, 43, 44, 45, 46)), 0)}")

if section == "brackets":
    V, ref, _ = reference_set(); S = {f: scene(m) for f, m in V.items() if f in LOWER}; runs = [("published", {}, {})]
    for f in (43, 44):
        X, Y, Z, at = *(unit(POSES[f][:3, i]) for i in range(3)), POSES[f][:3, 3]
        for word, ax in (("turned", Y), ("tipped", Z), ("torqued", X)):
            for a in (-15, -10, -5, 5, 10, 15): runs.append((f"{f} {word} {a:+d} deg", {f: rigid(Rotation.from_rotvec(np.radians(a) * ax).as_matrix(), about=at) @ POSES[f]}, {}))
        for word, ax in (("along the slot", X), ("up the crown", Y), ("off the crown", -Z)):
            for d in (-1, -.5, .5, 1): runs.append((f"{f} moved {d:+.1f} {word}", {f: rigid(t=d * ax) @ POSES[f]}, {}))
    got, rows = build(runs, only=["43", "44"]), []
    for name, _, _ in runs:
        p = got[name][1]; rows.append((inside(p["wire 44-43"][1], V, S, (44,)).get(44, -.6), inside(p["steel tie 43"][1], V, S, (44,)).get(44, -.6), name))
    print(f"wire 43-44 in crown 44: {rows[0][0]:+.2f} published; steel tie 43: {rows[0][1]:+.2f}")
    rows = sorted(rows[1:]); print(f"over {len(rows)} single changes of one bracket (up to 15 deg or 1.0 unit): wire {rows[0][0]:+.2f} to {rows[-1][0]:+.2f}; tie {min(r[1] for r in rows):+.2f} to {max(r[1] for r in rows):+.2f}")
    print("  shallowest wire:", "; ".join(f"{n} {w:+.2f}" for w, _, n in rows[:6])); print("  deepest wire:   ", "; ".join(f"{n} {w:+.2f}" for w, _, n in rows[-3:]))

if section == "raisers":
    V, ref, _ = reference_set(); swap = lambda *t: {f: ref[f] for f in t}
    runs = [("as published", {}, {}), ("reference crown at 36 and 46 only", {}, swap(36, 46)), ("reference crowns, upper molars and premolars only", {}, swap(15, 16, 17, 25, 26, 27)), ("reference crowns, both arches", {}, swap(*FDI_ORDER))]
    half = (V[36].vertices.mean(0)[0] - V[46].vertices.mean(0)[0]) / 2; middle = (V[36].vertices.mean(0) + V[46].vertices.mean(0)) / 2
    for up36 in (-.5, .5, .8):
        T = rigid(Rotation.from_euler("z", np.arctan2(up36, half)).as_matrix(), about=middle); runs.append((f"fitted crowns, whole lower arch rolled: 36 {up36:+.1f}, 46 {-up36:+.1f}", {f: T @ POSES[f] for f in LOWER}, {f: V[f].copy().apply_transform(T) for f in LOWER}))
    got = build(runs, only=[], pads=True)
    for name, _, C in runs:
        notes, parts = got[name]; M = {**V, **C}; print(f"\n{name}")
        O = np.array(notes["opening"]["matrix"]).reshape(4, 4).T
        for f in (36, 46):
            n = notes[f"pad {f}"]; crown = M[f].copy().apply_transform(O); up = [g for g in UPPER if g // 10 == (2 if f == 36 else 1) and g % 10 >= 5]; low = np.asarray(crown.vertices); axis = -unit(O[:3, :3] @ FRAMES[f]["long_axis"])
            top = low[low @ axis > (low @ axis).max() - 2.5]; r = np.stack([np.concatenate([top, np.tile(axis, (len(top), 1))], 1)]).astype(np.float32)[0]
            hit = np.min([scene(M[g]).cast_rays(o3d.core.Tensor(r))["t_hit"].numpy() for g in up], 0); hit = hit[np.isfinite(hit)]
            stand = ""
            if f"pad {f}" in parts: p = parts[f"pad {f}"][1]; stand = f", stands {(p @ -unit(FRAMES[f]['long_axis'])).max() - (np.asarray(M[f].vertices) @ -unit(FRAMES[f]['long_axis'])).max():.2f} above the highest cusp"
            print(f"    {f}: pad {n if isinstance(n, str) else 'thickest {thickest:.2f}, thinnest {thinnest:.2f}, meets {contacts}'.format(**n)}{stand}; room above the chewing surface, preview: least {hit.min():.2f}, median {np.median(hit):.2f}; tooth leans {angle(-FRAMES[f]['long_axis'], np.array([0, 1, 0])):.0f} deg; closed-bite depth into the upper crowns {max(depth(M[f], M[g]) for g in up):+.2f}")

if section == "axis":
    notes, parts = build([("now", {}, {})], attachments=True, pads=True)["now"]
    V = viewer_crowns(case); S = {f: scene(V[f]) for f in UPPER}; H, L = notes["opening"]["hinge"], notes["opening"]["depth"]; inc = (H["y"] - .85 * L, H["z"] + 1.8 * L)
    low = {n: p for n, (a, p) in parts.items() if n.startswith("attachment") and a == "lower"}
    def least(deg, back, up, tilt=0, yaw=0):
        about = np.array([0, inc[0] + up * L, inc[1] - back * L]); ax = Rotation.from_euler("yz", (yaw, tilt), degrees=True).apply([1, 0, 0]); T = rigid(Rotation.from_rotvec(np.radians(deg) * ax).as_matrix(), about=about); worst = {}
        for n, p in low.items():
            for g, d in inside(apply(T, p), V, S, UPPER, 1.5).items(): worst[int(n.split()[1]), g] = -d
        worst[0, 0] = 1.5; k = min(worst, key=worst.get); return worst.get((45, 15), 1.5), k, worst[k]
    line = lambda name, *a, **k: (lambda r: print(f"    {name:46s} 45/15 {r[0]:+.2f}{'+' if r[0] >= 1.5 else ' '}  closest {r[1][0]}/{r[1][1]} {r[2]:+.2f}" if r[1][0] else f"    {name:46s} nothing within 1.5"))(least(*a, **k))
    print(f"arch depth {L:.1f}; axis assumed 1.80 depths behind and 0.85 above the lower incisal edge; opening 2 deg. Clearance, + clear, - inside:")
    line("as the preview", 2, 1.8, .85)
    for b in (1.2, 1.44, 2.16, 2.4): line(f"axis {b:.2f} depths behind", 2, b, .85)
    for u in (.4, .68, 1.02, 1.3): line(f"axis {u:.2f} depths above", 2, 1.8, u)
    for r in (-3, 3): line(f"axis rolled {r:+d} deg (one side opens more)", 2, 1.8, .85, tilt=r)
    for r in (-3, 3): line(f"axis yawed {r:+d} deg", 2, 1.8, .85, yaw=r)
    for d in (1, 1.5, 2.5, 3): line(f"opening {d:g} deg", d, 1.8, .85)
    lo, hi = 0, 6
    for _ in range(14): m = (lo + hi) / 2; lo, hi = (lo, m) if least(m, 1.8, .85)[2] > 0 else (m, hi)
    print(f"    every lower attachment is clear from {hi:.2f} deg about the assumed axis")
