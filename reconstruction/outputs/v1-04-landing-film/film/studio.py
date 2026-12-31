# The public film in Blender: original assembly (assembly.mjs), a white studio
# and cameras worked out per frame. Deterministic: fixed seed, no simulation.
#   blender -b --factory-startup -P studio.py -- <assembly> <frozen appliances> <out> <shot>:<frames>[;<shot>:<frames>] [percent] [samples] [engine]
# frames: 0-191, 0-191/4 for every fourth, or 0,40,95. Frames already in <out> are kept, so a run can be resumed.
import json, math, os, sys
import bpy, numpy as np
from mathutils import Matrix, Vector

ASM, GLB, OUT, WANTED, *REST = sys.argv[sys.argv.index("--") + 1:]
PERCENT = int(REST[0]) if REST else 100
SAMPLES = int(REST[1]) if len(REST) > 1 else 40
ENGINE = REST[2] if len(REST) > 2 else "CYCLES"
FPS = 24
AUTHORED_SHARE = 0.34
K = 0.05  # model units to metres of the studio: an ordinary lens then has a macro's depth of field
B = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # three.js Y-up to Blender Z-up
spec = json.load(open(os.path.join(ASM, "assembly.json")))
SMALL = Matrix.Scale(K, 4)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ------------------------------------------------------------------ materials
def linear(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1]

def material(name, colour, metallic, roughness, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = linear(colour)
    p.inputs["Metallic"].default_value = metallic
    p.inputs["Roughness"].default_value = roughness
    p.inputs["Coat Weight"].default_value = coat
    p.inputs["Coat Roughness"].default_value = 0.12
    return m

STEEL = material("steel", "#d9dde2", 1, 0.2)
WIRE = material("wire", "#e2e6ea", 1, 0.07)
LIGATURE = material("ligature", "#c3c9d0", 1, 0.15)
PURPLE = material("purple", spec["colours"]["purple"], 0, 0.3, 0.25)
PEARL = material("pearl", spec["colours"]["pearl"], 0, 0.34, 0.2)

# ------------------------------------------------------------------- geometry
def to_object(name, mesh, mat):
    ob = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(ob)
    mesh.materials.clear()
    mesh.materials.append(mat)
    return ob

AUTHORED = {}
def flat_faces(mesh):
    """Shading only, on this copy: every vertex stays where the frozen file has it.
    Duplicates at one place are joined, and normals no longer blend over edges."""
    import bmesh
    n = len(mesh.loops); authored = np.empty(n * 3, np.float32); mesh.corner_normals.foreach_get("vector", authored); AUTHORED[mesh.name] = authored.reshape(-1, 3)
    if mesh.attributes.get("custom_normal"): mesh.attributes.remove(mesh.attributes["custom_normal"])
    bm = bmesh.new(); bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    for f in bm.faces: f.smooth = True
    for e in bm.edges: e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < math.radians(24)
    bm.to_mesh(mesh); bm.free()

brackets = {}
sources = {}
for a in spec["appliances"]:
    if a["file"] not in sources:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(GLB, a["file"] + ".glb"))
        new = [o for o in bpy.data.objects if o not in before]
        bpy.context.view_layer.update()
        parts = [(o.data.copy(), o.matrix_world.copy()) for o in new if o.type == "MESH"]
        for mesh, world in parts:
            mesh.transform(world)
        for o in new:
            bpy.data.objects.remove(o)
        sources[a["file"]] = [mesh for mesh, _ in parts]
        for mesh, _ in parts: flat_faces(mesh)
    e = a["matrix"]
    m = B @ Matrix([[e[c * 4 + r] for c in range(4)] for r in range(4)]) @ B.inverted()
    for mesh in sources[a["file"]]:
        ob = to_object("bracket_" + a["fdi"], mesh, STEEL)
        ob.matrix_world = SMALL @ m
        weigh = ob.modifiers.new("weigh", "WEIGHTED_NORMAL"); weigh.keep_sharp = True; weigh.weight = 100
        brackets.setdefault(a["fdi"], []).append(ob)

made = {}
for m in spec["meshes"]:
    raw = open(os.path.join(ASM, m["name"] + ".bin"), "rb").read()
    n = m["vertices"] * 12
    p = np.frombuffer(raw[:n], np.float32).reshape(-1, 3)
    i = np.frombuffer(raw[n:], np.uint32).reshape(-1, 3)
    p = np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1) * K
    mesh = bpy.data.meshes.new(m["name"])
    mesh.from_pydata(p.tolist(), [], i.tolist())
    mesh.polygons.foreach_set("use_smooth", np.ones(len(i), bool))
    name = m["name"]
    ob = to_object(name, mesh, WIRE if name == "wire" else LIGATURE if name.startswith("steel") else PURPLE)
    if name != "wire":
        weld = ob.modifiers.new("weld", "WELD"); weld.merge_threshold = 1e-6
        sub = ob.modifiers.new("smooth", "SUBSURF"); sub.levels = 0; sub.render_levels = 1
    made[name] = ob
