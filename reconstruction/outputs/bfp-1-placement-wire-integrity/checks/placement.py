"""BFP-1: placement audit of all 28 attachments per case, from the exported live scene against the prepared landmark frames.
  python placement.py <repo> <scene case0> <scene case1>"""
import json, sys, os
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from measure import load, scene, T
U = lambda v: np.asarray(v, float) / np.linalg.norm(v)
ang = lambda a, b: np.degrees(np.arccos(np.clip(np.dot(U(a), U(b)), -1, 1)))
repo = sys.argv[1]
for c, path in enumerate(sys.argv[2:4]):
    S = load(path); F = {str(t["fdi"]): t["frame"] for t in json.load(open(f"{repo}/public/appliance-preview/case{c}.appliance-frames.json", encoding="utf8"))["teeth"]}
    print(f"== case {c}: tooth | scale | det>0 | long axis vs slot height, deg | landmark facial vs bracket facial, deg | pad to enamel at centre | hook/distal side ok | slot vs line to neighbours, deg")
    order = ["17","16","15","14","13","12","11","21","22","23","24","25","26","27"], ["47","46","45","44","43","42","41","31","32","33","34","35","36","37"]
    for arch in order:
        pos = {k: (S["appliance"][k]["m"] @ [0, 0, -4.8, 1])[:3] for k in arch}
        for i, k in enumerate(arch):
            a = S["appliance"][k]; m = a["m"]; X, Y, Z = m[:3, 0], m[:3, 1], m[:3, 2]; s = np.linalg.norm(X); f = F[k]; molar = k[1] in "67"
            facial = np.asarray(f["facial"], float); la = U(f["long_axis"]); fp = facial - la * facial.dot(la)
            pad = scene(S["crown"][k]["v"], S["crown"][k]["f"]); L = a["v"]; inv = np.linalg.inv(m); loc = L @ inv[:3, :3].T + inv[:3, 3]
            mid = loc[(abs(loc[:, 0]) < 3) & (abs(loc[:, 1]) < 3)]; back = mid[mid[:, 2].argmax()]; d = float(pad.compute_signed_distance(T([(m @ [*back, 1])[:3]]), nsamples=5).numpy()[0])
            # the hook (or a tube's longer mesial flare) is what makes a family handed: farthest gingival point off the mid-line
            g = loc[:, 1] * (-1 if molar else 1); tip = loc[g.argmax()]; nb = [pos[arch[j]] for j in (i - 1, i + 1) if 0 <= j < 14]; along = (nb[-1] - nb[0]) if len(nb) == 2 else (pos[arch[1]] - pos[arch[0]] if i == 0 else pos[arch[13]] - pos[arch[12]])
            distal = (pos[arch[i - 1]] - pos[k] if i <= 6 and i > 0 else pos[arch[i + 1]] - pos[k] if i >= 7 and i < 13 else (pos[k] - pos[arch[1]] if i == 0 else pos[k] - pos[arch[12]]))
            side = "symmetric" if k[1] in "12" else "yes" if tip[0] * np.dot(U(X), distal) > 0 else "NO"
            t = ang(X, along); t = min(t, 180 - t); y = ang(Y if not molar else -Y, la)
            print(f"  {k} | {s:.4f} | {np.linalg.det(m[:3,:3]) > 0} | {y:4.1f} | {ang(-Z, fp):4.1f} | {d:+.3f} | {side} | {t:4.1f}")
