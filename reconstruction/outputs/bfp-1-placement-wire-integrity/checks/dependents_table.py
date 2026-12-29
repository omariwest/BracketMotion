"""Before/after table of appliances against crowns, brackets and the wire, from measure_dependents.py output.
   python dependents_table.py <folder with dep-*.json>"""
import json, os, sys
S = sys.argv[1]; T = 0.004
print("Before = D6K (035b039). After = BFP-1. Uncalibrated model units: depth inside the named part; 'clear' = at least 0.1 away,\n'gap' = closer than 0.1 without touching. Contacts of 0.004 or less are not listed. Chains are measured one way (their points in the other part).")
def show(v): return "clear" if v is None or v >= .1 else f"gap {v:.2f}" if v >= .005 else "touching, under 0.005" if v > -T else f"{-v:.2f}"
def load(names): 
    out = {}
    for n in names:
        p = f"{S}/dep-{n}.json"
        if os.path.exists(p): out.update(json.load(open(p)))
    return out
for title, sets, keep in [("Springs, ligatures (one run per setup)", ("dbase", "dfix"), lambda f: "chain" not in f and "elastic" not in f), ("Chains and combined setups", ("d2base", "d2fix"), lambda f: True), ("Case 0 spring 43-42", ("d3base", "d3fix"), lambda f: True)]:
    A, B = [load([d + "-0", d + "-1", d]) for d in sets]
    print("\n" + title)
    for f in sorted(A):
        if not keep(f): continue
        rows = {}
        for i, X in enumerate((A, B)):
            for part, r in X.get(f, {}).items():
                for t, v in r.items(): rows.setdefault((part, t), [None, None])[i] = v
        hit = [f"{p} in {t.replace(':', ' ')}: {show(a)} -> {show(b)}" for (p, t), (a, b) in sorted(rows.items()) if min(x for x in (a, b, 9) if x is not None) < -T]
        print(f"  {f[:-5]}: " + ("no contact, before or after" if not hit else "")); [print("     " + h) for h in hit]