# Modifiers are worked out once, here, and not again for every frame.
for ob in list(made.values()) + [o for parts in brackets.values() for o in parts]:
    for mod in ob.modifiers:
        if mod.type == "SUBSURF": mod.levels = mod.render_levels
graph = bpy.context.evaluated_depsgraph_get()
for ob in list(made.values()) + [o for parts in brackets.values() for o in parts]:
    if not ob.modifiers: continue
    done = bpy.data.meshes.new_from_object(ob.evaluated_get(graph)); first = AUTHORED.get(ob.data.name); ob.modifiers.clear(); ob.data = done
    if first is not None and len(first) == len(done.loops):  # a third of the file's own softer shading, which rounds the edges to the eye
        own = np.empty(len(done.loops) * 3, np.float32); done.corner_normals.foreach_get("vector", own); own = own.reshape(-1, 3)
        both = own * (1 - AUTHORED_SHARE) + first * AUTHORED_SHARE; both /= np.linalg.norm(both, axis=1, keepdims=True); done.normals_split_custom_set(both.tolist())
for name in [n for n in made if n.startswith("tie_")]:
    twin = made[name].copy(); twin.data = made[name].data.copy(); twin.data.materials[0] = PEARL
    scene.collection.objects.link(twin); made["pearl_" + name[4:]] = twin
line = np.array(spec["centreline"]); line = np.stack([line[:, 0], -line[:, 2], line[:, 1]], 1)

# --------------------------------------------------------------------- studio
# The camera sees plain white. Metal sees a studio: a wide soft light overhead,
# pale floor, and black in front of and behind it, which draws its edges.
world = bpy.data.worlds.new("studio"); scene.world = world; world.use_nodes = True
nt = world.node_tree; N, L = nt.nodes, nt.links; N.clear()
def node(kind, **kw):
    n = N.new(kind)
    for k, v in kw.items(): setattr(n, k, v)
    return n
coord = node("ShaderNodeTexCoord"); sep = node("ShaderNodeSeparateXYZ"); L.new(coord.outputs["Generated"], sep.inputs[0])
ramp = node("ShaderNodeValToRGB"); el = ramp.color_ramp; el.interpolation = "B_SPLINE"
half = node("ShaderNodeMath", operation="MULTIPLY_ADD"); half.inputs[1].default_value = 0.5; half.inputs[2].default_value = 0.5
L.new(sep.outputs["Z"], half.inputs[0]); L.new(half.outputs[0], ramp.inputs[0])
stops = [(0.0, 0.42), (0.22, 0.34), (0.36, 0.10), (0.47, 0.012), (0.58, 0.02), (0.65, 0.22), (0.76, 0.92), (1.0, 1.05)]
while len(el.elements) < len(stops): el.elements.new(0.5)
for e, (at, v) in zip(el.elements, stops): e.position = at; e.color = (v * 0.985, v * 0.995, v * 1.02, 1)
seen = node("ShaderNodeBackground"); seen.inputs[0].default_value = (1, 1, 1, 1); seen.inputs[1].default_value = 1
felt = node("ShaderNodeBackground"); L.new(ramp.outputs[0], felt.inputs[0]); felt.inputs[1].default_value = 1.0
path = node("ShaderNodeLightPath"); mix = node("ShaderNodeMixShader"); out = node("ShaderNodeOutputWorld")
L.new(path.outputs["Is Camera Ray"], mix.inputs[0]); L.new(felt.outputs[0], mix.inputs[1]); L.new(seen.outputs[0], mix.inputs[2]); L.new(mix.outputs[0], out.inputs[0])

def area(name, size, power, colour=(1, 1, 1)):
    d = bpy.data.lights.new(name, "AREA"); d.shape = "RECTANGLE"; d.size, d.size_y = size[0] * K, size[1] * K; d.energy = power * K * K; d.color = colour
    ob = bpy.data.objects.new(name, d); scene.collection.objects.link(ob); ob.visible_camera = False
    return ob
def aim(ob, at, to):
    ob.location = Vector(at) * K; ob.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
key = area("key", (26, 12), 3400); aim(key, (-20, -26, 34), (0, 4, 0))
fill = area("fill", (10, 24), 1500); aim(fill, (38, -20, 6), (0, 4, 0))
glint = area("glint", (2.0, 14), 900)  # the reflection that runs along the wire

# Two tall softboxes close to the metal, where faces that look at the camera find
# their reflection. They travel with it, so a flat face is a gradient, never a tone.
STRIPS = ((3.4, 300), (1.5, 190))
strips = [area("strip " + str(i), (w, 15), p) for i, (w, p) in enumerate(STRIPS)]
def light_faces(eye, look, near):
    back = (Vector(eye) - Vector(look)); back.z *= 0.6; seen = Vector((-back.x, back.y, 0)).normalized()
    grown = near / 11  # the same picture of a softbox from further away
    for ob, (wide, power), turn, height in ((strips[0], STRIPS[0], 0.30, 3.0), (strips[1], STRIPS[1], -0.42, 1.0)):
        ob.data.size = wide * K * grown; ob.data.size_y = 15 * K * grown; ob.data.energy = power * (K * grown) ** 2
        way = Matrix.Rotation(turn, 3, "Z") @ seen
        aim(ob, Vector(look) + way * near + Vector((0, 0, height * grown)), look)

