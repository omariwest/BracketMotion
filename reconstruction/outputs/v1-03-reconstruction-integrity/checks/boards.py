"""V1-03 boards. No photograph is opened or shown: photo evidence appears only as the published tooth outlines.
  python boards.py <records dir> <views|outlines|sections|raisers> <captures dir> <out dir>
"""
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from parts import *
from photo import H, W, camera, disagreement, edge, edge_1440, name_regions, outlines, see, to_grid
from scipy import ndimage as ndi

records, board, shots, out = Path(sys.argv[1]), sys.argv[2], Path(sys.argv[3]), Path(sys.argv[4])
face = lambda size, bold=False: ImageFont.truetype("segoeuib.ttf" if bold else "segoeui.ttf", size)
INK, GREY, BLUE, ORANGE, RED = (29, 36, 51), (95, 104, 120), (40, 90, 210), (214, 96, 24), (200, 30, 40)
FOOT = "Illustration only. Unverified reconstruction, uncalibrated model units. Clinician review required."


def sheet(width, title, sub, rows, name):
    """rows: lists of (image, caption). Saves one JPEG."""
    pad, cap = 24, 34
    hs = [max(im.height for im, _ in r) + cap for r in rows]; S = Image.new("RGB", (width, 118 + sum(hs) + pad * len(rows) + 30), "white"); d = ImageDraw.Draw(S)
    d.text((pad, 16), title, INK, face(34, True)); d.text((pad, 64), sub, GREY, face(21)); y = 112
    for r, h in zip(rows, hs):
        x = pad
        for im, c in r: d.text((x, y), c, INK, face(21, True)); S.paste(im, (x, y + cap)); x += im.width + pad
        y += h + pad
    d.text((pad, S.height - 38), FOOT, GREY, face(18)); S.save(out / name, quality=88, optimize=True); print(name, S.size)


def capture(case, bite, view, width, marked=()):
    im = Image.open(shots / f"case{case}-{bite}-{view}.png").convert("RGB"); J = json.loads((shots / f"case{case}-{bite}-{view}.json").read_text()); k = 1.5; b = J["box"]
    side = {"front": "1234", "right": "14", "left": "23"}[view]; d = ImageDraw.Draw(im); used = []
    for m in sorted(J["marks"], key=lambda m: m["x"]):
        if m["f"][0] not in side or not (m["seen"] or int(m["f"]) in marked): continue
        hot = int(m["f"]) in marked; x, y = m["x"] * k, m["y"] * k + (-78 if m["f"][0] in "12" else 78)  # on the gum side, clear of the brackets
        while any(abs(x - a) < 40 and abs(y - b) < 34 for a, b in used): x += 6
        used.append((x, y)); f = face(24, True); w = d.textlength(m["f"], font=f)
        d.rounded_rectangle((x - w / 2 - 6, y - 16, x + w / 2 + 6, y + 17), 7, RED if hot else (255, 255, 255), outline=None if hot else (150, 158, 172)); d.text((x - w / 2, y - 18), m["f"], (255, 255, 255) if hot else INK, f)
    im = im.crop([int(v * k) for v in (b["x"] + 60, b["y"] + 100, b["x"] + b["width"] - 60, b["y"] + b["height"] - 110)])
    return im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)


if board == "views":
    hot = {0: {"front": (21, 31, 43, 44), "right": (43, 44, 45, 15), "left": ()}, 1: {"front": (21, 31, 43, 44), "right": (43, 44, 45, 15), "left": (27, 37)}}
    sheet(1740, "Both cases in the live viewer, original bite, same normal distance", "Viewer pictures, unretouched apart from tooth numbers. Red: the teeth this review is about.",
          [[(capture(c, "original", v, 834, hot[c][v]), f"Case {c}, {n}") for c in (0, 1)] for v, n in (("front", "front"), ("right", "patient's right"), ("left", "patient's left"))], "v1-03-board1-both-cases.jpg")

