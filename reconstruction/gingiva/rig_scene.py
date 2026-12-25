"""D6D-2 movement rig: armature, skin, test animations, skinned GLB, master .blend.

    blender -b --factory-startup -P reconstruction/gingiva/rig_scene.py -- --case 1 [--renders]

Inputs: the validated static gingiva GLB and _work/rig-weights.npz / rig-spec.json
from rig_prepare.py. Each crown stays an independent object, parented to its own
tooth bone; the gingiva is skinned to the tooth bones and a static base bone.
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.kdtree import KDTree

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import static_scene as ss  # noqa: E402

C = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))  # data/glTF frame -> Blender frame


def to_b(v):
    return C @ Vector(v)


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--case", choices=("0", "1"), default="1")
    ap.add_argument("--renders", action="store_true")
    ap.add_argument("--engine", choices=("EEVEE", "CYCLES"), default="CYCLES")
    ap.add_argument("--samples", type=int, default=64)
    ap.add_argument("--scale", type=int, default=75)
    return ap.parse_args(argv)


def import_static_gum():
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(ss.GUM_GLB))
    new = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
    if len(new) != 1:
        raise RuntimeError("expected one gingiva mesh in the static GLB")
    gum = new[0]
    gum.name = gum.data.name = f"Gingiva_13_23_case{ss.CASE}"
    for k in list(gum.keys()):
        del gum[k]
    for obj in list(bpy.data.objects):
        if obj.type == "EMPTY" and not obj.children:
            bpy.data.objects.remove(obj)
    return gum


def rigid_delta(pivot, axis, angle_deg, translation):
    """Armature-space (Blender) matrix: rotate about axis through pivot, then translate."""
    p, a, t = to_b(pivot), to_b(axis).normalized(), to_b(translation)
    R = Matrix.Rotation(math.radians(angle_deg), 4, a)
    return Matrix.Translation(t) @ Matrix.Translation(p) @ R @ Matrix.Translation(-p)


def build_armature(spec):
    arm_data = bpy.data.armatures.new("Segment_Rig")
    arm = bpy.data.objects.new("Segment_Rig", arm_data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones
    base = eb.new("base")
    bp = to_b(spec["base_pivot"])
    base.head, base.tail = bp, bp + Vector((0, 0, 0.5 * spec["h_mean"]))
    for f, j in spec["joints"].items():
        b = eb.new(f"tooth_{f}")
        head = to_b(j["pivot"])
        b.head, b.tail = head, head + to_b(j["long_axis"]).normalized() * 0.5 * j["h"]
        b.align_roll(to_b(j["facial"]))
        b.parent = base
        b.use_connect = False
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


def bind(gum, arm, crowns, weights_npz):
    data = np.load(weights_npz)
    V, Wd, joints = data["verts"], data["weights"], [str(j) for j in data["joints"]]
    kd = KDTree(len(V))
    for i, v in enumerate(V):
        kd.insert(to_b(v), i)
    kd.balance()
    groups = {j: gum.vertex_groups.new(name=("base" if j == "base" else f"tooth_{j}")) for j in joints}
    worst = 0.0
    mw = gum.matrix_world
    for v in gum.data.vertices:
        _co, idx, dist = kd.find(mw @ v.co)
        worst = max(worst, dist)
        for k, j in enumerate(joints):
            w = float(Wd[idx, k])
            if w > 0:
                groups[j].add([v.index], w, "REPLACE")
    if worst > 1e-4:
        raise RuntimeError(f"gingiva vertices do not match the weight file (worst {worst})")
    mod = gum.modifiers.new("Segment_Skin", "ARMATURE")
    mod.object = arm
    mod.use_vertex_groups = True
    mod.use_deform_preserve_volume = False  # plain linear blend skinning, as glTF/three.js
    gum.parent = arm
    bpy.context.view_layer.update()
    for f, obj in crowns.items():
        keep = obj.matrix_world.copy()
        obj.parent = arm
        obj.parent_type = "BONE"
        obj.parent_bone = f"tooth_{f}"
        bpy.context.view_layer.update()
        obj.matrix_world = keep
    bpy.context.view_layer.update()
    return worst


def key_test(arm, name, test, timeline):
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    arm.animation_data_create()
    arm.animation_data.action = act
    for frame, frac in ((timeline["rest_frame"], 0.0), (timeline["full_frame"], 1.0), (timeline["return_frame"], 0.0)):
        for pb in arm.pose.bones:
            pb.rotation_mode = "QUATERNION"
            pb.matrix_basis = Matrix.Identity(4)
            f = pb.name.replace("tooth_", "")
            if f in test["moves"]:
                mv = test["moves"][f]
                D = rigid_delta(spec_joints[f]["pivot"], mv["axis"], frac * mv["angle_deg"],
                                [frac * x for x in mv["translation"]])
                B = pb.bone.matrix_local
                pb.matrix_basis = B.inverted() @ D @ B
            pb.keyframe_insert("location", frame=frame)
            pb.keyframe_insert("rotation_quaternion", frame=frame)
            pb.keyframe_insert("scale", frame=frame)
    # linear keys: intermediate poses are exact fractions of the movement (no ease in/out)
    fcurves = []
    if getattr(act, "layers", None):
        for layer in act.layers:
            for strip in layer.strips:
                for cb in strip.channelbags:
                    fcurves.extend(cb.fcurves)
    elif hasattr(act, "fcurves"):
        fcurves = list(act.fcurves)
    if not fcurves:
        raise RuntimeError(f"no F-curves found in action {name}")
    for fc in fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "LINEAR"
    track = arm.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, timeline["rest_frame"], act)
    strip.name = name
    arm.animation_data.action = None
    return act


def evaluated_states(arm, gum, crowns, acts, timeline):
    """Blender's own evaluated deformation at every frame, for the export comparison."""
    out = {}
    scn = bpy.context.scene
    for name, act in acts.items():
        arm.animation_data.action = act
        if hasattr(arm.animation_data, "action_slot") and act.slots:
            arm.animation_data.action_slot = act.slots[0]
        for tr in arm.animation_data.nla_tracks:
            tr.mute = True
        for frame in range(timeline["rest_frame"], timeline["return_frame"] + 1):
            scn.frame_set(frame)
            dg = bpy.context.evaluated_depsgraph_get()
            ev = gum.evaluated_get(dg)
            me = ev.to_mesh()
            mw = ev.matrix_world
            co = np.array([tuple(C.inverted() @ (mw @ v.co)) for v in me.vertices])
            ev.to_mesh_clear()
            out[f"{name}/gum/{frame}"] = co
            for f, obj in crowns.items():
                out[f"{name}/crown_{f}/{frame}"] = np.array(obj.evaluated_get(dg).matrix_world)
        for tr in arm.animation_data.nla_tracks:
            tr.mute = False
        arm.animation_data.action = None
    scn.frame_set(timeline["rest_frame"])
    return out


