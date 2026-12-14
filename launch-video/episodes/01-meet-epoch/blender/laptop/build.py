"""Epoch laptop cutaway: 6 s, 3840x2160, 30 fps, Cycles.
An original unbranded laptop on a wooden desk at night shows the real Epoch result page (synthetic recording,
EEG burst at 12:00 with the research flag). Camera pushes in on a slow arc while focus racks keyboard -> screen.
usage: blender -b -P build.py -- [--still FRAME] [--pct 100] [--samples 128] [--out PATH]
Builds the scene from scratch each run, saves laptop.blend next to this file, optionally renders one still."""
import bpy, math, os, sys
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
opt = {argv[i][2:]: argv[i + 1] for i in range(0, len(argv) - 1, 2)}

bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.engine = "CYCLES"
s.render.resolution_x, s.render.resolution_y = 3840, 2160
s.render.resolution_percentage = int(opt.get("pct", 100))
s.render.fps = 30
s.frame_start, s.frame_end = 1, 180
s.cycles.samples = int(opt.get("samples", 32))
s.cycles.use_adaptive_sampling = True
s.cycles.use_denoising = True
s.cycles.sample_clamp_indirect = 3.0
s.cycles.max_bounces = 6
s.cycles.volume_bounces = 1
s.cycles.volume_step_rate = 4.0
s.view_settings.view_transform = "Standard"  # AgX greys out the white UI
s.view_settings.look = "Medium High Contrast"
s.render.image_settings.file_format = "PNG"
prefs = bpy.context.preferences.addons["cycles"].preferences
try:
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for d in prefs.devices: d.use = True
    s.cycles.device = "GPU"
except Exception as e:  # no GPU: CPU render
    print("GPU unavailable:", e)

world = bpy.data.worlds.new("W"); s.world = world; world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.004, 0.005, 0.008, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 1.0

def mat(name, build):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; bsdf = nt.nodes["Principled BSDF"]
    build(nt, bsdf); return m

def box(name, size, loc, m, bevel=0.0, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object; o.name = name; o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        b = o.modifiers.new("bevel", "BEVEL"); b.width = bevel; b.segments = 3
    o.data.materials.append(m)
    bpy.ops.object.shade_smooth()
    return o

def noise(nt, scale, detail=6.0, rough=0.6):
    n = nt.nodes.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = scale
    n.inputs["Detail"].default_value = detail; n.inputs["Roughness"].default_value = rough
    return n

# ---------- materials ----------
def wood(nt, b):
    tc = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1.0, 14.0, 1.0)  # long grain along x
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    n = noise(nt, 6.0, 8.0, 0.55); nt.links.new(mp.outputs["Vector"], n.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (0.055, 0.028, 0.014, 1); ramp.color_ramp.elements[1].color = (0.16, 0.085, 0.04, 1)
    nt.links.new(n.outputs["Fac"], ramp.inputs["Fac"]); nt.links.new(ramp.outputs["Color"], b.inputs["Base Color"])
    r = noise(nt, 40.0); rr = nt.nodes.new("ShaderNodeMapRange"); rr.inputs["To Min"].default_value = 0.28; rr.inputs["To Max"].default_value = 0.55
    nt.links.new(r.outputs["Fac"], rr.inputs["Value"]); nt.links.new(rr.outputs["Result"], b.inputs["Roughness"])
    bump = nt.nodes.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.08
    nt.links.new(n.outputs["Fac"], bump.inputs["Height"]); nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
M_WOOD = mat("wood", wood)

def alu(nt, b):
    b.inputs["Base Color"].default_value = (0.045, 0.048, 0.055, 1); b.inputs["Metallic"].default_value = 1.0
    n = noise(nt, 300.0, 2.0); rr = nt.nodes.new("ShaderNodeMapRange"); rr.inputs["To Min"].default_value = 0.30; rr.inputs["To Max"].default_value = 0.42
    nt.links.new(n.outputs["Fac"], rr.inputs["Value"]); nt.links.new(rr.outputs["Result"], b.inputs["Roughness"])
M_ALU = mat("alu", alu)
M_KEY = mat("keys", lambda nt, b: (b.inputs["Base Color"].__setattr__("default_value", (0.012, 0.012, 0.014, 1)), b.inputs["Roughness"].__setattr__("default_value", 0.6)))
M_BEZEL = mat("bezel", lambda nt, b: (b.inputs["Base Color"].__setattr__("default_value", (0.005, 0.005, 0.006, 1)), b.inputs["Roughness"].__setattr__("default_value", 0.25)))

def screen(nt, b):
    nt.nodes.remove(b); out = nt.nodes["Material Output"]
    img = nt.nodes.new("ShaderNodeTexImage"); img.image = bpy.data.images.load(os.path.join(HERE, "tex", "screen.png"))
    img.interpolation = "Cubic"
    em = nt.nodes.new("ShaderNodeEmission"); em.name = "screen_em"; em.inputs["Strength"].default_value = 0.0
    nt.links.new(img.outputs["Color"], em.inputs["Color"])
    gl = nt.nodes.new("ShaderNodeBsdfGlossy"); gl.inputs["Roughness"].default_value = 0.08  # faint glass coat
    smudge = noise(nt, 18.0, 4.0); sm = nt.nodes.new("ShaderNodeMapRange"); sm.inputs["To Min"].default_value = 0.02; sm.inputs["To Max"].default_value = 0.07
    nt.links.new(smudge.outputs["Fac"], sm.inputs["Value"])
    mix = nt.nodes.new("ShaderNodeMixShader"); nt.links.new(sm.outputs["Result"], mix.inputs[0])
    nt.links.new(em.outputs[0], mix.inputs[1]); nt.links.new(gl.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])