if board == "raisers":
    PAD = {}
    for c in (0, 1): n = Prepared(records, c).build([("now", {}, {})], only=[], pads=True)["now"][0]; PAD[c] = {f: n[f"pad {f}"]["thickest"] for f in (36, 46)}
    sheet(1740, "Bite-raiser preview: the pad on 36 stands taller than on 46 in Case 0 only", "The 2 degree opening is the same for both cases. The pads fill the space the fitted bite leaves over each molar.",
          [[(capture(c, "raised", v, 834, {"right": (46, 45, 15), "left": (36,)}[v]), f"Case {c}, {n}, pad up to {PAD[c][f]:.1f} units thick") for v, n, f in (("right", "right side, 46", 46), ("left", "left side, 36", 36))] for c in (0, 1)], "v1-03-board4-bite-raisers.jpg")

if board == "outlines":
    rows = []
    for view in (4, 3, 2, 1):
        row = []
        for c in (0, 1):
            F, V = fit(c), viewer_crowns(c); M = {f: V[f].copy() for f in SEEN[view]}
            if view == 1:
                for f in M: M[f].vertices = (np.asarray(M[f].vertices) - F["RELA_T"]) @ F["RELA_R"].T
            lab, _ = see(M, camera(F, view)); reg, line = outlines(records, c, view); names, _ = name_regions(reg, lab)
            px = np.median([disagreement(edge(lab == f), edge_1440(reg == r)) for r, (f, iou) in names.items() if iou > .45])  # as photos.py scores each tooth
            img = np.full((H, W, 3), 255, np.uint8)
            for f in M: m = lab == f; img[m] = (224, 234, 255) if upper(f) else (255, 231, 217); img[m & ~ndi.binary_erosion(m, iterations=2)] = BLUE if upper(f) else ORANGE
            p = np.rint(to_grid(np.argwhere(line))).astype(int); p = p[((p >= 0) & (p < (W, H))).all(1)]; img[p[:, 1], p[:, 0]] = 0
            im = Image.fromarray(img); d = ImageDraw.Draw(im)
            for f in M:
                q = np.argwhere(lab == f)
                if len(q) > 250: x, y = np.median(q, 0)[::-1]; hot = f in (21, 31, 43, 44); d.text((x - 11, y - 13), str(f), RED if hot else GREY, face(20, hot))
            ys, xs = np.nonzero((np.asarray(im) < 250).any(2)); im = im.crop((0, max(ys.min() - 12, 0), W, min(ys.max() + 12, H))); row.append((im, f"Case {c}, {VIEWS[view]}: typical tooth {px:.1f} px off"))
        rows.append(row)
    sheet(1672, "The photographs' tooth outlines against the saved model, through the saved cameras", "Black: outlines published with the photographs. Blue, orange: the model. One pixel is 0.06 to 0.08 model units. Only whole outlines are scored.",
          rows, "v1-03-board2-photo-outlines.jpg")


def cut(meshes, at, normal, right, half, title, note, wire=None):
    """One flat section. meshes: [(mesh, line colour, fill or None, label)]."""
    px = 540; im = Image.new("RGB", (px, 400), "white"); lay = Image.new("RGBA", im.size); d = ImageDraw.Draw(im); L = ImageDraw.Draw(lay); n = unit(normal); r = unit(right - n * (right @ n)); up = np.cross(n, r); up = -up if up[1] < -.5 else up
    k = px / (2 * half); xy = lambda p: [(px / 2 + float((q - at) @ r) * k, 200 - float((q - at) @ up) * k) for q in p]; text = []
    for m, line, fill, label in meshes:
        if (s := m.section(plane_origin=at, plane_normal=n)) is None: continue
        loops = [np.asarray(c) for c in s.discrete]
        for c in loops:
            q = xy(c)
            if fill and len(q) > 2: L.polygon(q, fill=fill)
            L.line(q + q[:1], fill=line, width=3)
        if label: c = max(loops, key=len); text.append((label, np.mean(xy(c), 0), line))
    im.paste(lay, (0, 0), lay)
    if wire is not None: d.line([tuple(q) for q in xy(wire[0])], fill=RED, width=max(3, round(2 * wire[1] * k)), joint="curve")
    for t, (x, y), col in text:
        if 14 < x < px - 14 and 14 < y < 386: d.text((x - 12, y - 15), t, col, face(24, True))
    d.line((20, 380, 20 + 2 * k, 380), fill=INK, width=3); d.text((26 + 2 * k, 366), "2 units", INK, face(17)); d.rectangle((0, 0, px - 1, 399), outline=(205, 211, 221)); d.text((12, 8), note, INK, face(19))
    return im, title


