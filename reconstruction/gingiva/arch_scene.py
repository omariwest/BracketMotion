"""D6D-3 Blender scene: full-arch gingiva orientation check, export, renders, masters.

    blender -b --factory-startup -P arch_scene.py -- --case 1 --arches upper,lower \
        --stage preview|final [--views frontal,right] [--tag rest] [--appliances]

Coordinate contract as in D6D-1R/D6D-2 (static_scene.py): the crown GLB, frame
manifest and gingiva share one data frame (X across the arch, +Y upper gingival,
+Z facial), which is the glTF frame; Blender's importer maps it to (x, -z, y).
Placed appliances (appliance_placement.mjs) are written in the same frame.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import static_scene as ss  # noqa: E402  (studio, lights, cameras, materials: unchanged D6D-2 helpers)
from arch_common import ARCH_TEETH, MASTER_PREFIX, NODE, OUT_ROOT, case_paths  # noqa: E402

VIEWS = {
    # name: (direction from target to camera (Blender), up vector, lens, subject arches or None = shown)
    "frontal": ((0, -1, 0.04), (0, 0, 1), 70),
    "right": ((-1, -0.18, 0.04), (0, 0, 1), 70),
    "left": ((1, -0.18, 0.04), (0, 0, 1), 70),
    "oblique": ((-0.62, -0.72, 0.30), (0, 0, 1), 70),
    "upper-occlusal": ((0, -0.10, -1), (0, -1, 0), 60),
    "lower-occlusal": ((0, -0.10, 1), (0, -1, 0), 60),
    "detail-12": (None, None, 95),
}


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--case", choices=("0", "1"), default="1")
    ap.add_argument("--arches", default="upper,lower")
    ap.add_argument("--stage", choices=("preview", "final"), default="preview")
    ap.add_argument("--views", default="")
    ap.add_argument("--tag", default="rest", help="_work/<arch>/<tag>/gingiva-budget.glb")
    ap.add_argument("--appliances", action="store_true")
    ap.add_argument("--prefix", default="preview")
    ap.add_argument("--outdir", default="")
    ap.add_argument("--engine", choices=("EEVEE", "CYCLES"), default="EEVEE")
    ap.add_argument("--samples", type=int, default=64)
    ap.add_argument("--scale", type=int, default=50)
    ap.add_argument("--export-only", action="store_true")
    ap.add_argument("--no-gum-variants", action="store_true")
    return ap.parse_args(argv)


def import_all_crowns():
    bpy.ops.import_scene.gltf(filepath=str(CROWN_GLB))
    crowns = {}
    for obj in list(bpy.context.scene.objects):
        if obj.type != "MESH":
            continue
        fdi = next((f for f, n in NODE.items() if obj.name == n or obj.data.name == n), None)
        if fdi:
            obj.name = f"Crown_{fdi}"
            crowns[fdi] = obj
    for obj in list(bpy.context.scene.objects):
        if obj.type == "EMPTY" and not obj.children:
            bpy.data.objects.remove(obj)
    if len(crowns) != 28:
        raise RuntimeError(f"expected 28 crowns, found {len(crowns)}")
    return crowns


def orientation_report(crowns, frames):
    """Assert the import mapping from data: gingival axes up (upper) / down (lower), facial outward."""
    rows = {}
    for arch, ids in ARCH_TEETH.items():
        centre = sum((Vector(ss.data_to_blender(frames[f]["G"])) for f in ids), Vector()) / len(ids)
        sgn = 1 if arch == "upper" else -1
        for fdi in ids:
            fr = frames[fdi]
            u = ss.data_to_blender(fr["long_axis"]).normalized()
            f = ss.data_to_blender(fr["facial"]).normalized()
            g = ss.data_to_blender(fr["G"])
            dg = bpy.context.evaluated_depsgraph_get()
            obj = crowns[fdi]
            me = obj.evaluated_get(dg).to_mesh()
            verts = [obj.matrix_world @ v.co for v in me.vertices]
            tree = BVHTree.FromPolygons(verts, [p.vertices[:] for p in me.polygons])
            dist = tree.find_nearest(g)[3]
            obj.evaluated_get(dg).to_mesh_clear()
            radial = (g - centre); radial.z = 0
            rows[fdi] = {"long_axis_dot_arch_gingival": round(sgn * u.z, 4),
                         "facial_dot_radial_outward": round(f.dot(radial.normalized()), 4),
                         "facial_dot_front": round(-f.y, 4),
                         "G_to_crown_surface": round(dist, 4)}
    ok = all(r["long_axis_dot_arch_gingival"] >= 0.6 and r["facial_dot_radial_outward"] >= 0.3
             and r["G_to_crown_surface"] <= 0.5 for r in rows.values())
    anterior_front = all(rows[f]["facial_dot_front"] >= 0.4 for f in ("11", "21", "31", "41"))
    if not (ok and anterior_front):
        raise RuntimeError(f"orientation contract failed: {rows}")
    return rows


def import_mesh(path: Path, name: str):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    new = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
    for obj in list(bpy.data.objects):
        if obj.type == "EMPTY" and not obj.children and obj not in before:
            bpy.data.objects.remove(obj)
    if len(new) == 1:
        new[0].name = new[0].data.name = name
    return new


def export_gum(gum, arch, params):
    paths = case_paths(CASE, arch)
    bpy.ops.object.select_all(action="DESELECT")
    gum.select_set(True)
    bpy.context.view_layer.objects.active = gum
    gum["bm_schema"] = "bracketmotion-full-arch-gingiva-v1"
    gum["bm_case"] = CASE
    gum["bm_arch"] = arch
    gum["bm_arch_fdi"] = ",".join(ARCH_TEETH[arch])
    gum["bm_crown_glb_sha256"] = ss.sha256(CROWN_GLB)
    gum["bm_frames_sha256"] = ss.sha256(FRAMES)
    gum["bm_units"] = "unverified model units"
    gum["bm_illustrative_soft_tissue_only"] = True
    gum["bm_not_biological_prediction"] = True
    gum["bm_clinical_approval"] = False
    gum["bm_generator_params_sha256"] = params["params_sha256"]
    bpy.ops.export_scene.gltf(filepath=str(paths["gum_glb"]), export_format="GLB", use_selection=True,
                              export_extras=True, export_apply=True, export_materials="NONE",
                              export_normals=True, export_texcoords=False)
    return paths["gum_glb"]


def tooth_camera(view, frames, crowns, gums):
    """tooth-<fdi>-<facial|lingual|distal|occlusal|post>: close-up of one tooth's cervical region with its
    neighbours, the tooth's own arch only. Directions come from the tooth's frame (data frame mapped
    to Blender); distal is the frame's mesiodistal axis signed away from the arch midline. post (D6D-3R1):
    horizontal bucco-distal oblique, slightly from the occlusal side, independent of the frame's
    inclination; frames the tooth and the tissue behind it (retromolar region / tuberosity)."""
    _, fdi, direction = view.split("-")
    fr = frames[fdi]
    arch = "upper" if fdi[0] in "12" else "lower"
    ids = ARCH_TEETH[arch]
    k = ids.index(fdi)
    G, O = ss.data_to_blender(fr["G"]), ss.data_to_blender(fr["O"])
    u = (G - O).normalized()
    f = ss.data_to_blender(fr["facial"]).normalized()
    md = ss.data_to_blender(fr["mesiodistal"]).normalized()   # signed distal (as the generator's posterior pads use it)
    world_up = Vector((0, 0, 1))
    def horiz(v):
        v = Vector((v.x, v.y, 0.0)); return v.normalized()
    occl = Vector((0, 0, 1 if arch == "lower" else -1))
    d = {"facial": f + 0.25 * u, "lingual": -f + 0.35 * u, "distal": md + 0.3 * u - 0.15 * f,
         "occlusal": -u + 0.25 * f,
         "post": horiz(f) + 0.8 * horiz(md) + 0.45 * occl,
         # horizontal lingual view, slightly from occlusal (independent of the tooth's axis lean)
         "linguh": -horiz(f) + 0.3 * horiz(md) + 0.3 * occl}[direction].normalized()
    up = f if direction == "occlusal" else world_up
    near = [crowns[x] for x in ids[max(0, k - 1):k + 2]]
    target = G * 0.75 + O * 0.25
    pts = [p for p in ss.scene_points(near, step=3)]
    gum = gums.get(arch)
    if gum is not None:
        span = max((p - target).length for p in ss.scene_points([crowns[fdi]], step=3))
        reach = 2.4 if direction == "post" else 1.6
        pts += [p for p in ss.scene_points([gum], step=4) if (p - target).length < reach * span]
    return ss.framed_camera(f"Cam_{view}", d, pts, 60, fill=0.9, up=up), arch


def anterior_camera(frames, crowns):
    ids = ["13", "12", "11", "21", "22", "23", "33", "32", "31", "41", "42", "43"]
    pts = ss.scene_points([crowns[x] for x in ids], step=3)
    return ss.framed_camera("Cam_anterior", (0, -1, 0.06), pts, 85, fill=0.80)


def detail_camera(frames):
    import mathutils
    g = {f: ss.data_to_blender(frames[f]["G"]) for f in ("13", "12", "11")}
    o = {f: ss.data_to_blender(frames[f]["O"]) for f in ("13", "12", "11")}
    target = (g["12"] * 0.65 + o["12"] * 0.35)
    fac = ss.data_to_blender(frames["12"]["facial"]).normalized()
    span = (g["13"] - g["11"]).length
    return ss.camera("Cam_Detail_12", target + (fac * 1.0 + Vector((0, 0, 0.08))).normalized() * 4.6 * span, target, 95)


def visibility_record(crowns, gums, appliances, only):
    """What a render actually contains, by explicit arch membership (crown FDI, gum key, bm_arch tag).
    For an isolated (occlusal) view, ok requires every visible object to belong to `only` and the
    full per-arch set to be present (14 crowns, 1 gingiva, 14 appliances, 1 archwire when imported)."""
    def arch_of_fdi(f):
        return "upper" if f[0] in "12" else "lower"
    rec = {a: {"crowns": 0, "gingiva": 0, "appliances": 0, "archwire": 0} for a in ("upper", "lower")}
    for f, o in crowns.items():
        if not o.hide_render:
            rec[arch_of_fdi(f)]["crowns"] += 1
    for a, g in gums.items():
        if not g.hide_render:
            rec[a]["gingiva"] += 1
    for o in appliances:
        if not o.hide_render:
            rec[o["bm_arch"]]["archwire" if o["bm_kind"] == "archwire" else "appliances"] += 1
    ok = True
    if only:
        other = "lower" if only == "upper" else "upper"
        ok = sum(rec[other].values()) == 0 and rec[only]["crowns"] == 14 and rec[only]["gingiva"] == 1
        if appliances:
            ok = ok and rec[only]["appliances"] == 14 and rec[only]["archwire"] == 1
    return {"isolated_arch": only, "visible": rec, "ok": ok}


CASE = CROWN_GLB = FRAMES = None


def main():
    global CASE, CROWN_GLB, FRAMES
    args = parse_args()
    CASE = args.case
    paths = case_paths(CASE)
    CROWN_GLB, FRAMES = paths["crown_glb"], paths["frames"]
    ss.reset()
    frames_full = {t["fdi"]: t for t in json.loads(FRAMES.read_text())["teeth"]}
    frames = {f: t["frame"] for f, t in frames_full.items()}
    crowns = import_all_crowns()
    report = {"case": CASE, "orientation": orientation_report(crowns, frames)}
    sargs = argparse.Namespace(engine=args.engine, samples=args.samples, scale=args.scale)
    ss.studio(sargs)
    enamel, gum_mat = ss.neutral_materials()
    steel = ss.principled("Temporary_Neutral_Steel", (0.80, 0.82, 0.85), 0.25, spec=0.6)
    steel.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 0.85
    for obj in crowns.values():
        obj.data.materials.clear(); obj.data.materials.append(enamel)
        for p in obj.data.polygons:
            p.use_smooth = True
    arches = [a for a in args.arches.split(",") if a]
    gums = {}
    for arch in arches:
        src = case_paths(CASE, arch)["work_arch"] / args.tag / "gingiva-budget.glb"
        objs = import_mesh(src, f"Gingiva_{arch}_case{CASE}")
        gum = objs[0]
        gum.data.materials.clear(); gum.data.materials.append(gum_mat)
        for p in gum.data.polygons:
            p.use_smooth = True
        gums[arch] = gum
    # posed regeneration runs: move the crowns to the pose the gingiva was generated for
    # (data-frame 4x4 conjugated into Blender's frame; the crown GLB on disk is untouched)
    import mathutils
    C = mathutils.Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    for arch in arches:
        prm = json.loads((case_paths(CASE, arch)["work_arch"] / args.tag / "gingiva-params.json").read_text())
        for f, M in (prm.get("pose") or {}).items():
            Mb = C @ mathutils.Matrix(M) @ C.inverted()
            crowns[f].matrix_world = Mb @ crowns[f].matrix_world
    bpy.context.view_layer.update()
    shown = {f for a in arches for f in ARCH_TEETH[a]}
    for f, obj in crowns.items():
        obj.hide_render = obj.hide_viewport = f not in shown
    appliances = []
    if args.appliances:
        for arch in arches:
            ap = OUT_ROOT / f"case{CASE}" / "_work" / f"appliances-{arch}.glb"
            for obj in import_mesh(ap, f"Appliances_{arch}"):
                # explicit arch membership: node names are appliance_<id>_<sourceKey> (no arch word),
                # so visibility must never be inferred from obj.name (D6D-3 floating-appliance defect)
                obj["bm_arch"] = arch
                obj["bm_kind"] = "archwire" if obj.name.startswith("archwire") else "appliance"
                obj.data.materials.clear(); obj.data.materials.append(steel)
                for p in obj.data.polygons:
                    p.use_smooth = True
                appliances.append(obj)
    outdir = Path(args.outdir) if args.outdir else (OUT_ROOT / f"case{CASE}" / "_work" / "previews")
    outdir.mkdir(parents=True, exist_ok=True)

    if args.stage == "final":
        report["exports"] = {}
        for arch, gum in gums.items():
            params = json.loads((case_paths(CASE, arch)["work_arch"] / args.tag / "gingiva-params.json").read_text())
            report["exports"][arch] = {"glb": export_gum(gum, arch, params).name,
                                       "triangles": sum(len(p.vertices) - 2 for p in gum.data.polygons)}
        (OUT_ROOT / f"case{CASE}" / "_work").mkdir(parents=True, exist_ok=True)
        (OUT_ROOT / f"case{CASE}" / "_work" / "scene-report.json").write_text(json.dumps(report, indent=2))
        if args.export_only:
            return

    subject = [crowns[f] for f in shown] + list(gums.values())
    pts = ss.scene_points(subject, step=5)
    mid = sum(pts, Vector()) / len(pts)
    span = max((p - mid).length for p in pts) * 1.2
    ss.rig_lights(mid, span)
    views = [v for v in args.views.split(",") if v] or ["frontal", "right", "left", "oblique", "upper-occlusal", "lower-occlusal"]
    visibility = {}
    for view in views:
        if view == "upper-occlusal" and "upper" not in arches or view == "lower-occlusal" and "lower" not in arches:
            continue
        # occlusal and tooth close-up views show one arch only (explicit membership for every object)
        cam = None
        only = {"upper-occlusal": "upper", "lower-occlusal": "lower"}.get(view)
        if view.startswith("tooth-"):
            fdi = view.split("-")[1]
            only = "upper" if fdi[0] in "12" else "lower"
            if only not in arches:
                continue
        def arch_of(f):
            return "upper" if f[0] in "12" else "lower"
        for f, obj in crowns.items():
            obj.hide_render = f not in shown or (only is not None and arch_of(f) != only)
        for arch, gum in gums.items():
            gum.hide_render = only is not None and arch != only
        for obj in appliances:
            obj.hide_render = only is not None and obj["bm_arch"] != only
        vis = [o for o in subject if not o.hide_render] + [o for o in appliances if not o.hide_render]
        visibility[f"{args.prefix}-{view}"] = visibility_record(crowns, gums, appliances, only)
        if view.startswith("tooth-"):
            cam, _ = tooth_camera(view, frames, crowns, gums)
        elif view == "anterior":
            cam = anterior_camera(frames, crowns)
        elif view == "detail-12":
            cam = detail_camera(frames)
        else:
            d, up, lens = VIEWS[view]
            cam = ss.framed_camera(f"Cam_{view}", d, ss.scene_points(vis, step=5), lens, fill=0.88, up=Vector(up))
        ss.render(cam, outdir / f"{args.prefix}-{view}.png")
        if args.stage == "final" and not args.no_gum_variants and view in ("frontal", "oblique", "right"):
            for gum in gums.values():
                gum.hide_render = True
            ss.render(cam, outdir / f"{args.prefix}-{view}-gingiva-off.png")
    (outdir / f"{args.prefix}-visibility.json").write_text(json.dumps(visibility, indent=1))
    bad = [k for k, v in visibility.items() if not v["ok"]]
    if bad:
        raise RuntimeError(f"isolated-view visibility contract failed: {bad}")
    for obj in list(crowns.values()) + list(gums.values()) + appliances:
        obj.hide_render = False
    if args.stage == "final" and not args.tag.startswith("pose"):
        master = HERE / f"{MASTER_PREFIX}_Case{CASE}_Full_Arch_Gingiva_Master.blend"
        for f, obj in crowns.items():
            obj.hide_viewport = False
        if master.exists():
            master.unlink()
        bpy.ops.wm.save_as_mainfile(filepath=str(master), compress=True)


if __name__ == "__main__":
    main()