M_SCREEN = mat("screen", screen)

def ceramic(nt, b):
    b.inputs["Base Color"].default_value = (0.75, 0.72, 0.66, 1); b.inputs["Roughness"].default_value = 0.35
M_CER = mat("ceramic", ceramic)
M_COVER = mat("cover", lambda nt, b: (b.inputs["Base Color"].__setattr__("default_value", (0.10, 0.11, 0.09, 1)), b.inputs["Roughness"].__setattr__("default_value", 0.75)))
M_PAPER = mat("paper", lambda nt, b: (b.inputs["Base Color"].__setattr__("default_value", (0.70, 0.67, 0.6, 1)), b.inputs["Roughness"].__setattr__("default_value", 0.9)))

def wall(nt, b):
    b.inputs["Base Color"].default_value = (0.05, 0.055, 0.065, 1); b.inputs["Roughness"].default_value = 0.85
    n = noise(nt, 25.0); bump = nt.nodes.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.15
    nt.links.new(n.outputs["Fac"], bump.inputs["Height"]); nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
M_WALL = mat("wall", wall)

def emit(name, col, strength):
    def f(nt, b):
        nt.nodes.remove(b); em = nt.nodes.new("ShaderNodeEmission")
        em.inputs["Color"].default_value = col; em.inputs["Strength"].default_value = strength
        nt.links.new(em.outputs[0], nt.nodes["Material Output"].inputs["Surface"])
    return mat(name, f)

# ---------- set ----------
box("desk", (1.9, 1.0, 0.04), (0, 0.05, -0.02), M_WOOD, bevel=0.004)
box("wall", (4.0, 0.05, 2.4), (0, 0.85, 1.0), M_WALL)
box("floor_shadow", (4.0, 3.0, 0.02), (0, 0, -0.8), M_WALL)
# window, far back left, cool night light with mullions
box("window", (0.9, 0.02, 0.9), (-0.85, 0.82, 0.75), emit("window", (0.35, 0.5, 0.85, 1), 1.6))
for x in (-0.85,): box("mullion_v", (0.03, 0.03, 0.9), (x, 0.80, 0.75), M_BEZEL)
box("mullion_h", (0.9, 0.03, 0.03), (-0.85, 0.80, 0.75), M_BEZEL)

