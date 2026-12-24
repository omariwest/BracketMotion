"""D6D-1R comparison board: crowns alone vs. crowns with the static gingiva.

Run with the reconstruction virtualenv (needs Pillow) after static_scene.py --stage final.
"""
from __future__ import annotations

import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "reconstruction/outputs/d6d-1r-static-gingiva"
ROWS = ("frontal", "right-three-quarter", "left-three-quarter", "incisal", "palatal", "papilla-11-21-close-up")
TILE_W, TILE_H = 900, 600
LABEL_W, HEAD, FOOT, PAD = 300, 190, 110, 16
BG, INK, MUTED = (247, 247, 249), (34, 36, 42), (104, 108, 118)


def font(size, bold=False):
    for name in (("segoeuib.ttf", "arialbd.ttf") if bold else ("segoeui.ttf", "arial.ttf")):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def main():
    report_path = OUT / "d6d-1r-validation-report.json"
    status = "validation report missing"
    if report_path.exists():
        rep = json.loads(report_path.read_text())
        failed = [k for k, v in rep["checks"].items() if v.get("passed") is False]
        status = ("computed checks: all engineering targets met" if not failed
                  else "computed checks: NOT met - " + ", ".join(failed))
    W = LABEL_W + 2 * TILE_W + 3 * PAD
    H = HEAD + len(ROWS) * (TILE_H + PAD) + FOOT
    board = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(board)
    d.text((PAD, 24), "D6D-1R  Static upper anterior gingiva - case 1, FDI 13-23", font=font(46, True), fill=INK)
    d.text((PAD, 86), "Illustrative soft tissue for founder review · not visually or clinically approved", font=font(28), fill=MUTED)
    x_off, x_on = LABEL_W + PAD, LABEL_W + 2 * PAD + TILE_W
    d.text((x_off, HEAD - 40), "Crowns only", font=font(28, True), fill=INK)
    d.text((x_on, HEAD - 40), "Crowns + static gingiva", font=font(28, True), fill=INK)
    for i, view in enumerate(ROWS):
        y = HEAD + i * (TILE_H + PAD)
        d.text((PAD, y + TILE_H // 2 - 20), view.replace("-", " "), font=font(30, True), fill=INK)
        for x, state in ((x_off, "off"), (x_on, "on")):
            p = OUT / f"{view}-gingiva-{state}.png"
            if p.exists():
                board.paste(Image.open(p).convert("RGB").resize((TILE_W, TILE_H), Image.LANCZOS), (x, y))
            else:
                d.rectangle((x, y, x + TILE_W, y + TILE_H), outline=MUTED, width=3)
                d.text((x + 30, y + 30), f"missing: {p.name}", font=font(26), fill=MUTED)
    yf = H - FOOT + 20
    d.text((PAD, yf), status, font=font(28), fill=INK)
    d.text((PAD, yf + 42), "Photo-guided approximation · clinician review required.", font=font(28), fill=MUTED)
    board.save(OUT / "d6d-1r-comparison-board.jpg", quality=92)

    # Isolated gingiva sheet: the tissue alone, plus the frontal detail with crowns.
    sheet = Image.new("RGB", (3 * TILE_W + 4 * PAD, TILE_H + 2 * PAD + 70), BG)
    sd = ImageDraw.Draw(sheet)
    for k, (name, label) in enumerate((("isolated-gingiva-frontal.png", "gingiva alone - frontal"),
                                       ("isolated-gingiva-right-three-quarter.png", "gingiva alone - right three-quarter"),
                                       ("frontal-detail-gingiva-on.png", "frontal detail"))):
        x = PAD + k * (TILE_W + PAD)
        p = OUT / name
        if p.exists():
            sheet.paste(Image.open(p).convert("RGB").resize((TILE_W, TILE_H), Image.LANCZOS), (x, PAD))
        sd.text((x, TILE_H + PAD + 16), label, font=font(28, True), fill=INK)
    sheet.save(OUT / "d6d-1r-isolated-and-detail-sheet.jpg", quality=92)
    print("boards written")


if __name__ == "__main__":
    main()
