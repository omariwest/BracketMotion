"""Diagnostics: field components at gingiva vertices that sit on the biting side of a tooth.

    python probe_field.py --case 1 --arch upper --tag dbg --tooth 27
"""
from __future__ import annotations

import argparse

import numpy as np
import trimesh

import build_full_arch as B
from arch_common import case_paths
from gingiva_common import winding_inside


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--case", default="1"); ap.add_argument("--arch", default="upper")
    ap.add_argument("--tag", default="dbg"); ap.add_argument("--tooth", default="27")
    ap.add_argument("--below", type=float, default=0.03)
    a = ap.parse_args()
    ctx = B.build_context(a.case, a.arch)
    g = trimesh.load(case_paths(a.case, a.arch)["work_arch"] / a.tag / "gingiva-budget.glb", force="mesh")
    V = np.asarray(g.vertices)
    T = ctx["teeth"][a.tooth]
    d = T["tree"].query(V)[0]
    near = np.nonzero(d < 0.25 * T["h"])[0]
    p = V[near]
    out = np.ones(len(p), bool)
    for f, m in ctx["meshes"].items():
        out &= ~winding_inside(m.vertices, m.faces, p)
    t = (p - T["O"]) @ T["u"]
    phi = np.arctan2((p - T["c"]) @ T["m"], (p - T["c"]) @ T["f"])
    phis, prof, info = ctx["margins"][a.tooth]
    M = np.interp(phi, phis, prof, period=2 * np.pi)
    bad = out & (t < M - a.below * T["h"])
    q = p[bad]
    print(f"{a.tooth}: h={T['h']:.2f} zenith_t={info['zenith_t']/T['h']:.3f} palatal_t={info['palatal_t']/T['h']:.3f} "
          f"design-margin violations: {bad.sum()}")
    if not bad.any():
        return
    comp = {}
    f = B.field(ctx, q, comp)
    for i in range(min(12, len(q))):
        print(f" t={t[bad][i]/T['h']:.3f} M={M[bad][i]/T['h']:.3f} phi={np.degrees(phi[bad][i]):6.1f} dist={d[near][bad][i]/T['h']:.3f} "
              + " ".join(f"{k}={v[i]:+.3f}" for k, v in comp.items()) + f" field={f[i]:+.3f}")


if __name__ == "__main__":
    main()