# ---------- laptop (original design, no logo) ----------
W, D = 0.31, 0.215
base = box("base", (W, D, 0.014), (0, 0, 0.007), M_ALU, bevel=0.004)
box("deck", (W - 0.026, 0.105, 0.002), (0, 0.035, 0.0145), M_KEY, bevel=0.0008)
key = box("key", (0.0145, 0.0145, 0.0016), (-W / 2 + 0.024, -0.008, 0.0155), M_KEY, bevel=0.0012)
a1 = key.modifiers.new("ax", "ARRAY"); a1.count = 14; a1.relative_offset_displace = (1.3, 0, 0)
a2 = key.modifiers.new("ay", "ARRAY"); a2.count = 6; a2.relative_offset_displace = (0, 1.3, 0)
box("trackpad", (0.11, 0.07, 0.0006), (0, -0.068, 0.0142), mat("pad", lambda nt, b: (b.inputs["Base Color"].__setattr__("default_value", (0.04, 0.042, 0.048, 1)), b.inputs["Metallic"].__setattr__("default_value", 1.0), b.inputs["Roughness"].__setattr__("default_value", 0.22))), bevel=0.003)
# lid hinged on the back edge, opened ~108 degrees
hinge = bpy.data.objects.new("hinge", None); s.collection.objects.link(hinge)
hinge.location = (0, D / 2, 0.012); hinge.rotation_euler = (math.radians(-18), 0, 0)
lid = box("lid", (W, 0.006, 0.205), (0, D / 2, 0.012 + 0.1025), M_ALU, bevel=0.003)
bez = box("bezel", (W - 0.006, 0.001, 0.199), (0, D / 2 - 0.0035, 0.012 + 0.1025), M_BEZEL)
scr = box("screen", (0.288, 0.0005, 0.18), (0, D / 2 - 0.0042, 0.012 + 0.1045), M_SCREEN)
# map the image onto the screen's front face: project from the front view
bpy.context.view_layer.objects.active = scr; scr.select_set(True)
for o in (lid, bez, scr):
    o.parent = hinge; o.matrix_parent_inverse = Matrix.Translation(-hinge.location)  # keep the hinge rotation, drop its offset
bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
import bmesh
bm = bmesh.from_edit_mesh(scr.data); uv = bm.loops.layers.uv.verify()
xs = [v.co.x for v in bm.verts]; zs = [v.co.z for v in bm.verts]
for f in bm.faces:
    for l in f.loops:
        l[uv].uv = ((l.vert.co.x - min(xs)) / (max(xs) - min(xs)), (l.vert.co.z - min(zs)) / (max(zs) - min(zs)))
bmesh.update_edit_mesh(scr.data); bpy.ops.object.mode_set(mode="OBJECT")

# ---------- props ----------
bpy.ops.mesh.primitive_cylinder_add(radius=0.04, depth=0.095, location=(0.30, -0.05, 0.0475)); mug = bpy.context.object
mug.data.materials.append(M_CER); bpy.ops.object.shade_smooth(); mug.modifiers.new("b", "BEVEL").width = 0.003
bpy.ops.mesh.primitive_torus_add(major_radius=0.025, minor_radius=0.006, location=(0.345, -0.05, 0.05), rotation=(math.radians(90), 0, 0))
bpy.context.object.data.materials.append(M_CER); bpy.ops.object.shade_smooth()
nb = box("notebook", (0.15, 0.21, 0.012), (-0.33, -0.06, 0.006), M_COVER, bevel=0.002, rot=(0, 0, math.radians(12)))
box("pages", (0.145, 0.205, 0.008), (-0.33, -0.06, 0.006), M_PAPER, rot=(0, 0, math.radians(12)))
bpy.ops.mesh.primitive_cylinder_add(radius=0.0045, depth=0.14, location=(-0.30, -0.08, 0.017), rotation=(0, math.radians(90), math.radians(30)))
bpy.context.object.data.materials.append(M_ALU)

# desk lamp, back right: shade + warm bulb, mostly out of frame and out of focus
bpy.ops.mesh.primitive_cone_add(radius1=0.09, radius2=0.03, depth=0.1, location=(0.62, 0.45, 0.42), rotation=(math.radians(200), 0, math.radians(-20)))
bpy.context.object.data.materials.append(M_KEY)
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.025, location=(0.62, 0.45, 0.39))
bpy.context.object.data.materials.append(emit("bulb", (1.0, 0.62, 0.3, 1), 30.0))

