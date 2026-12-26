"""D6D-3R2 review boards (Pillow).

Board 1 / Board 2 (case 0 / case 1): R1 baseline vs R2 refined (same cameras, lighting and neutral temporary
materials) and R2 with the established appliances.
Board 3: posterior review - 37/47 distal, buccal and lingual, 43-45 lingual, 45 cervical closure, and
diagnostic cross-sections, R1 vs R2 for both cases.

Run after run_d6d3r2_final.ps1, render_r1_reference.ps1 and the section renders (README-D6D-3R2.md).
Status lines are read from the computed reports, never typed in.
"""
from __future__ import annotations

import json
from pathlib import Path

from make_d6d2_boards import grid  # same layout helper as D6D-2 / D6D-3 / D6D-3R1

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "reconstruction/outputs/d6d-3r2-posterior-fit"
VIEWS = [("frontal", "front"), ("right", "right lateral"), ("left", "left lateral"), ("oblique", "oblique"),
         ("upper-occlusal", "upper occlusal\nupper arch only"), ("lower-occlusal", "lower occlusal\nlower arch only"),
         ("anterior", "anterior close-up"), ("detail-12", "13-12-11\nclose-up"),
         ("tooth-47-post", "47 posterior\nretromolar"), ("tooth-37-post", "37 posterior\nretromolar"),
         ("tooth-17-post", "17 posterior\ntuberosity"), ("tooth-27-post", "27 posterior\ntuberosity"),
         ("tooth-47-linguh", "47 lingual\n(horizontal)"), ("tooth-37-linguh", "37 lingual\n(horizontal)"),
         ("tooth-44-lingual", "44-45 lingual"), ("tooth-34-lingual", "34-35 lingual"),
         ("tooth-26-facial", "26 buccal"), ("tooth-16-facial", "16 buccal")]
POSTERIOR = [("tooth-47-distal", "47 from distal"), ("tooth-37-distal", "37 from distal"),
             ("tooth-47-facial", "47 buccal"), ("tooth-37-facial", "37 buccal"),
             ("tooth-47-lingual", "47 lingual"), ("tooth-37-lingual", "37 lingual"),
             ("tooth-43-lingual", "43-44 lingual"), ("tooth-44-lingual", "44-45 lingual"),
             ("tooth-45-lingual", "45 cervical closure\nlingual"), ("tooth-45-facial", "45 cervical closure\nbuccal")]
# diagnostic sections: (row label, case 0 file stem, case 1 file stem); R1 in diagnostics/sections-r1,
# R2 in diagnostics/sections-final (same section_field.py arguments, mesh overlay = that version's rest mesh)
SECTIONS = [("section 45 / 34\nbucco-lingual", "section-c0-45-buccal-rest", "section-c1-34-buccal-rest"),
            ("section 47\nbucco-lingual", "section-c0-47-buccal-rest", "section-c1-47-buccal-rest"),
            ("section 37\nbucco-lingual", "section-c0-37-buccal-rest", "section-c1-37-buccal-rest"),
            ("section 47 / 37\nalong the arch", "section-c0-47-tangent-rest", "section-c1-37-tangent-rest"),
            ("plan section\n46 / 37 cervical", "section-c0-46-plan0.05-rest", "section-c1-37-plan0.15-rest")]


def status(case):
    out = []
    for arch in ("upper", "lower"):
        p = OUT / f"case{case}" / f"validation-{arch}.json"
        if not p.exists():
            out.append((f"case {case} {arch}: validation report missing", False))
            continue
        rep = json.loads(p.read_text())
        failed = [k for k, v in rep["checks"].items() if v.get("passed") is False]
        rfail = [k for k, v in (rep.get("replacement_evidence") or {}).items() if v.get("passed") is False]
        out.append((f"case {case} {arch} original checks: "
                    + ("all met" if not failed else "NOT met - " + ", ".join(failed)), not failed))
        out.append((f"case {case} {arch} replacement evidence: "
                    + ("met" if not rfail else "NOT met - " + ", ".join(rfail)), not rfail))
    return out


def cervical_status():
    """Cap exposure (independent measure_cervical.py), R1 -> R2, premolars and molars of both cases."""
    out = []
    for case in ("0", "1"):
        for arch in ("upper", "lower"):
            p = OUT / "cervical" / f"cervical-case{case}-{arch}.json"
            if not p.exists():
                out.append((f"case {case} {arch}: cervical report missing", False))
                continue
            res = json.loads(p.read_text())["results"]
            parts = []
            for f, b in res["R2"].items():
                a = res["R1"].get(f)
                if f[1] not in "4567" or a is None or a["cap_exposed"] is None or b["cap_exposed"] is None:
                    continue
                parts.append(f"{f} {a['cap_exposed']:.2f}>{b['cap_exposed']:.2f}")
            out.append((f"case {case} {arch} cap exposed R1>R2: " + ", ".join(parts), True))
    return out


def main():
    for case, n in (("0", 1), ("1", 2)):
        r = OUT / f"case{case}" / "renders"
        ref = OUT / "r1-reference-renders" / f"case{case}"
        rows = [(lab, [ref / f"r1-{v}.png", r / f"final-{v}.png", r / f"appliances-{v}.png"]) for v, lab in VIEWS]
        grid(OUT / f"d6d-3r2-board{n}-case{case}.jpg",
             f"D6D-3R2  Board {n} - posterior fit refinement - case {case}",
             "Same cameras, lighting and neutral temporary materials in every column · crowns, frames and appliance "
             "placement unchanged · occlusal and close-up views show one arch only · not approved",
             ["D6D-3R1 baseline", "D6D-3R2 refined gingiva", "D6D-3R2 with appliances"], rows, status(case),
             tile=(660, 440))
    rows = []
    for v, lab in POSTERIOR:
        rows.append((lab, [OUT / "r1-reference-renders/case0" / f"r1-{v}.png", OUT / "case0/renders" / f"final-{v}.png",
                           OUT / "r1-reference-renders/case1" / f"r1-{v}.png", OUT / "case1/renders" / f"final-{v}.png"]))
    s1, s2 = OUT / "diagnostics/sections-r1", OUT / "diagnostics/sections-final"
    for lab, c0, c1 in SECTIONS:
        rows.append((lab, [s1 / f"{c0}.png", s2 / f"{c0}.png", s1 / f"{c1}.png", s2 / f"{c1}.png"]))
    grid(OUT / "d6d-3r2-board3-posterior-review.jpg",
         "D6D-3R2  Board 3 - posterior review (37/47, 43-45, cervical closure, sections)",
         "Close-ups: same cameras per row · sections: pink = field inside, red = exported mesh, blue = margin cut, "
         "cyan = collar, magenta = papilla, purple = alveolus · not approved",
         ["case 0  D6D-3R1", "case 0  D6D-3R2", "case 1  D6D-3R1", "case 1  D6D-3R2"], rows, cervical_status(),
         tile=(600, 400))
    print("boards written")


if __name__ == "__main__":
    main()