# --------------------------------------------------------------------- camera
cam_data = bpy.data.cameras.new("camera"); cam = bpy.data.objects.new("camera", cam_data); scene.collection.objects.link(cam); scene.camera = cam
cam_data.sensor_width = 36; cam_data.clip_start = 0.005; cam_data.clip_end = 50; cam_data.dof.use_dof = True

def ease(u): return u * u * u * (u * (6 * u - 15) + 10)
def spline(keys, u):
    """Natural-speed cubic through (u, value) keys; still at both ends."""
    us = [k[0] for k in keys]; v = np.array([k[1] for k in keys], float)
    n = len(us); d = np.zeros_like(v)
    for i in range(1, n - 1): d[i] = (v[i + 1] - v[i - 1]) / (us[i + 1] - us[i - 1])
    i = min(n - 2, max(0, int(np.searchsorted(us, u, "right")) - 1))
    h = us[i + 1] - us[i]; s = (u - us[i]) / h
    return (2*s**3 - 3*s*s + 1) * v[i] + (s**3 - 2*s*s + s) * h * d[i] + (3*s*s - 2*s**3) * v[i + 1] + (s**3 - s*s) * h * d[i + 1]
def seat(fdi):
    a = next(x for x in spec["appliances"] if x["fdi"] == fdi); e = a["matrix"]
    m = Matrix([[e[c * 4 + r] for c in range(4)] for r in range(4)])
    return Vector(B @ m @ Vector((0, 0, -6, 1)))[:3]

shots = {}
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "shots.py")).read())

def pose(shot, frame):
    s = shots[shot]; u = frame / s["length"]
    v = s["at"](u)
    aim(cam, v["eye"], v["look"])
    if v.get("roll"): cam.rotation_euler = (cam.rotation_euler.to_matrix() @ Matrix.Rotation(v["roll"], 3, "Z")).to_euler()
    cam_data.lens = v["lens"]; cam_data.shift_y = v.get("rise", 0); cam_data.shift_x = v.get("side", 0); cam_data.dof.aperture_fstop = v["stop"]
    f = v.get("focus", v["look"]); cam_data.dof.focus_distance = K * max(0.1, (Vector(f) - Vector(v["eye"])).dot((Vector(v["look"]) - Vector(v["eye"])).normalized()))
    g = v["glint"]; glint.data.energy = 900 * K * K * v.get("glow", 1); aim(glint, (g, -13, 9), (g, 0, 0))
    light_faces(v["eye"], f, v.get("near", 11))
    key.data.energy = 3400 * K * K * v.get("lift", 1)
    show = v.get("show", ())
    for name, ob in made.items():
        hidden = "no wire" in show if name == "wire" else name not in show
        if ob.hide_render != hidden: ob.hide_render = hidden
    made["wire"].location = Vector(v.get("wire", (0, 0, 0))) * K

# --------------------------------------------------------------------- render
r = scene.render; r.resolution_x, r.resolution_y = 1920, 1080; r.resolution_percentage = PERCENT; r.fps = FPS
r.image_settings.file_format = "PNG"; r.image_settings.color_depth = "8"; r.image_settings.compression = 15; r.use_persistent_data = True
scene.view_settings.view_transform = "Standard"; scene.view_settings.look = "None"; r.film_transparent = False
if ENGINE == "CYCLES":
    r.engine = "CYCLES"; c = scene.cycles; c.device = "CPU"; c.samples = SAMPLES; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.02; c.seed = 7
    c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"; c.denoising_prefilter = "ACCURATE"; c.max_bounces = 6; c.glossy_bounces = 5; c.diffuse_bounces = 2
    c.caustics_reflective = False; c.caustics_refractive = False; c.sample_clamp_indirect = 6
else:
    r.engine = "BLENDER_EEVEE"; scene.eevee.taa_render_samples = SAMPLES; scene.eevee.use_raytracing = True
os.makedirs(OUT, exist_ok=True)
def frames(text):
    if "-" not in text: return [int(x) for x in text.split(",")]
    span, _, step = text.partition("/"); a, b = span.split("-")
    return list(range(int(a), int(b) + 1, int(step or 1)))
for part in WANTED.split(";"):
    shot, _, wanted = part.partition(":")
    for f in frames(wanted):
        target = os.path.join(OUT, f"{shot}_{f:04d}.png")
        if os.path.exists(target): continue
        pose(shot, f); scene.frame_set(f); r.filepath = target; bpy.ops.render.render(write_still=True)