"""D6D-3R1 review boards (Pillow): per case D6D-3 vs D6D-3R1 (same cameras, lighting and neutral
temporary materials) and D6D-3R1 with the established appliances; plus a movement-preview board.

Run after run_d6d3r1_final.ps1 and render_d6d3_reference.ps1. Status lines are read from the computed
reports, never typed in.
"""
from __future__ import annotations

import json
from pathlib import Path

from make_d6d2_boards import grid  # same layout helper as D6D-2 / D6D-3

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "reconstruction/outputs/d6d-3r1-gingiva-refinement"
VIEWS = [("frontal", "front"), ("right", "right lateral"), ("left", "left lateral"), ("oblique", "oblique"),
         ("upper-occlusal", "upper occlusal\nupper arch only"), ("lower-occlusal", "lower occlusal\nlower arch only"),
         ("anterior", "anterior close-up"), ("tooth-47-post", "47 posterior\nretromolar"),
         ("tooth-37-post", "37 posterior\nretromolar"), ("tooth-17-post", "17 posterior\ntuberosity"),
         ("tooth-27-post", "27 posterior\ntuberosity"), ("detail-12", "13-12-11\nclose-up"),
         ("tooth-47-linguh", "47 lingual\n(horizontal)"), ("tooth-37-linguh", "37 lingual\n(horizontal)"),
         ("tooth-44-lingual", "44-45 lingual"), ("tooth-34-lingual", "34-35 lingual")]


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


def main():
    for case in ("0", "1"):
        r = OUT / f"case{case}" / "renders"
        ref = OUT / "d6d3-reference-renders" / f"case{case}"
        rows = [(lab, [ref / f"d6d3-{v}.png", r / f"final-{v}.png", r / f"appliances-{v}.png"]) for v, lab in VIEWS]
        grid(OUT / f"d6d-3r1-case{case}-review-board.jpg",
             f"D6D-3R1  Full-arch gingiva refinement - case {case}",
             "Same cameras, lighting and neutral temporary materials in every column · appliance placement unchanged · "
             "occlusal views show one arch only (explicit arch membership) · not approved",
             ["D6D-3 (previous)", "D6D-3R1 generated gingiva", "D6D-3R1 with appliances"], rows, status(case),
             tile=(660, 440))
    mv = OUT / "movement-preview"
    rows, st = [], []
    for name, view in (("rotate_12_15deg", "detail-12"), ("diastema_11_21_0.15OG", "frontal"), ("extrude_12_0.10OG", "detail-12")):
        rp = mv / f"case1-{name}-preview.json"
        if rp.exists():
            m = json.loads(rp.read_text())
            t = m["timings_s"]
            line = (f"case 1 {name}: preview {t['total_preview_s']:.1f} s (incremental context {t['incremental_context_s']:.1f} s, "
                    f"projection {t['projection_s']:.1f} s), field residual p95 {m['residual_after_OG_of_H']['p95']} H")
            if "preview_vs_offline_full" in m:
                line += f", vs offline regeneration p95 {m['preview_vs_offline_full']['p95_H']} H"
            st.append((line, True))
        rows.append((name.replace("_", " "), [mv / f"case1-rest-{view}.png",
                                               mv / f"case1-{name}-preview-{view}.png",
                                               mv / f"case1-{name}-full-{view}.png"]))
    grid(OUT / "d6d-3r1-movement-preview-board.jpg",
         "D6D-3R1  Movement preview (interactive candidate) vs offline regeneration - case 1 upper",
         "Preview: cached rest context, moved teeth updated rigidly, rest mesh projected onto the new field near the "
         "moved crowns · offline: full regeneration at the final voxel (reference) · illustrative, not biological prediction",
         ["Rest", "Preview (seconds)", "Offline regeneration (minutes)"], rows, st, tile=(780, 520))
    print("boards written")


if __name__ == "__main__":
    main()