# ---------- lights ----------
def light(name, kind, loc, energy, color, size=0.2, rot=(0, 0, 0), spot=None):
    d = bpy.data.lights.new(name, kind); d.energy = energy; d.color = color
    if kind == "AREA": d.size = size
    if kind == "SPOT": d.spot_size = math.radians(spot or 60); d.spot_blend = 0.6; d.shadow_soft_size = size
    if kind == "POINT": d.shadow_soft_size = size
    o = bpy.data.objects.new(name, d); o.location = loc; o.rotation_euler = rot; s.collection.objects.link(o); return o
light("lamp_key", "SPOT", (0.6, 0.42, 0.40), 60, (1.0, 0.66, 0.38), 0.05, rot=(math.radians(55), 0, math.radians(125)), spot=75)
light("window_fill", "AREA", (-0.9, 0.6, 0.7), 8, (0.55, 0.7, 1.0), 0.9, rot=(math.radians(70), 0, math.radians(-130)))
light("rim", "AREA", (-0.35, 0.55, 0.35), 4, (0.6, 0.75, 1.0), 0.3, rot=(math.radians(-70), 0, math.radians(-160)))

# haze: thin volume around the set so the lamp reads as air
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.2, 0.6)); hz = bpy.context.object; hz.scale = (3.0, 1.6, 1.4); hz.name = "haze"
def haze(nt, b):
    nt.nodes.remove(b); v = nt.nodes.new("ShaderNodeVolumePrincipled"); v.inputs["Density"].default_value = float(opt.get("haze", 0.0))
    nt.links.new(v.outputs[0], nt.nodes["Material Output"].inputs["Volume"])
hz.data.materials.append(mat("haze", haze))

# ---------- camera ----------
focus = bpy.data.objects.new("focus", None); s.collection.objects.link(focus)
pivot = bpy.data.objects.new("pivot", None); s.collection.objects.link(pivot); pivot.location = (0, 0.06, 0.09)
cam_d = bpy.data.cameras.new("cam"); cam_d.lens = 50; cam_d.dof.use_dof = True; cam_d.dof.aperture_fstop = 2.8; cam_d.dof.focus_object = focus
cam = bpy.data.objects.new("cam", cam_d); s.collection.objects.link(cam); s.camera = cam
cam.parent = pivot
track = cam.constraints.new("TRACK_TO"); tgt = bpy.data.objects.new("aim", None); s.collection.objects.link(tgt); tgt.location = (0, 0.10, 0.095)
track.target = tgt; track.track_axis = "TRACK_NEGATIVE_Z"; track.up_axis = "UP_Y"
def key_at(o, f, **kv):
    for k, v in kv.items(): setattr(o, k, v); o.keyframe_insert(data_path=k, frame=f)
# arc ~15 degrees left -> right around the laptop, push in from 1.05 m to 0.62 m, slight rise
key_at(pivot, 1, rotation_euler=(0, 0, math.radians(-24))); key_at(pivot, 180, rotation_euler=(0, 0, math.radians(-9)))
key_at(cam, 1, location=(0, -1.05, 0.30)); key_at(cam, 180, location=(0, -0.62, 0.16))
# focus racks from the front of the keyboard to the screen by 2 s
# screen centre after the lid tilt (hinge at y=D/2, z=0.012, lid leaned back 18 degrees)
sc = (0, D / 2 + math.sin(math.radians(18)) * 0.1045, 0.012 + math.cos(math.radians(18)) * 0.1045)
key_at(focus, 1, location=(0, -0.07, 0.015)); key_at(focus, 60, location=sc); key_at(focus, 180, location=sc)
# screen wakes from black over the first 12 frames
em = M_SCREEN.node_tree.nodes["screen_em"].inputs["Strength"]
em.default_value = 0.0; em.keyframe_insert("default_value", frame=1); em.default_value = 0.95; em.keyframe_insert("default_value", frame=13)

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "laptop.blend"))
if "still" in opt:
    s.frame_set(int(opt["still"])); s.render.filepath = opt.get("out", os.path.join(HERE, "stills", f"still_{opt['still']}.png"))
    bpy.ops.render.render(write_still=True); print("WROTE", s.render.filepath)
