"""D6D-3 review boards (Pillow): full arch per case, case comparison, movement.

Run after the final renders (arch_scene.py --stage final) and the validators.
Status lines are read from the computed reports, never typed in.
"""
from __future__ import annotations

import json
from pathlib import Path

from make_d6d2_boards import grid  # same layout helper as D6D-2

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "reconstruction/outputs/d6d-3-full-arch-gingiva"
D6D2 = ROOT / "reconstruction/outputs/d6d-2-adaptive-gingiva"
VIEWS = ("frontal", "right", "left", "oblique", "upper-occlusal", "lower-occlusal")


def status(case):
    out = []
    for arch in ("upper", "lower"):
        p = OUT / f"case{case}" / f"validation-{arch}.json"
        if not p.exists():
            out.append((f"case {case} {arch}: validation report missing", False))
            continue
        rep = json.loads(p.read_text())
        failed = [k for k, v in rep["checks"].items() if v.get("passed") is False]
        out.append((f"case {case} {arch} computed checks: "
                    + ("all engineering targets met" if not failed else "NOT met - " + ", ".join(failed)), not failed))
    return out


def renders(case):
    return OUT / f"case{case}" / "renders"


def main():
    for case in ("1", "0"):
        r = renders(case)
        rows = []
        for v in VIEWS:
            off = r / f"final-{v}-gingiva-off.png"
            rows.append((v.replace("-", " "), [off if off.exists() else None, r / f"final-{v}.png", r / f"appliances-{v}.png"]))
        rows.append(("detail 12\n13-12-11 papillae", [None, r / "final-detail-12.png", r / "appliances-detail-12.png"]))
        grid(OUT / f"d6d-3-case{case}-full-arch-board.jpg",
             f"D6D-3  Full-arch gingiva - case {case}, upper 17-27 and lower 37-47",
             "Crowns only · generated gingiva · with the established brackets, tubes and archwire (placement unchanged) "
             "· illustrative soft tissue, not approved",
             ["Crowns only", "Generated gingiva", "With appliances"], rows, status(case), tile=(780, 520))

    rows = [(v.replace("-", " "), [renders("0") / f"final-{v}.png", renders("1") / f"final-{v}.png"]) for v in VIEWS]
    grid(OUT / "d6d-3-case-comparison-board.jpg",
         "D6D-3  Same generator, two cases",
         "Each gingiva is generated from that case's own crowns and frames; no case-specific parameters",
         ["Case 0", "Case 1"], rows, status("0") + status("1"), tile=(900, 600))

    mv = OUT / "movement"
    mrep = mv / "case1-regeneration-report.json"
    mst = []
    if mrep.exists():
        m = json.loads(mrep.read_text())
        for name, t in m["poses"].items():
            for mode in ("full", "local"):
                if mode in t:
                    failed = t[mode]["failed_checks"]
                    # which failing teeth lie in the moved region (moved teeth and neighbours), from the report itself
                    vp = OUT / "case1" / "_work" / "upper" / f"pose-{name}-{mode}" / "diagnostic-validation.json"
                    local = ""
                    if vp.exists():
                        ch = json.loads(vp.read_text())["checks"]
                        region = {"13", "12", "11", "21", "22"}   # every moved tooth and its neighbours in these poses
                        bad = sorted({f for f, x in ch["margin_seal_and_alignment"]["per_tooth"].items() if x["p95_OG"] > 0.02}
                                     | {f for f, x in ch["no_tissue_on_biting_side"]["per_tooth"].items() if x["vertices"]})
                        inreg = [f for f in bad if f in region]
                        local = (f"; moved region 13-22: " + ("seal and biting side met" if not inreg
                                                              else "NOT met at " + ", ".join(inreg)))
                    mst.append((f"case 1 {name} - {mode} regeneration ({t[mode]['seconds']:.0f} s): "
                                + ("all computed checks met" if not failed else "NOT met - " + ", ".join(failed)) + local,
                                not failed))
    lbs = D6D2 / "movement"
    rows = [
        ("rotate 12 by 15 deg\nfrontal detail", [renders("1") / "final-detail-12.png",
                                                lbs / "case1-rotate_12-frontal-detail-full.png",
                                                mv / "case1-rotate_12_15deg-full-detail-12.png",
                                                mv / "case1-rotate_12_15deg-local-detail-12.png"]),
        ("diastema 11/21\n0.15 O->G", [renders("1") / "final-frontal.png",
                                       lbs / "case1-diastema_11_21-frontal-detail-full.png",
                                       mv / "case1-diastema_11_21_0.15OG-full-frontal.png",
                                       mv / "case1-diastema_11_21_0.15OG-local-frontal.png"]),
        ("extrude 12\n0.10 O->G", [renders("1") / "final-detail-12.png", None,
                                   mv / "case1-extrude_12_0.10OG-full-detail-12.png",
                                   mv / "case1-extrude_12_0.10OG-local-detail-12.png"]),
    ]
    grid(OUT / "d6d-3-movement-board.jpg",
         "D6D-3  Movement: skinned preview vs regeneration at the finalised position - case 1",
         "LBS column: D6D-2 per-tooth skin at full movement (anterior segment) · regeneration columns: full-arch generator "
         "re-run at the moved crowns · illustrative, not biological prediction",
         ["Rest", "LBS full movement (D6D-2)", "Full regeneration", "Local regeneration"], rows, mst, tile=(720, 480))
    print("boards written")


if __name__ == "__main__":
    main()
