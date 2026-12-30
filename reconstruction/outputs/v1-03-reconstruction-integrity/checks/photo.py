"""Photo-side helpers for V1-03: the authors' tooth outlines and depth-correct model outlines.
Only the outline annotations are read. The photographs themselves are never opened here.
"""
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

from common import *

W, H = 800, 600   # the grid the published fit worked on; annotations are 1440 x 1080


def outlines(records, case, view):
    """Closed regions of the annotation: label image at 1440 x 1080 (0 = line or outside, 1.. = one tooth each)."""
    line = np.asarray(Image.open(Path(records) / f"seg/valid/label/{case}-{view}.png").convert("L")) > 127
    lab, n = ndi.label(~ndi.binary_dilation(line, iterations=1))
    size = ndi.sum(np.ones_like(lab), lab, np.arange(n + 1)); border = set(np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    keep = [i for i in range(1, n + 1) if i not in border and size[i] > 900]
    out = np.zeros_like(lab)
    for k, i in enumerate(keep, 1): out[ndi.binary_dilation(lab == i, iterations=2)] = k
    return out, line


def to_grid(yx):
    """Annotation pixel (row, column) to the fit's 800 x 600 coordinates (u, v)."""
    return (np.asarray(yx, float)[:, ::-1] + 0.5) * W / 1440 - 0.5


def rays(cam, step=1):
    v, u = np.mgrid[0:H:step, 0:W:step].astype(float)
    k = cam["d"] / cam["f"]
    d = np.stack([(u - cam["u"]) * k, (v - cam["v"]) * k / cam.get("a", 1), np.ones_like(u)], -1)   # a: vertical stretch, normally 1
    R = Rotation.from_rotvec(cam["r"]).as_matrix().T
    return np.concatenate([np.broadcast_to(-cam["t"] @ R.T, d.shape), d @ R.T], -1).astype(np.float32)


def camera(F, view):
    return dict(r=F["EX_RXYZ"][view], t=F["EX_TXYZ"][view], f=F["FOCLTH"][view], d=F["DPIX"][view], u=F["U0"][view], v=F["V0"][view])


def see(M, cam, step=1):
    """What the camera sees of these crowns: tooth number per pixel (0 = none) and depth. Nearest surface wins."""
    s, ids = o3d.t.geometry.RaycastingScene(), {}
    for f, m in M.items():
        ids[int(s.add_triangles(o3d.core.Tensor(np.asarray(m.vertices, np.float32)), o3d.core.Tensor(np.asarray(m.faces, np.uint32))))] = f
    hit = s.cast_rays(o3d.core.Tensor(rays(cam, step)))
    g = hit["geometry_ids"].numpy()
    lab = np.zeros(g.shape, int)
    for i, f in ids.items(): lab[g == i] = f
    return lab, hit["t_hit"].numpy()


def edge(mask):
    """Outer pixels of a region, as (u, v)."""
    e = mask & ~ndi.binary_erosion(mask)
    return np.argwhere(e)[:, ::-1].astype(float)


def edge_1440(mask):
    return to_grid(np.argwhere(mask & ~ndi.binary_erosion(mask)))


def name_regions(regions, model):
    """Tooth number for each annotated region: the model tooth it overlaps most, each used once."""
    small = regions[(np.arange(H) * 1080 // H)[:, None], (np.arange(W) * 1440 // W)[None]]
    pairs = []
    for r in range(1, regions.max() + 1):
        for f in np.unique(model[small == r]):
            if f:
                i = ((small == r) & (model == f)).sum(); pairs.append((i / ((small == r) | (model == f)).sum(), r, int(f)))
    out, used = {}, set()
    for iou, r, f in sorted(pairs, reverse=True):
        if r not in out and f not in used and iou > .15: out[r] = (f, iou); used.add(f)
    return out, small


def disagreement(a, b):
    """Mean distance between two outlines, both directions, px."""
    return (cKDTree(b).query(a)[0].mean() + cKDTree(a).query(b)[0].mean()) / 2


def axis(points):
    """Direction (degrees) and elongation of an outline's longest axis."""
    w, v = np.linalg.eigh(np.cov(points.T)); return float(np.degrees(np.arctan2(v[1, 1], v[0, 1])) % 180), float(np.sqrt(w[1] / w[0]))
