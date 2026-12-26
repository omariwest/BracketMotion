"""D6D-3R1 diagnostic: contact gaps, papilla tips and frame tilts per interdental pair (read-only).

    python list_contacts.py --case 0 --arch upper

Reads the generator context (cached when available). Gaps in units of the pair's mean O->G.
"""
import argparse

import numpy as np

import build_full_arch as B

ap = argparse.ArgumentParser()
ap.add_argument("--case", default="0"); ap.add_argument("--arch", default="upper")
a = ap.parse_args()
ctx, cached = B.build_context_cached(a.case, a.arch)
T, H = ctx["teeth"], ctx["H"]
print(f"case {a.case} {a.arch}: H={H:.3f} (context {'cached' if cached else 'built'})")
for (x, y), e in ctx["emb"].items():
    tip_gap = float(np.interp(e["s_tip"], e["gap_heights"], e["gaps"]))
    print(f" {x}-{y}: contact gap {e['contact_gap'] / e['h']:.3f} O->G, gap at tip {tip_gap / e['h']:.3f}, "
          f"tip above contact {e['s_tip'] / e['h']:+.3f}, cervical {e['s_cerv'] / e['h']:+.3f}, "
          f"axes angle {np.degrees(np.arccos(np.clip(T[x]['u'] @ T[y]['u'], -1, 1))):.1f} deg")
for f in ctx["teeth_ids"]:
    print(f" {f}: tilt {T[f].get('tilt_deg', float('nan')):.1f} beta {T[f].get('tissue_beta', 0):.2f} h/H {T[f]['h'] / H:.2f}")
