"""D6D-1R Blender scene: orientation check, presentation, export and renders.

Run with Blender 5.x in background mode:

    blender -b --factory-startup -P reconstruction/gingiva/static_scene.py -- \
        --stage preview|final

Coordinate contract (verified, never patched with ad hoc rotations):

* The H5 fit, frame manifest and crown GLB share one data frame:
  X across the arch, +Y occlusogingival (upper gingival), +Z facial.
* glTF is Y-up, so that frame is already the glTF frame. Blender's importer
  maps glTF (x, y, z) to Blender (x, -z, y): upper gingival becomes +Z and
  facial becomes -Y, i.e. Blender's standard Front view.
* The gingiva GLB is written in the same data frame and imported through the
  same importer, then re-exported by Blender's exporter, which applies the
  inverse mapping. Alignment is verified again after reimport by the validator.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

SEGMENT = ("13", "12", "11", "21", "22", "23")
NODE = {
    "13": "upper-right-canine", "12": "upper-right-lateral-incisor", "11": "upper-right-central-incisor",
    "21": "upper-left-central-incisor", "22": "upper-left-lateral-incisor", "23": "upper-left-canine",
}
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT / "reconstruction/outputs/d6d-1r-static-gingiva"
WORK = OUT / "_work"
CROWN_GLB = ROOT / "public/appliance-preview/case1.glb"
FRAMES = ROOT / "public/appliance-preview/case1.appliance-frames.json"
MASTER = HERE / "D6D-1R_Static_Gingiva_Master.blend"
GUM_GLB = OUT / "case1.gingiva-13-23.glb"
TRI_BUDGET = 25000


def data_to_blender(v) -> Vector:
    return Vector((v[0], -v[2], v[1]))


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--stage", choices=("preview", "final"), default="final")
    ap.add_argument("--engine", choices=("EEVEE", "CYCLES"), default="CYCLES")
    ap.add_argument("--samples", type=int, default=96)
    ap.add_argument("--scale", type=int, default=100, help="resolution percentage")
    return ap.parse_args(argv)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0  # never write .blend1 backups


def import_crowns(frames):
    bpy.ops.import_scene.gltf(filepath=str(CROWN_GLB))
    crowns, context = {}, []
    for obj in list(bpy.context.scene.objects):
        if obj.type != "MESH":
            continue
        fdi = next((f for f, n in NODE.items() if obj.name == n or obj.data.name == n), None)
        if fdi:
            obj.name = f"Crown_{fdi}"
            crowns[fdi] = obj
        else:
            context.append(obj)
    if set(crowns) != set(SEGMENT):
        raise RuntimeError(f"Expected crowns {SEGMENT}, found {sorted(crowns)}")
    coll = bpy.data.collections.new("Context_Crowns_Not_In_Segment")
    bpy.context.scene.collection.children.link(coll)
    for obj in context:
        for c in obj.users_collection:
            c.objects.unlink(obj)
        coll.objects.link(obj)
        obj.hide_render = True
        obj.hide_viewport = True
    for obj in list(bpy.context.scene.objects):
        if obj.type == "EMPTY" and not obj.children:
            bpy.data.objects.remove(obj)
    return crowns


def orientation_report(crowns, frames):
    """Assert anatomical orientation from data, not from appearance."""
    rows = {}
    for fdi in SEGMENT:
        fr = frames[fdi]["frame"]
        u = data_to_blender(fr["long_axis"]).normalized()
        f = data_to_blender(fr["facial"]).normalized()
        obj = crowns[fdi]
        deps = bpy.context.evaluated_depsgraph_get()
        mesh = obj.evaluated_get(deps).to_mesh()
        mw = obj.matrix_world
        verts = [mw @ v.co for v in mesh.vertices]
        tree = BVHTree.FromPolygons(verts, [p.vertices[:] for p in mesh.polygons])
        g = data_to_blender(fr["G"])
        _loc, _n, _i, dist = tree.find_nearest(g)
        obj.evaluated_get(deps).to_mesh_clear()
        rows[fdi] = {
            "long_axis_dot_blender_up": round(u.z, 4),
            "facial_dot_blender_front": round(-f.y, 4),
            "G_to_crown_surface": round(dist, 4),
        }
        if u.z < 0.9 or -f.y < 0.4 or dist > 0.5:
            raise RuntimeError(f"Orientation contract failed for {fdi}: {rows[fdi]}")
    return rows


def principled(name, color, roughness, subsurface=0.0, sss_radius=(1.0, 0.4, 0.3), coat=0.0, spec=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bs = m.node_tree.nodes["Principled BSDF"]
    bs.inputs["Base Color"].default_value = (*color, 1.0)
    bs.inputs["Roughness"].default_value = roughness
    if subsurface:
        bs.inputs["Subsurface Weight"].default_value = subsurface
        bs.inputs["Subsurface Radius"].default_value = sss_radius
        bs.inputs["Subsurface Scale"].default_value = 0.35
    if coat:
        bs.inputs["Coat Weight"].default_value = coat
        bs.inputs["Coat Roughness"].default_value = 0.25
    bs.inputs["Specular IOR Level"].default_value = spec
    m.diffuse_color = (*color, 1.0)
    return m


def studio(args):
    scn = bpy.context.scene
    # Bright neutral backdrop for the camera, but a dim environment for lighting,
    # so the area lights (not flat ambient light) describe the anatomy.
    world = bpy.data.worlds.new("Neutral_Studio")
    world.use_nodes = True
    nt = world.node_tree
    out = nt.nodes["World Output"]
    for node in list(nt.nodes):
        if node != out:
            nt.nodes.remove(node)
    dim = nt.nodes.new("ShaderNodeBackground")
    dim.inputs["Color"].default_value = (0.80, 0.82, 0.86, 1.0)
    dim.inputs["Strength"].default_value = 0.16
    backdrop = nt.nodes.new("ShaderNodeBackground")
    backdrop.inputs["Color"].default_value = (0.93, 0.94, 0.96, 1.0)
    backdrop.inputs["Strength"].default_value = 2.1  # AgX compresses highlights: ~0.93 display white
    path = nt.nodes.new("ShaderNodeLightPath")
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(path.outputs["Is Camera Ray"], mix.inputs["Fac"])
    nt.links.new(dim.outputs["Background"], mix.inputs[1])
    nt.links.new(backdrop.outputs["Background"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    scn.world = world
    scn.render.engine = "CYCLES" if args.engine == "CYCLES" else "BLENDER_EEVEE"
    if args.engine == "CYCLES":
        scn.cycles.samples = args.samples
        scn.cycles.use_denoising = True
        scn.cycles.device = "CPU"
    scn.render.resolution_x, scn.render.resolution_y = 1800, 1200
    scn.render.resolution_percentage = args.scale
    scn.view_settings.view_transform = "AgX"
    scn.view_settings.look = "AgX - Base Contrast"
    scn.render.image_settings.file_format = "PNG"
    scn.render.film_transparent = False


def add_light(name, loc, target, energy, size):
    data = bpy.data.lights.new(name, "AREA")
    data.energy, data.size, data.shape = energy, size, "DISK"
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return obj


def rig_lights(center, span):
    """Soft three-point studio: high key from front-left, low fill, palatal rim."""
    d = span * 1.6
    e = d * d  # keep irradiance independent of model scale (units unverified)
    add_light("Key_Front_High_Left", center + Vector((-0.45 * d, -0.95 * d, 0.75 * d)), center, 15.0 * e, 0.7 * span)
    add_light("Fill_Front_Low_Right", center + Vector((0.6 * d, -0.9 * d, -0.35 * d)), center, 5.0 * e, 1.1 * span)
    add_light("Rim_Palatal_High", center + Vector((0.2 * d, 0.9 * d, 0.8 * d)), center, 7.0 * e, 0.6 * span)
    add_light("Under_Palatal_Fill", center + Vector((0.0, 0.5 * d, -0.9 * d)), center, 3.0 * e, span)


def camera(name, loc, target, lens, up=Vector((0, 0, 1))):
    cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
    bpy.context.scene.collection.objects.link(cam)
    cam.location = loc
    forward = (Vector(target) - Vector(loc)).normalized()
    # Explicit up vector: reject degenerate set-ups instead of guessing a roll.
    if abs(forward.dot(up)) > 0.97:
        raise RuntimeError(f"Camera {name}: view direction is parallel to its up vector")
    right = forward.cross(up).normalized()
    true_up = right.cross(forward).normalized()
    from mathutils import Matrix
    rot = Matrix((right, true_up, -forward)).transposed()
    cam.rotation_euler = rot.to_euler()
    cam.data.lens = lens
    cam.data.clip_start = 0.5
    cam.data.clip_end = 2000
    return cam


def anatomy_targets(frames):
    c = {f: data_to_blender(frames[f]["frame"]["facial_centre"]) for f in SEGMENT}
    g = {f: data_to_blender(frames[f]["frame"]["G"]) for f in SEGMENT}
    o = {f: data_to_blender(frames[f]["frame"]["O"]) for f in SEGMENT}
    mid = sum(c.values(), Vector()) / 6
    span = (c["23"] - c["13"]).length
    papilla_11_21 = (g["11"] + g["21"]) / 2 + (o["11"] + o["21"] - g["11"] - g["21"]) / 2 * 0.35
    return mid, span, papilla_11_21


def build_cameras(frames):
    mid, span, pap = anatomy_targets(frames)
    gum_mid = mid + Vector((0, 0, span * 0.06))
    d = span * 2.4
    cams = {
        "frontal": camera("Cam_Frontal", gum_mid + Vector((0, -d, 0.05 * d)), gum_mid, 70),
        "right-three-quarter": camera("Cam_Right_34", gum_mid + Vector((-0.72 * d, -0.72 * d, 0.06 * d)), gum_mid, 70),
        "left-three-quarter": camera("Cam_Left_34", gum_mid + Vector((0.72 * d, -0.72 * d, 0.06 * d)), gum_mid, 70),
        "incisal": camera("Cam_Incisal", gum_mid + Vector((0, -0.35 * d, -0.95 * d)), gum_mid, 70),
        # Inside the arch, just below the occlusal level, looking forward and up at the palatal tissue.
        "palatal": camera("Cam_Palatal", gum_mid + Vector((0, 0.95 * d, -0.30 * d)), gum_mid + Vector((0, 0.10 * span, 0.04 * span)), 62),
        "papilla-11-21-close-up": camera("Cam_Papilla_11_21", pap + Vector((0, -0.85 * span, 0.04 * span)), pap, 100),
        "frontal-detail": camera("Cam_Frontal_Detail", gum_mid + Vector((0, -1.25 * span, 0.02 * span)), gum_mid, 85),
    }
    return cams, mid, span


def render(cam, path):
    scn = bpy.context.scene
    scn.camera = cam
    scn.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def import_gum(raw_path: Path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(raw_path))
    new = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
    if len(new) != 1:
        raise RuntimeError(f"Expected one raw gingiva mesh, got {len(new)}")
    gum = new[0]
    gum.name = "D6D1R_Gingiva_13_23"
    gum.data.name = "D6D1R_Gingiva_13_23"
    for obj in list(bpy.data.objects):
        if obj.type == "EMPTY" and not obj.children:
            bpy.data.objects.remove(obj)
    return gum


def finish_gum(gum):
    """Decimate the marching-cubes surface to the browser budget."""
    bpy.context.view_layer.objects.active = gum
    tris = sum(len(p.vertices) - 2 for p in gum.data.polygons)
    if tris > TRI_BUDGET:
        dec = gum.modifiers.new("Budget_Decimate", "DECIMATE")
        dec.ratio = (TRI_BUDGET * 0.97) / tris
        dec.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=dec.name)
    for p in gum.data.polygons:
        p.use_smooth = True
    return sum(len(p.vertices) - 2 for p in gum.data.polygons)


def export_gum(gum, raw_params):
    bpy.ops.object.select_all(action="DESELECT")
    gum.select_set(True)
    bpy.context.view_layer.objects.active = gum
    gum["bm_schema"] = "bracketmotion-static-gingiva-v1"
    gum["bm_segment_fdi"] = ",".join(SEGMENT)
    gum["bm_crown_glb_sha256"] = sha256(CROWN_GLB)
    gum["bm_frames_sha256"] = sha256(FRAMES)
    gum["bm_units"] = "unverified model units"
    gum["bm_illustrative_soft_tissue_only"] = True
    gum["bm_clinical_approval"] = False
    gum["bm_generator_params_sha256"] = raw_params
    bpy.ops.export_scene.gltf(
        filepath=str(GUM_GLB), export_format="GLB", use_selection=True,
        export_extras=True, export_apply=True, export_materials="NONE",
        export_normals=True, export_texcoords=False,
    )


def main():
    args = parse_args()
    reset()
    frames = {t["fdi"]: t for t in json.loads(FRAMES.read_text())["teeth"]}
    crowns = import_crowns(frames)
    report = {"orientation": orientation_report(crowns, frames)}
    studio(args)
    enamel = principled("Temporary_Neutral_Enamel", (0.86, 0.83, 0.76), 0.28, subsurface=0.08, sss_radius=(1.0, 0.9, 0.7), spec=0.55)
    for obj in crowns.values():
        obj.data.materials.clear()
        obj.data.materials.append(enamel)
        for p in obj.data.polygons:
            p.use_smooth = True
    cams, mid, span = build_cameras(frames)
    rig_lights(mid, span)
    OUT.mkdir(parents=True, exist_ok=True)
    WORK.mkdir(parents=True, exist_ok=True)

    if args.stage == "preview":
        raw = WORK / "gingiva-raw.glb"
        if raw.exists():
            gum = import_gum(raw)
            gum.data.materials.append(principled("Temporary_Neutral_Gingiva", (0.78, 0.36, 0.40), 0.42, subsurface=0.18))
            for p in gum.data.polygons:
                p.use_smooth = True
        for view in ("frontal", "papilla-11-21-close-up", "right-three-quarter", "palatal", "incisal"):
            render(cams[view], WORK / f"preview-{view}.png")
        (WORK / "preview-orientation.json").write_text(json.dumps(report, indent=2))
        return

    raw = WORK / "gingiva-raw.glb"
    params = json.loads((WORK / "gingiva-params.json").read_text())
    gum = import_gum(raw)
    report["triangles_after_budget"] = finish_gum(gum)
    export_gum(gum, params["params_sha256"])
    gum_mat = principled("Temporary_Neutral_Gingiva", (0.78, 0.36, 0.40), 0.42, subsurface=0.18)
    gum.data.materials.clear()
    gum.data.materials.append(gum_mat)
    for view, cam in cams.items():
        gum.hide_render = False
        render(cam, OUT / f"{view}-gingiva-on.png")
        if view not in ("frontal-detail",):
            gum.hide_render = True
            render(cam, OUT / f"{view}-gingiva-off.png")
    gum.hide_render = False
    # Isolated gingiva: crowns hidden, same frontal-three-quarter framing.
    for obj in crowns.values():
        obj.hide_render = True
    render(cams["right-three-quarter"], OUT / "isolated-gingiva-right-three-quarter.png")
    render(cams["frontal"], OUT / "isolated-gingiva-frontal.png")
    for obj in crowns.values():
        obj.hide_render = False
    bpy.context.scene.camera = cams["frontal"]
    (WORK / "scene-report.json").write_text(json.dumps(report, indent=2))
    if MASTER.exists():
        MASTER.unlink()
    bpy.ops.wm.save_as_mainfile(filepath=str(MASTER), compress=True)


if __name__ == "__main__":
    main()
