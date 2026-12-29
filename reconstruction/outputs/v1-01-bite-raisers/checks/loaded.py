"""V1-01: ligatures, chains and elastics of the fully loaded scenes against opposing crowns and the pads, in both bites.
Positive = clear, negative = inside.   python loaded.py <data dir> <case>"""
import os, sys, numpy as np
from measure import load, scene, sd, dense
d, c = sys.argv[1:3]; up = lambda k: k == "upper" or k[0] in "12"; print(f"CASE {c}")
for state in ("chains-elastic2", "steel-elastic3"):
    rows = {}
    for bite, f in (("original", f"{d}/case{c}-{state}.json"), ("preview", f"{d}/case{c}-{state}-raised.json")):
        S = load(f); C = S["crown"]; sc = {k: scene(m["v"], m["f"]) for k, m in C.items()}; P = {k: scene(m["v"], m["f"]) for k, m in S.get("raiser", {}).items() if m["shown"]}
        for kind in ("tie", "chain", "elastic"):
            for k, m in S.get(kind, {}).items():
                if not m["shown"] or not len(m["v"]): continue
                p = dense(m["v"], m["f"], .2) if kind != "elastic" else m["v"]
                near = lambda s, v: float(sd(s, p[((p > v.min(0) - 3) & (p < v.max(0) + 3)).all(1)]).min()) if ((p > v.min(0) - 3) & (p < v.max(0) + 3)).all(1).any() else 9.
                opp = {u: near(sc[u], C[u]["v"]) for u in C if kind == "elastic" or up(u) != up(k)}; u = min(opp, key=opp.get); pads = {q: near(P[q], S["raiser"][q]["v"]) for q in P}
                rows.setdefault(f"{kind} {k}", {})[bite] = f"{u} {opp[u]:+.2f}" + (f", pad {min(pads, key=pads.get)} {min(pads.values()):+.2f}" if pads and min(pads.values()) < 9 else "")
    print(" ", state); [print(f"    {k:14} original: {v.get('original', 'not drawn'):14} preview: {v.get('preview', 'not drawn')}") for k, v in rows.items() if k.startswith(("elastic", "chain")) or "-" in v.get("original", "")+v.get("preview", "")]
