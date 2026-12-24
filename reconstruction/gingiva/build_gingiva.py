"""Create the D6D-1 upper-anterior adaptive gingiva Blender proof.

Run headlessly with Blender 5.x.  The master is authored in case-1 fitted
space, with one tooth bone and one arch root.  Case 0 is a pure relative bone
pose from the two measured canonical-to-fitted transforms; movement scenes use
the same bones.  No crown, landmark, appliance, viewer, or manifest is edited.
"""
from __future__ import annotations

import argparse
import json
import math
import os
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

FDI = (13, 12, 11, 21, 22, 23)


def mat4(scale, rotation, translation):
    m = Matrix(((rotation[0][0] * scale, rotation[0][1] * scale, rotation[0][2] * scale, translation[0]),
                (rotation[1][0] * scale, rotation[1][1] * scale, rotation[1][2] * scale, translation[1]),
                (rotation[2][0] * scale, rotation[2][1] * scale, rotation[2][2] * scale, translation[2]),
                (0, 0, 0, 1)))
    return m


def look_at(camera, target, location):
    camera.location = location
    camera.rotation_euler = (Vector(target) - camera.location).to_track_quat("-Z", "Y").to_euler()


def material(name, color, roughness=0.48, subsurface=0.0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1.0)
    m.use_nodes = True
    bs = m.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value = (*color, 1.0)
    bs.inputs["Roughness"].default_value = roughness
    if "Subsurface Weight" in bs.inputs:
        bs.inputs["Subsurface Weight"].default_value = subsurface
    return m