spec_joints = {}


def main():
    args = parse_args()
    ss.configure(args.case)
    ss.reset()
    bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"
    spec = json.loads((ss.WORK / "rig-spec.json").read_text())
    spec_joints.update(spec["joints"])
    frames = {t["fdi"]: t for t in json.loads(ss.FRAMES.read_text())["teeth"]}
    crowns = ss.import_crowns(frames)
    for coll in list(bpy.data.collections):
        if coll.name.startswith("Context_Crowns"):
            for obj in list(coll.objects):
                bpy.data.objects.remove(obj)
            bpy.data.collections.remove(coll)
    gum = import_static_gum()
    arm = build_armature(spec)
    worst = bind(gum, arm, crowns, ss.WORK / "rig-weights.npz")
    scn = bpy.context.scene
    tl = spec["timeline"]
    scn.render.fps = tl["fps"]
    scn.frame_start, scn.frame_end = tl["rest_frame"], tl["return_frame"]
    acts = {name: key_test(arm, name, test, tl) for name, test in spec["tests"].items()}

    states = evaluated_states(arm, gum, crowns, acts, tl)
    np.savez_compressed(ss.WORK / "blender-evaluated.npz", **states)

    # ---- skinned GLB export --------------------------------------------------------
    gum["bm_schema"] = "bracketmotion-skinned-gingiva-v1"
    gum["bm_case"] = ss.CASE
    gum["bm_segment_fdi"] = ",".join(ss.SEGMENT)
    gum["bm_crown_glb_sha256"] = ss.sha256(ss.CROWN_GLB)
    gum["bm_frames_sha256"] = ss.sha256(ss.FRAMES)
    gum["bm_static_gingiva_glb_sha256"] = ss.sha256(ss.GUM_GLB)
    gum["bm_deformation"] = "glTF 2.0 skin: linear blend skinning, <=4 joints per vertex, one joint per tooth + static base"
    gum["bm_units"] = "unverified model units"
    gum["bm_illustrative_soft_tissue_only"] = True
    gum["bm_not_biological_prediction"] = True
    gum["bm_clinical_approval"] = False
    bpy.ops.object.select_all(action="DESELECT")
    for obj in [arm, gum] + list(crowns.values()):
        obj.select_set(True)
    bpy.context.view_layer.objects.active = arm
    rigged = ss.OUT / f"case{ss.CASE}.gingiva-13-23.rigged.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(rigged), export_format="GLB", use_selection=True,
        export_extras=True, export_apply=False, export_materials="NONE",
        export_normals=True, export_texcoords=False, export_skins=True,
        export_animations=True, export_animation_mode="ACTIONS", export_force_sampling=True,
        export_def_bones=False, export_all_influences=False,
    )

    # ---- presentation + optional movement renders -------------------------------------
    sargs = argparse.Namespace(engine=args.engine, samples=args.samples, scale=args.scale)
    ss.studio(sargs)
    enamel, gum_mat = ss.neutral_materials()
    for obj in crowns.values():
        obj.data.materials.clear(); obj.data.materials.append(enamel)
        for p in obj.data.polygons:
            p.use_smooth = True
    gum.data.materials.clear(); gum.data.materials.append(gum_mat)
    for p in gum.data.polygons:
        p.use_smooth = True
    cams, mid, span = ss.build_cameras(frames, list(crowns.values()) + [gum])
    ss.rig_lights(mid, span)
    report = {"bind_worst_vertex_match": worst, "rigged_glb": rigged.name,
              "actions": list(acts), "renders": []}
    if args.renders:
        mv = ss.ROOT / "reconstruction/outputs/d6d-2-adaptive-gingiva/movement"
        mv.mkdir(parents=True, exist_ok=True)
        plan = {"rotate_12": ("incisal", "frontal-detail"), "diastema_11_21": ("frontal-detail", "papilla-11-21-close-up")}
        for name, views in plan.items():
            arm.animation_data.action = acts[name]
            if hasattr(arm.animation_data, "action_slot") and acts[name].slots:
                arm.animation_data.action_slot = acts[name].slots[0]
            for tr in arm.animation_data.nla_tracks:
                tr.mute = True
            for label, frame in (("rest", tl["rest_frame"]), ("half", (tl["rest_frame"] + tl["full_frame"]) // 2),
                                 ("full", tl["full_frame"]), ("returned", tl["return_frame"])):
                scn.frame_set(frame)
                for view in views:
                    if label == "returned" and view != views[0]:
                        continue
                    path = mv / f"case{ss.CASE}-{name}-{view}-{label}.png"
                    ss.render(cams[view], path)
                    report["renders"].append(path.name)
            for tr in arm.animation_data.nla_tracks:
                tr.mute = False
            arm.animation_data.action = None
        scn.frame_set(tl["rest_frame"])
    (ss.WORK / "rig-report.json").write_text(json.dumps(report, indent=2))
    scn.camera = cams["frontal"]
    master = HERE / f"D6D-2_Case{ss.CASE}_Adaptive_Gingiva_Master.blend"
    if master.exists():
        master.unlink()
    bpy.ops.wm.save_as_mainfile(filepath=str(master), compress=True)


if __name__ == "__main__":
    main()
