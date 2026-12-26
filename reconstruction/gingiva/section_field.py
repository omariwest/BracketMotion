"""D6D-3R1 diagnostic cross-section of the full-arch field (development aid, read-only).

    python section_field.py --case 0 --arch lower --tooth 47 --dir distal,buccal [--tag r1-crop47] --out dir

Vertical plane through the tooth's cervical centroid containing the arch's vertical and a
horizontal direction (distal: the tooth's mesiodistal axis; buccal: its facial axis). Draws:
filled pink = final tissue field < 0; outline red = exported gingiva mesh section (if --tag);
grey = crowns; contour lines of the union bodies' zero level: ridge (green), pads (orange),
alveolus (purple), collar (cyan), papilla (magenta); blue = the cut's zero level (tissue allowed
on its negative side). Grid lines every 0.1 H; G level of the tooth marked.
"""
import argparse
from pathlib import Path

import numpy as np
import trimesh
from PIL import Image, ImageDraw
from skimage.measure import find_contours

import build_full_arch as B
from arch_common import case_paths

ap = argparse.ArgumentParser()
ap.add_argument("--case", default="0"); ap.add_argument("--arch", default="lower")
ap.add_argument("--tooth", default="47"); ap.add_argument("--dir", default="distal")
ap.add_argument("--tag", default=""); ap.add_argument("--out", required=True)
ap.add_argument("--half", type=float, default=1.6, help="half width (H)")
ap.add_argument("--res", type=float, default=0.012, help="sample spacing (H)")
ap.add_argument("--plan-level", type=float, default=None,
                help="horizontal slice instead: level in H apical of the tooth's G (dir ignored)")
a = ap.parse_args()
ctx, _ = B.build_context_cached(a.case, a.arch)
T, H, g = ctx["teeth"][a.tooth], ctx["H"], ctx["g"]
mesh = None
if a.tag:
    mesh = trimesh.load(case_paths(a.case, a.arch)["work_arch"] / a.tag / "gingiva-budget.glb", force="mesh")
Path(a.out).mkdir(parents=True, exist_ok=True)
for dname in (["plan"] if a.plan_level is not None else a.dir.split(",")):
    md = T["md"] - (T["md"] @ g) * g; md /= np.linalg.norm(md)
    fa = T["f"] - (T["f"] @ g) * g; fa /= np.linalg.norm(fa)
    if dname == "plan":
        r = md; up = fa                                       # right = distal, up = buccal
        origin = T["c"] + g * (T["G"] @ g + a.plan_level * H - T["c"] @ g)
        ys = np.arange(-a.half, a.half, a.res) * H
    else:
        ends = dict(zip((ctx["teeth_ids"][0], ctx["teeth_ids"][-1]), ctx["ridge"]["ends"]))
        tang = md
        if a.tooth in ends:
            tx = ends[a.tooth][1]; tang = np.array([tx[0], 0.0, tx[1]]); tang -= (tang @ g) * g; tang /= np.linalg.norm(tang)
        r = {"distal": md, "buccal": fa, "tangent": tang}[dname]
        up = -g                                               # image up = occlusal
        origin = T["c"] + g * (T["G"] @ g - T["c"] @ g)       # at the tooth's G level
        ys = np.arange(-1.0, 0.9, a.res) * H                  # -: apical, +: occlusal
    xs = np.arange(-a.half, a.half, a.res) * H
    X, Y = np.meshgrid(xs, ys, indexing="xy")
    pts = origin + X.reshape(-1, 1) * r + Y.reshape(-1, 1) * up
    comp = {}
    F = B.field(ctx, pts, comp).reshape(X.shape)
    rid = B.ridge_field(ctx, pts).reshape(X.shape)
    pads = np.full(len(pts), 1e3)
    for pad in ctx["pads"]:
        q = (pts - pad["centre"]) @ pad["axes"].T / pad["radii"]
        pads = np.minimum(pads, (np.linalg.norm(q, axis=1) - 1) * pad["radii"].min())
    W, Hh = X.shape[1], X.shape[0]
    sc = 3
    img = Image.new("RGB", (W * sc, Hh * sc), "white")
    px = np.array(img)
    inside = (F < 0)[::-1]
    px[np.repeat(np.repeat(inside, sc, 0), sc, 1)] = (246, 205, 210)
    img = Image.fromarray(px); dr = ImageDraw.Draw(img)
    for k in range(-10, 9):
        y = (Hh - 1 - (k * 0.1 * H - ys[0]) / (a.res * H)) * sc
        dr.line([(0, y), (W * sc, y)], fill=(236, 236, 236) if k else (120, 120, 120))
    def draw(field2d, col, width=1):
        for c_ in find_contours(field2d, 0.0):
            dr.line([(p[1] * sc, (Hh - 1 - p[0]) * sc) for p in c_], fill=col, width=width)
    draw(rid, (40, 160, 60)); draw(pads.reshape(X.shape), (240, 140, 20))
    draw(comp["alveolus"].reshape(X.shape), (130, 60, 170)); draw(comp["collar"].reshape(X.shape), (0, 170, 200))
    draw(comp["papilla"].reshape(X.shape), (220, 0, 200)); draw(comp["cut"].reshape(X.shape), (30, 60, 230))
    normal = np.cross(r, up)
    def to_px(p):
        q = p - origin
        return ((q @ r / H + a.half) / a.res * sc, (Hh - 1 - (q @ up - ys[0]) / (a.res * H)) * sc)
    for f, m in ctx["meshes"].items():
        sec = m.section(plane_origin=origin, plane_normal=normal)
        if sec is not None:
            for ent in sec.entities:
                dr.line([to_px(p) for p in sec.vertices[ent.points]], fill=(60, 60, 60) if f == a.tooth else (150, 150, 150), width=2)
    if mesh is not None:
        sec = mesh.section(plane_origin=origin, plane_normal=normal)
        if sec is not None:
            for ent in sec.entities:
                dr.line([to_px(p) for p in sec.vertices[ent.points]], fill=(200, 30, 50), width=2)
    dr.text((6, 6), f"case {a.case} {a.arch} {a.tooth} plane: {dname} (right) x occlusal (up); grid 0.1 H; dark line = G level; "
                    f"blue cut, green ridge, orange pads, purple alveolus, cyan collar, magenta papilla, red mesh {a.tag}", fill=(0, 0, 0))
    img.save(Path(a.out) / f"section-c{a.case}-{a.tooth}-{dname}{('-' + a.tag) if a.tag else ''}.png")
    print("saved", dname)
