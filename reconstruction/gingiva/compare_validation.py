"""D6D-3R1: tabulate validation reports side by side (read-only).

    python compare_validation.py --label D6D-3 <dir-or-files...> --label D6D-3R1 <dir-or-files...> [--json out.json]

For every case/arch report it lists each original check (passed / failed, with the failing teeth)
and the replacement evidence. Thresholds are read from the reports themselves, never redefined here.
"""
import argparse
import json
import sys
from pathlib import Path


def failing_teeth(name, chk, tg):
    pt = chk.get("per_tooth") or {}
    out = []
    if name == "margin_seal_and_alignment":
        out = [f"{k}:{v['p95_OG']}" for k, v in pt.items() if v.get("p95_OG") is not None and v["p95_OG"] > tg.get("margin_seal_p95_OG", 0.02)]
    elif name == "facial_coverage":
        lo, hi = tg.get("facial_coverage_median_OG", [0.05, 0.15])
        out = [f"{k}:{v['median_OG']}" for k, v in pt.items() if v.get("median_OG") is None or not lo <= v["median_OG"] <= hi]
    elif name == "no_tissue_on_biting_side":
        out = [f"{k}:{v['vertices']}" for k, v in pt.items() if v.get("vertices")]
    elif name == "papilla_tips":
        out = [f"{k}:tip={v.get('tip_above_contact_OG')}" for k, v in (chk.get("per_embrasure") or {}).items()
               if v.get("between_contact_and_cervical_line") is False]
    elif name == "dome_concealment":
        out = [f"{k}:{v['uncovered']}" for k, v in pt.items() if v.get("uncovered")]
    elif name == "coverage_continuity":
        out = [f"{k}:{v}" for k, v in pt.items() if v]
    return out


def load(paths):
    reps = {}
    for p in paths:
        p = Path(p)
        files = sorted(p.rglob("*validation-*.json")) if p.is_dir() else [p]
        for f in files:
            r = json.loads(f.read_text())
            reps[f"case{r['case']}-{r['arch']}"] = (f, r)
    return reps


def main():
    groups, cur = [], None
    argv = sys.argv[1:]
    out_json = None
    i = 0
    while i < len(argv):
        if argv[i] == "--label":
            cur = (argv[i + 1], []); groups.append(cur); i += 2
        elif argv[i] == "--json":
            out_json = argv[i + 1]; i += 2
        else:
            cur[1].append(argv[i]); i += 1
    table = {}
    for label, paths in groups:
        for key, (f, r) in load(paths).items():
            tg = r.get("targets", {})
            row = {"file": str(f), "overall_passed": r.get("overall_passed"),
                   "overall_passed_with_replacements": r.get("overall_passed_with_replacements"), "checks": {}, "replacements": {}}
            for name, chk in r["checks"].items():
                row["checks"][name] = {"passed": chk.get("passed"), "failing": failing_teeth(name, chk, tg)}
            for name, ev in (r.get("replacement_evidence") or {}).items():
                fail = []
                if name == "seal_exact":
                    fail = [f"{k}:{v['p95_OG']}" for k, v in ev["per_tooth"].items() if v.get("p95_OG") is None or v["p95_OG"] > ev["threshold_p95_OG"]]
                elif name == "biting_side_classified":
                    fail = [f"{k}:{v['genuine']}" for k, v in ev["per_tooth"].items() if v["genuine"]]
                row["replacements"][name] = {"passed": ev.get("passed"), "failing": fail}
            table.setdefault(key, {})[label] = row
    for key in sorted(table):
        print(f"\n== {key}")
        labels = list(table[key])
        names = sorted({n for l in labels for n in table[key][l]["checks"]} | {"R:" + n for l in labels for n in table[key][l]["replacements"]})
        for n in names:
            cells = []
            for l in labels:
                row = table[key][l]
                c = row["replacements"].get(n[2:]) if n.startswith("R:") else row["checks"].get(n)
                if c is None:
                    cells.append(f"{l}: -")
                else:
                    s = "PASS" if c["passed"] else ("n/a" if c["passed"] is None else "FAIL")
                    cells.append(f"{l}: {s}" + (f" [{', '.join(c['failing'][:8])}{' ...' if len(c['failing']) > 8 else ''}]" if c["failing"] and not c["passed"] else ""))
            print(f"  {n:28s} " + " | ".join(cells))
        print("  overall (original checks)    " + " | ".join(f"{l}: {table[key][l]['overall_passed']}" for l in labels))
        print("  overall (with replacements)  " + " | ".join(f"{l}: {table[key][l]['overall_passed_with_replacements']}" for l in labels))
    if out_json:
        Path(out_json).write_text(json.dumps(table, indent=1, allow_nan=False))


if __name__ == "__main__":
    main()

