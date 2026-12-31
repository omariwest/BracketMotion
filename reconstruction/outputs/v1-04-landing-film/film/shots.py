# Cameras of the public film. Read by studio.py. u runs 0 to 1 over a shot.
# Model units, Blender axes: x to the viewer's right, y away from the viewer, z up.
S11 = Vector(seat("11")); S21 = Vector(seat("21")); S12 = Vector(seat("12")); S22 = Vector(seat("22")); S13 = Vector(seat("13"))
def keys(u, **k): return {n: (lambda r: float(r) if np.ndim(r) == 0 else r)(spline(v, u)) for n, v in k.items()}
def still(u): return u - 0.55 * math.sin(2 * math.pi * u) / (2 * math.pi)
def over(a, b, u): return ease(min(1, max(0, (u - a) / (b - a))))

def opening(u):
    """Eight seconds, first and last frame the same: in along the wire, to the slot, out again. The metal keeps low: the page's words stand above it."""
    w = still(u)
    k = keys(w, eye=[(0, (-4.0, -13.6, 4.2)), (0.24, (-9.4, -7.8, 2.1)), (0.52, (0.6, -9.6, 2.1)), (0.76, (5.6, -13.4, 4.2)), (1, (-4.0, -13.6, 4.2))],
             look=[(0, (4.0, 0, 0)), (0.24, (-0.6, -0.2, 0)), (0.52, (4.2, -0.5, 0)), (0.76, (4.6, 0, 0)), (1, (4.0, 0, 0))],
             focus=[(0, (4.2, -0.4, 0)), (0.24, (-1.4, -0.4, 0)), (0.52, (4.2, -0.9, 0)), (0.76, (4.2, -0.4, 0)), (1, (4.2, -0.4, 0))],
             stop=[(0, 2.6), (0.24, 3.0), (0.52, 4.2), (0.76, 2.8), (1, 2.6)],
             glint=[(0, -18), (0.24, -3.5), (0.52, 5), (0.76, 15), (1, 28)])
    return dict(k, lens=45, rise=0.106, glow=math.sin(math.pi * u) ** 1.5)
shots["opening"] = dict(length=192, at=opening)
def slot(u):
    k = keys(u, eye=[(0, (12.6, -6.4, 2.2)), (1, (8.4, -7.4, 1.6))], look=[(0, (4.6, 0.1, 0)), (1, (4.0, 0, 0))])
    return dict(k, lens=62, stop=4.5, glint=-6 + 26 * u, show=("no wire",))
shots["slot"] = dict(length=96, at=slot)

def archwire(u):
    k = keys(u, eye=[(0, (-3.4, -10.6, 3.4)), (1, (0.4, -9.2, 2.2))], look=[(0, (4.2, -0.6, 0)), (1, (4.2, -0.2, 0))])
    return dict(k, lens=62, stop=4.2, glint=-14 + 34 * u, wire=(0, -5.2 * (1 - over(0.08, 0.66, u)), 0))
shots["archwire"] = dict(length=96, at=archwire)

def ligature(u):
    k = keys(u, eye=[(0, (-1.6, -9.6, 3.6)), (1, (3.4, -9.8, 2.6))], look=[(0, (4.2, -0.2, 0)), (1, (4.2, -0.2, 0))])
    ties = [t for t in made if t.startswith("tie_")]; pearl = [t for t in made if t.startswith("pearl_")]; steel = [t for t in made if t.startswith("steel_")]
    return dict(k, lens=62, stop=4.2, glint=-10 + 26 * u, show=pearl if u < 1 / 3 else ties if u < 2 / 3 else steel)
shots["ligature"] = dict(length=108, at=ligature)

def chain(u):
    w = over(0, 0.9, u)
    k = keys(w, eye=[(0, (-21, -7.5, 3.4)), (0.4, (-9, -17, 6)), (1, (-7, -66, 25))], look=[(0, (-9.5, 0.8, 0)), (0.4, (0.5, 1, 0)), (1, (-1.6, 14, 5.5))],
             lens=[(0, 50), (0.4, 50), (1, 50)], stop=[(0, 2.8), (0.4, 2.2), (1, 2.0)], lift=[(0, 1.3), (0.4, 1.8), (1, 3.6)], near=[(0, 11), (0.4, 12), (1, 30)])
    return dict(k, glint=-26 + 60 * u, show=("chain",), rise=0.0)
shots["chain"] = dict(length=192, at=chain)