def make_mesh(fits):
    # A swept, closed alveolar volume.  The upper edge is individually
    # scalloped from each transferred G landmark; body depth and canine
    # eminences are sculptural functions, not a uniform arch slab.
    gs = sorted([(fits[str(f)]["landmarks"]["G"][0], fits[str(f)]["landmarks"]["G"][2], f) for f in FDI])
    xs = [x for x, _, _ in gs]
    zs = [z for _, z, _ in gs]
    xmin, xmax = min(xs) - 3.0, max(xs) + 3.0
    nx, nz = 121, 21
    verts, faces, weights = [], [], []

    def margin_z(x):
        # Piecewise interpolation with a local papilla rise in every contact.
        if x <= xs[0]: return zs[0] - 1.55 + 0.15 * (x - xs[0])
        if x >= xs[-1]: return zs[-1] - 1.55 + 0.15 * (x - xs[-1])
        for i in range(len(xs) - 1):
            if xs[i] <= x <= xs[i + 1]:
                t = (x - xs[i]) / (xs[i + 1] - xs[i])
                # G is the palatal cervical reference; the facial scallop
                # sits apical to it by a controlled tuck band.
                z = zs[i] * (1 - t) + zs[i + 1] * t - 1.55
                # convex interdental papilla, strongest at the contact midpoint
                z += 1.05 * math.sin(math.pi * t) ** 1.35
                return z
        return zs[0]

    def nearest_weights(x, z):
        ds = sorted((abs(x - fits[str(f)]["landmarks"]["G"][0]), f) for f in FDI)
        if z > margin_z(x) - 1.6 and len(ds) > 1:
            d0, f0 = ds[0]; d1, f1 = ds[1]
            s = max(d0 + d1, 1e-6)
            w0 = d1 / s
            return [(f0, 0.78 * w0), (f1, 0.78 * (1 - w0)), (0, 0.22)]
        # The root owns the apical body, with a soft lateral influence from
        # the nearest collar so movement remains coherent rather than rigid.
        f0 = ds[0][1]
        influence = max(0.0, min(0.38, (z - 3.2) / 10.0))
        return [(0, 1.0 - influence), (f0, influence)]

    for i in range(nx):
        x = xmin + (xmax - xmin) * i / (nx - 1)
        mz = margin_z(x)
        for j in range(nz):
            v = j / (nz - 1)
            z = 3.25 + (mz - 3.25) * v
            # Facial and palatal surfaces have depth variation, canine
            # eminences and a gentle central alveolar prominence.
            canine = math.exp(-((abs(x) - 16.5) / 3.2) ** 2)
            central = math.exp(-(x / 7.0) ** 2)
            # Keep the alveolar body behind the facial crown surface.  Only
            # the upper cervical tuck band comes forward to conceal the
            # artificial crown dome ending.
            tuck = max(0.0, (v - 0.72) / 0.28)
            y_front = -3.62 - 0.42 * canine * (0.25 + 0.75 * v) - 0.16 * central * (1 - v) - 1.05 * tuck
            y_back = 4.70 + 0.34 * canine * (0.3 + 0.7 * v) + 0.12 * math.sin(x * 0.45) * (1 - v)
            # Two surfaces per x/z column: facial then palatal.
            for y in (y_front, y_back):
                verts.append((x, y, z))
                weights.append(nearest_weights(x, z))
    for i in range(nx - 1):
        for j in range(nz - 1):
            a = 2 * (i * nz + j); b = 2 * ((i + 1) * nz + j)
            c = 2 * ((i + 1) * nz + j + 1); d = 2 * (i * nz + j + 1)
            faces += [(a, b, c, d), (a + 1, d + 1, c + 1, b + 1)]
    # The facial/palatal side walls are only on the two x-boundaries and on
    # the two z-boundaries.  Keeping these separate avoids triple-counted
    # grid edges and gives a genuinely closed trimmed segment.
    for i in (0, nx - 1):
        for j in range(nz - 1):
            a = 2 * (i * nz + j); b = a + 2; c = b + 1; d = a + 1
            faces.append((a, d, c, b))
    for i in range(nx - 1):
        bottom = 2 * (i * nz); next_bottom = 2 * ((i + 1) * nz)
        top = 2 * (i * nz + nz - 1); next_top = 2 * ((i + 1) * nz + nz - 1)
        faces.append((bottom, next_bottom, next_bottom + 1, bottom + 1))
        faces.append((top, top + 1, next_top + 1, next_top))
    mesh = bpy.data.meshes.new("D6D_Gingiva_Mesh")
    mesh.from_pydata(verts, [], faces); mesh.update()
    obj = bpy.data.objects.new("D6D_Gingiva_Skinned", mesh)
    bpy.context.collection.objects.link(obj)
    for poly in mesh.polygons: poly.use_smooth = True
    return obj, weights


def add_armature(gum, weights, fits):
    arm = bpy.data.armatures.new("D6D_UpperAnterior_Armature")
    rig = bpy.data.objects.new("D6D_UpperAnterior_Rig", arm)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig; rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    root = arm.edit_bones.new("ArchRoot")
    root.head = (0, 0, 3.25); root.tail = (0, 0, 8.0)
    bones = {}
    for f in FDI:
        p = Vector(fits[str(f)]["landmarks"]["G"])
        b = arm.edit_bones.new(f"Tooth_{f}"); b.head = p; b.tail = p + Vector((0, 0, 3.0)); b.parent = root; b.use_connect = False
        bones[f] = b
    bpy.ops.object.mode_set(mode="OBJECT")
    gum.parent = rig
    gum.matrix_parent_inverse = rig.matrix_world.inverted()
    gum.modifiers.new("D6D_Skin", "ARMATURE").object = rig
    groups = {0: gum.vertex_groups.new(name="ArchRoot")}
    for f in FDI: groups[f] = gum.vertex_groups.new(name=f"Tooth_{f}")
    for index, entries in enumerate(weights):
        for bone, value in entries:
            groups[bone].add([index], value, "REPLACE")
    return rig


