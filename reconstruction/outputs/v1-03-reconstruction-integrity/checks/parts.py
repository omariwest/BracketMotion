"""V1-03 shared helpers for attachments, wires and other parts. Parts are built by parts.mjs with the product's own code
and measured here by a separate method (Open3D signed distance). What-if crowns and poses exist only in a temporary
folder; nothing in the repository changes.
"""
import base64, subprocess, tempfile

from common import *

unit = lambda v: v / np.linalg.norm(v)
angle = lambda a, b: float(np.degrees(np.arccos(np.clip(unit(a) @ unit(b), -1, 1))))
apply = lambda M, p: p @ M[:3, :3].T + M[:3, 3]


def rigid(R=np.eye(3), t=(0, 0, 0), about=np.zeros(3)):
    M = np.eye(4); M[:3, :3] = R; M[:3, 3] = about + np.asarray(t, float) - R @ about
    return M


def inside(points, crowns, scenes, teeth, reach=.6):
    """{fdi: depth} for the crowns within reach; negative is the gap."""
    out = {}
    for f in teeth:
        lo, hi = crowns[f].bounds; q = points[((points > lo - reach) & (points < hi + reach)).all(1)]
        if len(q) and (d := -float(signed(scenes[f], q).min())) > -reach: out[f] = d
    return out


show = lambda d, least=-.6: ", ".join(f"{f} {v:+.2f}" for f, v in sorted(d.items(), key=lambda x: -x[1]) if v > least) or "nothing near"


def carry(a, b, axis, pose):
    """The bracket keeps its place on the tooth: best rigid motion of crown a onto crown b, from several spins, then the pad set to the same depth."""
    p, q, best = np.asarray(a.vertices), np.asarray(b.vertices), None
    for spin in (-30, -15, 0, 15, 30):
        T = Rotation.from_rotvec(np.radians(spin) * axis).as_matrix().T; p0 = (p - p.mean(0)) @ T + q.mean(0)
        _, Rr, t = register({0: p0[::4]}, {0: q[::4]}, scale=False, rounds=25); left = cKDTree(q).query(p0[::4] @ Rr + t)[0].mean()
        if best is None or left < best[0]: best = (left, T @ Rr, (q.mean(0) - p.mean(0) @ T) @ Rr + t)
    M = np.eye(4); M[:3, :3] = best[1].T; M[:3, 3] = best[2]; new = M @ pose
    face = -unit(new[:3, 2])  # outward; shift along it so the slot stands as far off the enamel as before
    ray = lambda m, P: float(scene(m).cast_rays(o3d.core.Tensor(np.r_[P[:3, 3] - 20 * unit(P[:3, 2]), unit(P[:3, 2])][None].astype(np.float32)))["t_hit"].numpy()[0])
    gap = ray(b, new) - ray(a, pose)
    if np.isfinite(gap): new[:3, 3] -= face * gap
    return new


class Prepared:
    """One published case: attachment poses, landmark frames, and parts built for what-if crowns or poses."""
    def __init__(self, records, case):
        self.records, self.case = records, case
        self.poses = {int(f): np.array(m).reshape(4, 4).T for f, m in json.loads((REPO / "scripts/test-interarch-elastics.poses.json").read_text("utf-8"))[f"case{case}"].items()}
        self.frames = {int(t["fdi"]): {k: np.array(v) for k, v in t["frame"].items()} for t in manifest(case)["teeth"]}

    def build(self, runs, meshes=False, **job):
        """runs: [(name, {fdi: pose}, {fdi: crown mesh})] -> {name: (notes, {part: (arch, points)})}"""
        enc = lambda a, t: base64.b64encode(np.ascontiguousarray(a, t).tobytes()).decode()
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "parts.json"
            spec = dict(case=self.case, out=str(out), **job, runs=[dict(name=n, poses={str(f): M.T.ravel().tolist() for f, M in P.items()},
                        crowns={str(f): dict(v=enc(m.vertices, np.float32), f=enc(m.faces, np.uint32)) for f, m in C.items()}) for n, P, C in runs])
            (Path(tmp) / "job.json").write_text(json.dumps(spec))
            subprocess.run(["node", "--import", "./scripts/node-ts-resolve.mjs", str(Path(__file__).with_name("parts.mjs")), str(Path(tmp) / "job.json")], cwd=REPO, check=True)
            got = json.loads(out.read_text("utf-8"))
        res = {}
        for r in got["runs"]:
            parts = {}
            for p in r["parts"]:
                v = np.frombuffer(base64.b64decode(p["v"]), np.float32).reshape(-1, 3).astype(float)
                if meshes: parts[p["name"]] = trimesh.Trimesh(v, np.frombuffer(base64.b64decode(p["f"]), np.uint32).reshape(-1, 3), process=False) if p["f"] else v; continue
                if p["f"]:  # middles of the triangles too, so long thin ones are not missed
                    f = np.frombuffer(base64.b64decode(p["f"]), np.uint32).reshape(-1, 3); v = np.vstack([v, v[f].mean(1), v[f[:, [0, 1]]].mean(1), v[f[:, [1, 2]]].mean(1)])
                parts[p["name"]] = (p["arch"], v)
            res[r["name"]] = (r["notes"], parts)
        return res

    def reference_set(self):
        """Reference crowns on the fitted arches (one similarity per arch, published bite), and each bracket carried with its tooth."""
        R, clouds, V, crowns = reference_crowns(self.records, self.case), fit_clouds(F := fit(self.case), posed=False), viewer_crowns(self.case), {}
        for teeth in (UPPER, LOWER):
            s, Rr, t = register({f: np.asarray(R[f].vertices)[::3] for f in teeth}, {f: clouds[f] for f in teeth})
            for f in teeth:
                m = R[f].copy(); p = s * np.asarray(m.vertices) @ Rr + t; m.vertices = p if upper(f) else pose_lower(p, F); crowns[f] = m
        return V, crowns, lambda f: carry(V[f], crowns[f], self.frames[f]["long_axis"], self.poses[f])
