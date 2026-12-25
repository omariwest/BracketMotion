"""Diagnostic cross-sections: tissue and crown outlines in the plane that holds a
tooth's long axis at a given angle from facial. Development aid only.

    python section_probe.py --case 1 --mesh path.glb --tooth 23 --angles -166,0 --out dir
"""
from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
import trimesh
from PIL import Image, ImageDraw

from gingiva_common import SEGMENT, load_crowns, load_frames, tooth_axes
from validate_static_gingiva import load_gum


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--case", default="1")
    ap.add_argument("--mesh", required=True)
    ap.add_argument("--tooth", required=True)
    ap.add_argument("--angles", default="0")
    ap.add_argument("--out", required=True)
    ap.add_argument("--tag", default="")
    a = ap.parse_args()
    frames = load_frames(a.case)
    crowns = load_crowns(a.case)
    gum = load_gum(Path(a.mesh))
    A = tooth_axes(frames[a.tooth], np.asarray(crowns[a.tooth].vertices))
    h = A["h"]
    for ang in [float(x) for x in a.angles.split(",")]:
        r = np.cos(np.radians(ang)) * A["f"] + np.sin(np.radians(ang)) * A["m"]  # radial direction
        normal = np.cross(A["u"], r)
        img = Image.new("RGB", (900, 900), "white"); dr = ImageDraw.Draw(img)
        S = 900 / (1.6 * h)
        def px(p):
            q = p - A["c"]
            return (450 + S * (q @ r), 560 - S * (q @ A["u"]))
        for k in range(-8, 9):
            y = 560 - S * k * 0.1 * h
            dr.line([(0, y), (900, y)], fill=(235, 235, 235))
        for mesh, col in [(gum, (200, 40, 60))] + [(crowns[f], (60, 60, 60) if f == a.tooth else (150, 150, 200)) for f in crowns]:
            sec = mesh.section(plane_origin=A["c"], plane_normal=normal)
            if sec is None:
                continue
            for ent in sec.entities:
                pts = sec.vertices[ent.points]
                dr.line([px(p) for p in pts], fill=col, width=2)
        # O->G marks
        for name, t in (("O", 0.0), ("G", h)):
            p = A["O"] + A["u"] * t
            y = 560 - S * ((p - A["c"]) @ A["u"])
            dr.text((5, y - 6), f"{name} level", fill=(0, 0, 0))
        dr.text((5, 5), f"tooth {a.tooth}, angle {ang:+.0f} deg from facial (right = that direction); grid 0.1 O-G {a.tag}", fill=(0, 0, 0))
        Path(a.out).mkdir(parents=True, exist_ok=True)
        img.save(Path(a.out) / f"section-{a.tag}{a.tooth}-{int(ang):+d}.png")


if __name__ == "__main__":
    main()