def import_crowns(path):
    bpy.ops.import_scene.gltf(filepath=str(path))
    crowns = [o for o in bpy.context.scene.objects if o.type == "MESH" and o.name != "D6D_Gingiva_Skinned"]
    ivory = material("Temporary Ivory Crowns", (0.88, 0.82, 0.68), 0.3)
    for o in crowns:
        # Blender imports glTF Y-up geometry as local (x, y, z), whereas the
        # committed H5/GLB proof coordinates used here are (x, z, -y).
        # Apply the fixed X-axis conversion so crowns and gingiva share the
        # same measured world frame.  This is proof-scene presentation only;
        # the protected GLB is never rewritten.
        o.matrix_world = Matrix.Rotation(-math.pi / 2, 4, "X") @ o.matrix_world
        o.data.materials.clear(); o.data.materials.append(ivory)
    return crowns


def setup_scene(root, case1_glb, fit_data):
    bpy.ops.object.select_all(action="SELECT"); bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
        pass
    crowns = import_crowns(case1_glb)
    gum, weights = make_mesh(fit_data["cases"]["1"])
    gum.data.materials.append(material("Temporary Soft Pink Gingiva", (0.72, 0.22, 0.27), 0.38, 0.12))
    subdivision = gum.modifiers.new("D6D_Sculptural_Smoothing", "SUBSURF"); subdivision.levels = 1; subdivision.render_levels = 1
    rig = add_armature(gum, weights, fit_data["cases"]["1"])
    gum["d6d_schema"] = "skinned_upper_anterior_gingiva_v1"
    gum["canonical_to_case1"] = "reconstruction/gingiva/fit-transforms.json"
    rig["bone_contract"] = "one tooth bone per FDI 13,12,11,21,22,23 plus ArchRoot"
    bpy.context.scene.world.color = (0.12, 0.12, 0.12)
    floor_mat = material("Studio Floor", (0.12, 0.12, 0.14), 0.55)
    bpy.ops.mesh.primitive_plane_add(size=180, location=(0, 0, 2.6)); floor = bpy.context.object; floor.name = "Studio_Floor"; floor.data.materials.append(floor_mat)
    bpy.ops.object.light_add(type="AREA", location=(0, -30, 28)); key = bpy.context.object; key.data.energy = 2600; key.data.shape = "DISK"; key.data.size = 24; look_at(key, (0, 0, 10), (0, -30, 28))
    bpy.ops.object.light_add(type="AREA", location=(-28, 12, 18)); fill = bpy.context.object; fill.data.energy = 850; fill.data.size = 18; look_at(fill, (0, 0, 10), (-28, 12, 18))
    bpy.ops.object.light_add(type="AREA", location=(28, 12, 18)); rim = bpy.context.object; rim.data.energy = 1000; rim.data.size = 16; look_at(rim, (0, 0, 11), (28, 12, 18))
    cam_data = bpy.data.cameras.new("D6D_Camera"); cam = bpy.data.objects.new("D6D_Camera", cam_data); bpy.context.collection.objects.link(cam); bpy.context.scene.camera = cam; cam.data.lens = 58
    scene = bpy.context.scene; scene.render.engine = "BLENDER_EEVEE"; scene.render.resolution_x = 760; scene.render.resolution_y = 620; scene.render.resolution_percentage = 100; scene.view_settings.look = "AgX - Medium High Contrast"
    scene.render.image_settings.file_format = "PNG"; scene.render.film_transparent = False
    scene.render.filepath = str(root / "reconstruction/outputs/d6d-gingiva-proof/_preview.png")
    scene["d6d_case1_bind_pose"] = True
    return gum, rig, crowns, cam