if board == "sections":
    TINT, METAL = {True: (40, 90, 210, 46), False: (214, 96, 24, 46)}, (120, 128, 140, 120); rows = [[], [], []]
    for c in (0, 1):
        K = Prepared(records, c); V, ref, moved = K.reference_set(); new = {f: moved(f) for f in (42, 43, 44, 45)}
        got = K.build([("fit", {}, {}), ("reference", new, {f: ref[f] for f in new})], meshes=True, only=["42", "43", "44", "45"], attachments=True)
        for word, M, P, key in (("fitted crowns", V, K.poses, "fit"), ("reference crowns", ref, {**K.poses, **new}, "reference")):
            parts = got[key][1]; crown = lambda f: (M[f], BLUE if upper(f) else ORANGE, TINT[upper(f)], str(f))
            w = parts["wire 44-43"]; ring = w.reshape(-1, 8, 3); radius = np.linalg.norm(ring - ring.mean(1, keepdims=True), axis=2).mean()
            S44 = scene(M[44]); mid = ring.mean(1); deep = -float(signed(S44, w).min()); at = mid[signed(S44, mid).argmin()]; n = unit(P[43][:3, 1]) + unit(P[44][:3, 1])
            along = mid[-1] - mid[0]; n = n - along * (n @ along) / (along @ along)  # keep the whole span as nearly in the plane as one plane allows
            item = [crown(f) for f in (42, 43, 44, 45)] + [(parts[f"attachment {f}"], (90, 98, 112), METAL, None) for f in (43, 44)] + ([(parts["spring 44-43"], (150, 60, 170), (150, 60, 170, 90), None)] if "spring 44-43" in parts else [])
            rows[0].append(cut(item, at, -n, P[44][:3, 3] - P[43][:3, 3], 9, f"43/44, Case {c}, {word}", f"wire {'%.2f inside 44' % deep if deep > 0 else '%.2f clear of 44' % -deep}, crowns {'%.2f' % depth(M[43], M[44]) if depth(M[43], M[44]) > 0 else 'apart'}", (mid, radius)))
            for row, (a, b) in ((1, (21, 31)), (2, (27, 37))):
                da, db = signed(scene(V[b]), V[a].vertices), signed(scene(V[a]), V[b].vertices); spot = V[a].vertices[da.argmin()] if da.min() < db.min() else V[b].vertices[db.argmin()]
                D = depth(M[a], M[b]); md = K.frames[a]["mesiodistal"] * (1, 0, 1); rows[row].append(cut([crown(a), crown(b)], np.asarray(spot), md, K.frames[a]["facial"] * (1, 0, 1), 11, f"{a}/{b}, Case {c}, {word}", f"{'overlap %.2f' % D if D > 0 else 'gap %.2f' % -D}"))
    sheet(24 + 4 * 564, "Sections through the three disputed places: fitted crowns beside the authors' reference crowns", "Reference crowns stand in the same fitted bite, because no permitted record holds the bite in 3D. Red: the archwire, seen through. Purple: spring 43-44, withheld by the viewer in Case 0. Grey: brackets. Blue: upper, orange: lower.",
          rows, "v1-03-board3-sections.jpg")
