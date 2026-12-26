"""D6D-3R1 Part E probe: a per-tooth rigid signed-distance grid (tooth-local, built once at
rest, moves with the crown) against the exact KD-tree crown distance used by field().
Usage: python probe_rigid_sdf.py [case] [arch] [tooth]   (default 0 upper 12)."""
import sys, time, json
sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parent))
import numpy as np
from scipy.ndimage import map_coordinates
import build_full_arch as B

CASE, ARCH, TOOTH = (sys.argv[1:4] + ["0", "upper", "12"][len(sys.argv[1:4]):])
ctx, _ = B.build_context_cached(CASE, ARCH)
H = ctx["H"]; BOUND = B.P["bound_H"] * H
T = ctx["teeth"][TOOTH]

def kd(pts):
    out = np.full(len(pts), BOUND)
    d, j = T["tree"].query(pts, distance_upper_bound=BOUND, workers=-1)
    ok = np.isfinite(d)
    s = np.sign(np.einsum("ij,ij->i", pts[ok] - T["S"][j[ok]], T["N"][j[ok]]))
    out[ok] = d[ok] * s
    return out

res = {}
for sp_H in (0.04, 0.02):
    sp = sp_H * H
    lo = T["lo"] - BOUND; hi = T["hi"] + BOUND
    axes = [np.arange(lo[k], hi[k] + sp, sp) for k in range(3)]
    G = np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)
    t = time.time(); grid = kd(G).reshape([len(a) for a in axes]).astype(np.float32); pre = time.time() - t
    rng = np.random.default_rng(1)
    # test points: a shell 0..0.3 H around the crown (where the margin cut is decided)
    k = rng.integers(0, len(T["S"]), 200000)
    q = T["S"][k] + T["N"][k] * rng.uniform(-0.05, 0.3, (200000, 1)) * H + rng.normal(size=(200000, 3)) * 0.02 * H
    t = time.time(); ref = kd(q); t_kd = time.time() - t
    t = time.time(); idx = ((q - lo) / sp).T; approx = map_coordinates(grid, idx, order=1, mode="nearest"); t_gr = time.time() - t
    err = np.abs(approx - ref) / H
    res[f"{sp_H}H"] = dict(grid_shape=list(grid.shape), grid_MB=grid.nbytes / 1e6, precompute_s=round(pre, 2),
                           kd_200k_s=round(t_kd, 3), grid_200k_s=round(t_gr, 3), speedup=round(t_kd / t_gr, 1),
                           err_p50_H=float(np.percentile(err, 50)), err_p95_H=float(np.percentile(err, 95)),
                           err_max_H=float(err.max()))
    print(sp_H, res[f"{sp_H}H"], flush=True)
from arch_common import OUT_ROOT
out = OUT_ROOT / "movement-preview" / f"case{CASE}-{ARCH}-{TOOTH}-rigid-sdf-probe.json"
out.parent.mkdir(parents=True, exist_ok=True)
res["note"] = "timings measured while other generation jobs shared the CPU; ratio is the meaningful figure"
json.dump(res, open(out, "w"), indent=1); print(out)
