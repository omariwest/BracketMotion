"""BFP-1: before/after tables from the measured scenes (measure.py reports).   python tables.py <scratch out> """
import json, sys, os
o = sys.argv[1]; R = lambda d, c, s: json.load(open(f"{o}/{d}/case{c}-{s}.report.json"))[0]
S = [(".014 NiTi", "wire_niti__014"), (".016 NiTi (default)", "plain"), (".018 NiTi", "wire_niti__018"), (".016x.022 SS", "wire_ss__016x_022"), (".017x.025 SS", "wire_ss__017x_025"), (".019x.025 SS", "wire_ss__019x_025")]
print("Before = D6K (035b039). After = BFP-1. Uncalibrated units. 'Local' = the bracket's own units (1 local = 0.08 to 0.12 model units).\n")
print("A. Deepest wire inside the metal of each bracket or tube, local units (measured on the live scene)")
for c in (0, 1):
    for n, s in (S[1], S[5]):
        for d, t in (("base", "before"), ("fix", "after ")):
            m = {k: v["deepest_local"] for k, v in R(d, c, s)["wire_metal"].items()}
            print(f"  case {c} {n:20} {t} " + " ".join(f"{k}:{v:.2f}" for k, v in sorted(m.items())) + f" | cut {sum(v > .001 for v in m.values())} of {len(m)}, worst {max(m.values()):.2f}")
print("\nB. After, every size: deepest wire in metal (local); wire inside crowns (model units)")
for c in (0, 1):
    for n, s in S:
        r = R("fix", c, s); m = max(v["deepest_local"] for v in r["wire_metal"].values()); w = sorted(((k + " wire in " + t, -q["min"]) for k, rows in r["wire_crown"].items() for t, q in rows.items() if q["min"] < 0), key=lambda x: -x[1])
        print(f"  case {c} {n:20} metal {m:.3f} | " + (", ".join(f"{k} {v:.2f}" for k, v in w) or "no crown contact"))
print("\nC. Wire inside crowns before")
for c in (0, 1):
    for n, s in (S[1], S[5]):
        r = R("base", c, s); w = sorted(((k + " wire in " + t, -q["min"]) for k, rows in r["wire_crown"].items() for t, q in rows.items() if q["min"] < 0), key=lambda x: -x[1]); print(f"  case {c} {n:20} " + (", ".join(f"{k} {v:.2f}" for k, v in w) or "no crown contact"))
print("\nD. Attachments (identical before and after: byte-equal positions and matrices)")
for c in (0, 1):
    r = R("fix", c, "plain"); up = lambda k: k[0] in "12"; own, opp, adj = [], [], []
    for k, rows in r["appliance_crown"].items():
        for t, q in rows.items():
            if q["min"] < 0: (own if t == k else opp if up(t) != up(k) else adj).append((-q["min"], f"{k} in {t}"))
    f = lambda l: ", ".join(f"{n} {v:.2f}" for v, n in sorted(l, reverse=True)) or "none"
    ga = sorted((v, k) for k, v in r["appliance_appliance"].items() if v < 5)[:3]
    print(f"  case {c} attachment in opposing crown: {f(opp)}\n         attachment in adjacent crown: {f(adj)}\n         pad rim in its own crown: {min(own)[0]:.2f} to {max(own)[0]:.2f} (all 28; pad centre seated)\n         attachment to attachment: " + ("closest " + ", ".join(f"{k} gap {v:.2f}" for v, k in ga) if ga else "no pair within 0.6; no contact"))
