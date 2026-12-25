"""D6D-2 review boards (Pillow): refinement before/after, case 0 adaptation, movement.

Run after the final renders and validators. Status lines are read from the
computed reports, never typed in.
"""
from __future__ import annotations

import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "reconstruction/outputs/d6d-2-adaptive-gingiva"
OLD = ROOT / "reconstruction/outputs/d6d-1r-static-gingiva"
BG, INK, MUTED, BAD = (247, 247, 249), (34, 36, 42), (104, 108, 118), (170, 40, 40)
BOUNDARY = "Photo-guided approximation · clinician review required."


def font(size, bold=False):
    for name in (("segoeuib.ttf", "arialbd.ttf") if bold else ("segoeui.ttf", "arial.ttf")):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def grid(path, title, subtitle, cols, rows, status, tile=(900, 600), label_w=300):
    TW, TH = tile
    PAD, HEAD = 16, 190
    foot = 70 + 40 * len(status)
    W = label_w + len(cols) * (TW + PAD) + PAD
    H = HEAD + len(rows) * (TH + PAD) + foot
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    d.text((PAD, 24), title, font=font(46, True), fill=INK)
    d.text((PAD, 86), subtitle, font=font(28), fill=MUTED)
    for c, lab in enumerate(cols):
        d.text((label_w + PAD + c * (TW + PAD), HEAD - 40), lab, font=font(28, True), fill=INK)
    for r, (lab, paths) in enumerate(rows):
        y = HEAD + r * (TH + PAD)
        for k, line in enumerate(lab.split("\n")):
            d.text((PAD, y + TH // 2 - 20 + 36 * k), line, font=font(30 if k == 0 else 24, k == 0), fill=INK if k == 0 else MUTED)
        for c, p in enumerate(paths):
            x = label_w + PAD + c * (TW + PAD)
            if p is None:
                continue
            p = Path(p)
            if p.exists():
                img.paste(Image.open(p).convert("RGB").resize((TW, TH), Image.LANCZOS), (x, y))
            else:
                d.rectangle((x, y, x + TW, y + TH), outline=MUTED, width=3)
                d.text((x + 30, y + 30), f"missing: {p.name}", font=font(26), fill=MUTED)
    yf = H - foot + 20
    for k, (line, ok) in enumerate(status):
        d.text((PAD, yf + 40 * k), line, font=font(28), fill=INK if ok else BAD)
    d.text((PAD, yf + 40 * len(status)), BOUNDARY, font=font(28), fill=MUTED)
    img.save(path, quality=92)


def static_status(case):
    p = OUT / f"case{case}" / "validation-report.json"
    if not p.exists():
        return [(f"case {case}: validation report missing", False)]
    rep = json.loads(p.read_text())
    failed = [k for k, v in rep["checks"].items() if v.get("passed") is False]
    return [(f"case {case} computed checks: " + ("all engineering targets met" if not failed else "NOT met - " + ", ".join(failed)),
             not failed)]


def main():
    views = ("frontal", "right-three-quarter", "left-three-quarter", "incisal", "palatal", "papilla-11-21-close-up")
    old_rep = json.loads((OLD / "d6d-1r-validation-report.json").read_text())
    old_failed = [k for k, v in old_rep["checks"].items() if v.get("passed") is False]
    grid(OUT / "d6d-2-refinement-before-after-board.jpg",
         "D6D-2  Anatomical refinement - case 1, FDI 13-23",
         "Left: D6D-1R (commit 9648fa2) · Right: D6D-2 refined · illustrative soft tissue, not approved",
         ["D6D-1R", "D6D-2 refined"],
         [(v.replace("-", " "), [OLD / f"{v}-gingiva-on.png", OUT / "case1" / f"{v}-gingiva-on.png"]) for v in views],
         [("D6D-1R computed checks: NOT met - " + ", ".join(old_failed), False)] + static_status("1"))

    rows = [(v.replace("-", " "), [OUT / "case0" / f"{v}-gingiva-off.png", OUT / "case0" / f"{v}-gingiva-on.png",
                                   OUT / "case1" / f"{v}-gingiva-on.png"]) for v in views]
    rows.append(("isolated\ngingiva alone", [OUT / "case0" / "isolated-gingiva-frontal.png",
                                             OUT / "case0" / "isolated-gingiva-right-three-quarter.png",
                                             OUT / "case1" / "isolated-gingiva-right-three-quarter.png"]))
    adapt = OUT / "adaptation-by-deformation-case1-to-case0.json"
    st = static_status("0") + static_status("1")
    if adapt.exists():
        a = json.loads(adapt.read_text())
        failed = [k for k, v in a["checks"].items() if v.get("passed") is False]
        st.append(("alternative (case 1 master deformed onto case 0): " + ("passes" if not failed else "fails " + ", ".join(failed))
                   + " - not used", True))
        rows.append(("approach (frontal)\nleft: case 1 deformed\nright: direct (used)", [OUT / "case0" / "_work" / "deformed-frontal.png",
                                                      OUT / "case0" / "frontal-gingiva-on.png", None]))
    grid(OUT / "d6d-2-case0-adaptation-board.jpg",
         "D6D-2  Automatic case adaptation - case 0 (same generator as case 1)",
         "Case 0 crowns only · case 0 generated gingiva · case 1 for reference · last row: deformed case 1 master vs direct generation",
         ["Case 0 crowns only", "Case 0 + generated gingiva", "Case 1 + generated gingiva"], rows, st)

    mst = []
    for case in ("1", "0"):
        mp = OUT / f"case{case}" / "movement-validation-report.json"
        if not mp.exists():
            continue
        m = json.loads(mp.read_text())
        for name, t in m["tests"].items():
            v = t["verdict"]
            bad = [k for k, x in v.items() if x is False and k != "passed"]
            bad += [f"posed {k}" for k, x in v["soft_tissue_checks_hold_at_every_measured_pose"].items() if x is False]
            mst.append((f"case {case} {name}: " + ("all computed movement checks met" if not bad else "NOT met - " + ", ".join(bad)), not bad))
    mv = OUT / "movement"
    lab = ["rest", "half way", "full movement", "returned"]
    rows = [
        ("rotate 12 by 15 deg\nincisal view", [mv / f"case1-rotate_12-incisal-{s}.png" for s in ("rest", "half", "full", "returned")]),
        ("rotate 12 by 15 deg\nfrontal detail\n(12 at left edge)",[mv / f"case1-rotate_12-frontal-detail-{s}.png" for s in ("rest", "half", "full")] + [None]),
        ("diastema 11/21\nfrontal detail", [mv / f"case1-diastema_11_21-frontal-detail-{s}.png" for s in ("rest", "half", "full", "returned")]),
        ("diastema 11/21\npapilla close-up", [mv / f"case1-diastema_11_21-papilla-11-21-close-up-{s}.png" for s in ("rest", "half", "full")] + [None]),
    ]
    grid(OUT / "d6d-2-movement-board.jpg",
         "D6D-2  Tooth movement with gingival adaptation - case 1 (per-tooth glTF skin)",
         "Illustrative geometric adaptation, not biological tissue prediction · crowns and gingiva evaluated from the exported GLB",
         lab, rows, mst, tile=(720, 480))
    print("boards written")


if __name__ == "__main__":
    main()
