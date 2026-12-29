"""BFP-2 contact comparison: every appliance/part pair in the exported live scenes, BFP-1 against BFP-2.
  python compare_contacts.py <before dir> <after dir>
Signed clearance in uncalibrated model units (negative: inside). Pairs that differ by more than 0.005 are listed."""
import json, os, sys
before, after = sys.argv[1:3]
def flat(x, path=()):
    if isinstance(x, dict):
        for k, v in x.items(): yield from flat(v, path + (k,))
    elif isinstance(x, list):
        yield path, x
    else: yield path, x
T = .004
same = 0
for case in "10":
    for kind in ("chains", "elastic", "steel", "ties"):
        a, b = (dict(flat(json.load(open(f"{d}/dep-case{case}-{kind}.json")))) for d in (before, after))
        touching = [sum(1 for v in s.values() if isinstance(v, (int, float)) and v < -T) for s in (a, b)]
        rows = []
        for k in sorted(set(a) | set(b)):
            va, vb = a.get(k), b.get(k)
            if va == vb or all(isinstance(v, (int, float)) and abs((va or 0) - (vb or 0)) <= .005 for v in (va, vb)): same += 1; continue
            if all(v is None or not isinstance(v, (int, float)) or v > .05 for v in (va, vb)) : continue
            rows.append(f"   {' / '.join(k)}: {va} -> {vb}")
        print(f"case {case} {kind}: contacts {touching[0]} -> {touching[1]}")
        print("\n".join(rows))
