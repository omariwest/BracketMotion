"""Print a compact summary of D6D-3 validation reports (failing teeth only).

    python summarize_validation.py <report.json> [...]
"""
import json
import sys

for path in sys.argv[1:]:
    r = json.load(open(path))
    c = r["checks"]
    print(f"== {path.split(chr(92))[-1]} case {r['case']} {r['arch']}: overall {r['overall_passed']}")
    for k, v in c.items():
        if v.get("passed", True):
            continue
        if k == "facial_coverage":
            bad = {f: x["median_OG"] for f, x in v["per_tooth"].items() if not (0.05 <= (x["median_OG"] or 0) <= 0.15)}
        elif k == "margin_seal_and_alignment":
            bad = {f: x["p95_OG"] for f, x in v["per_tooth"].items() if x["p95_OG"] > 0.02}
        elif k == "no_tissue_on_biting_side":
            bad = {f: (x["vertices"], x["worst_incisal_of_margin_OG"]) for f, x in v["per_tooth"].items() if x["vertices"]}
        elif k == "papilla_tips":
            bad = {e: (x["tip_above_contact_OG"], x["cervical_line_above_contact_OG"]) for e, x in v["per_embrasure"].items()
                   if not x["between_contact_and_cervical_line"]}
        elif k == "coverage_continuity":
            bad = {f: n for f, n in v["hole_samples_per_tooth"].items() if n}
        elif k == "dome_concealment":
            bad = {f: x["uncovered"] for f, x in v["per_tooth"].items() if x["uncovered"]}
        elif k == "appliance_clearance":
            bad = {f: x["inside_tissue"] for f, x in v["appliances"].items() if x["inside_tissue"]}
            bad["archwire"] = v["archwire"]["inside_tissue"]
        else:
            bad = {kk: vv for kk, vv in v.items() if kk != "passed"}
        print(f"  FAIL {k}: {json.dumps(bad)[:600]}")