def set_pose(rig, fit_data, scenario):
    for pb in rig.pose.bones: pb.matrix_basis = Matrix.Identity(4)
    if scenario == "case0":
        for f in FDI:
            fit0 = fit_data["cases"]["0"][str(f)]; fit1 = fit_data["cases"]["1"][str(f)]
            m0 = mat4(fit0["scale"], fit0["rotation"], fit0["translation"])
            m1 = mat4(fit1["scale"], fit1["rotation"], fit1["translation"])
            rig.pose.bones[f"Tooth_{f}"].matrix = m0 @ m1.inverted() @ rig.pose.bones[f"Tooth_{f}"].bone.matrix_local
    elif scenario == "rotate12":
        f = 12; marks = fit_data["cases"]["1"][str(f)]["landmarks"]; axis = (Vector(marks["G"]) - Vector(marks["O"])).normalized()
        rot = Matrix.Rotation(math.radians(15), 4, axis); pb = rig.pose.bones["Tooth_12"]; pb.matrix = Matrix.Translation(Vector(marks["G"])) @ rot @ Matrix.Translation(-Vector(marks["G"])) @ pb.bone.matrix_local
    elif scenario == "diastema":
        for f, sign in ((11, -1), (21, 1)):
            d = (Vector(fit_data["cases"]["1"][str(f)]["landmarks"]["O"]) - Vector(fit_data["cases"]["1"][str(f)]["landmarks"]["G"])).length * 0.15
            pb = rig.pose.bones[f"Tooth_{f}"]; pb.matrix = Matrix.Translation(Vector((sign * d, 0, 0))) @ pb.bone.matrix_local


def render_scene(root, gum, rig, crowns, cam, scenario):
    out = root / "reconstruction/outputs/d6d-gingiva-proof"; out.mkdir(parents=True, exist_ok=True)
    views = {
        "frontal": ((0, -58, 13), (0, 0, 11)),
        "right-three-quarter": ((-43, -43, 17), (0, 0, 11)),
        "left-three-quarter": ((43, -43, 17), (0, 0, 11)),
        "palatal": ((0, 56, 15), (0, 0, 11)),
        "margin-close-up": ((0, -35, 16), (0, 0, 14.2)),
    }
    for view, (location, target) in views.items():
        look_at(cam, target, location)
        gum.hide_render = False; bpy.context.scene.render.filepath = str(out / f"{scenario}-{view}-gingiva-on.png"); bpy.ops.render.render(write_still=True)
        gum.hide_render = True; bpy.context.scene.render.filepath = str(out / f"{scenario}-{view}-gingiva-off.png"); bpy.ops.render.render(write_still=True)
        gum.hide_render = False


def export_gum(root, gum, rig, scenario):
    out = root / "reconstruction/outputs/d6d-gingiva-proof"; out.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT"); gum.select_set(True); rig.select_set(True); bpy.context.view_layer.objects.active = gum
    bpy.ops.export_scene.gltf(filepath=str(out / f"{scenario}.gingiva.glb"), export_format="GLB", use_selection=True, export_skins=True, export_apply=False, export_current_frame=True, export_reset_pose_bones=False)


def main():
    ap = argparse.ArgumentParser(); default_root = Path(__file__).resolve().parents[2]; ap.add_argument("--root", type=Path, default=default_root); ap.add_argument("--fits", type=Path, default=Path(__file__).with_name("fit-transforms.json")); ap.add_argument("--scenario", choices=("all", "case1", "case0", "rotate12", "diastema"), default="all")
    args, _unknown = ap.parse_known_args()
    root = args.root.resolve(); fit_data = json.loads(args.fits.read_text())
    gum, rig, crowns, cam = setup_scene(root, root / "public/appliance-preview/case1.glb", fit_data)
    requested = os.environ.get("D6D_SCENARIO", args.scenario)
    scenarios = ("case1", "case0", "rotate12", "diastema") if requested == "all" else (requested,)
    for scenario in scenarios:
        set_pose(rig, fit_data, scenario)
        if not os.environ.get("D6D_SKIP_RENDER"):
            render_scene(root, gum, rig, crowns, cam, scenario)
        export_gum(root, gum, rig, scenario)
    bpy.ops.wm.save_as_mainfile(filepath=str(root / "reconstruction/gingiva/D6D-1_UpperAnterior_Gingiva_Master.blend"))


if __name__ == "__main__": main()
