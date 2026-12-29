import sys,numpy as np;sys.path.insert(0,sys.argv[1]+r"\h")
from measure import load,scene,dense,T
for c in "01":
  for d in ("base","fix"):
    for st in ("plain","wire_ss__019x_025"):
      S=load(sys.argv[1]+rf"\out\{d}\case{c}-{st}.json"); r=[]
      for k,w in S["wire"].items():
        p=dense(w["v"],w["f"],.1)
        g=[scene(m["v"],m["f"]).compute_distance(T(p)).numpy() for i,m in S["gum"].items() if k in i.lower()] or [scene(m["v"],m["f"]).compute_distance(T(p)).numpy() for m in S["gum"].values()]
        r.append(f"{k} {min(x.min() for x in g):.3f}")
      print("case",c,d,st,"wire-gum closest",r, list(S["gum"]))
