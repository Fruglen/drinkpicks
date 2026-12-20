"""Turn a brand's own bottle cutout into a real 3D bottle and render it in Blender.

Run headless:
  blender -b --factory-startup --python bottle3d.py -- \
      --cutout jameson.webp --out render.png [--height-cm 30] [--yaw 0] \
      [--size 1080x1350] [--samples 384] [--blend out.blend] [--engine CYCLES]

How it works:
  1. Reads the cutout's alpha (the background-removed brand photo).
  2. Measures the bottle's width on every row -> a profile (radius by height).
  3. Spins that profile 360 degrees into a lathe mesh, so the 3D shape matches
     the real bottle's outline exactly.
  4. Projects the brand photo onto the front of the mesh, so the real label,
     glass colour and cap are what you see.
  5. Adds glossy glass highlights and lights it on a dark bar shelf in the
     Drinkpicks colours (oxblood back wall, dark wood shelf, brass key light).
Works for round bottles. Square or flask bottles (Jack Daniel's, Hennessy)
need a box profile instead; see HOW-TO.md.
"""
import argparse
import math
import sys

import bpy
import bmesh

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--cutout", required=True)
ap.add_argument("--out", required=True)
ap.add_argument("--height-cm", type=float, default=30.0)
ap.add_argument("--yaw", type=float, default=0.0, help="turn the bottle, degrees")
ap.add_argument("--size", default="1080x1350")
ap.add_argument("--samples", type=int, default=320)
ap.add_argument("--segments", type=int, default=128)
ap.add_argument("--rows", type=int, default=450)
ap.add_argument("--engine", default="CYCLES")
ap.add_argument("--blend", default="")
ap.add_argument("--transparent", action="store_true", help="bottle only on a see-through background (for the app)")
ap.add_argument("--exposure", type=float, default=-0.6)
a = ap.parse_args(argv)

# ---------- scene reset ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------- read the cutout ----------
img = bpy.data.images.load(a.cutout)
img.colorspace_settings.name = "sRGB"
W, H = img.size
px = list(img.pixels)  # RGBA floats, bottom row first


def alpha(x, y):  # y = 0 at bottom
    return px[(y * W + x) * 4 + 3]


rows = []  # (y_from_bottom, left, right)
for y in range(H):
    l = r = None
    for x in range(W):
        if alpha(x, y) > 0.5:
            l = x
            break
    if l is None:
        continue
    for x in range(W - 1, -1, -1):
        if alpha(x, y) > 0.5:
            r = x
            break
    rows.append((y, l, r))

ys = [r[0] for r in rows]
y0, y1 = min(ys), max(ys)
centres = sorted((l + r) / 2 for _, l, r in rows)
cx = centres[len(centres) // 2]  # bottle axis in pixels
by_y = {y: (l, r) for y, l, r in rows}


def half_width(y):
    l, r = by_y.get(y, (cx, cx))
    return (r - l) / 2.0


# sample the profile and smooth it a little (cutout edges are jaggy)
n = a.rows
prof = []
for i in range(n + 1):
    y = round(y0 + (y1 - y0) * i / n)
    while y not in by_y and y < y1:
        y += 1
    prof.append((y, half_width(y)))
sm = []
for i, (y, w) in enumerate(prof):
    win = [prof[j][1] for j in range(max(0, i - 4), min(len(prof), i + 5))]
    sm.append((y, sum(win) / len(win)))  # light average removes cutout stair-steps
prof = sm

# scale: pixels -> metres, real bottle height
scale = (a.height_cm / 100.0) / (y1 - y0)

# ---------- lathe mesh with UVs from the front photo ----------
mesh = bpy.data.meshes.new("Bottle")
bm = bmesh.new()
uv = bm.loops.layers.uv.new("UVMap")
seg = a.segments
grid = []
for (y, w) in prof:
    ring = []
    z = (y - y0) * scale
    rad = w * scale
    for k in range(seg):
        phi = 2 * math.pi * k / seg
        ring.append(bm.verts.new((rad * math.sin(phi), -rad * math.cos(phi), z)))
    grid.append(ring)


def uv_for(ri, k):
    y, w = prof[ri]
    phi = 2 * math.pi * k / seg
    xp = cx + (1.0 if a.transparent else 0.985) * w * math.sin(phi)  # front projection; stay off the cutout edge halo
    return (xp / W, (y + 0.5) / H)


for ri in range(len(grid) - 1):
    for k in range(seg):
        k2 = (k + 1) % seg
        f = bm.faces.new((grid[ri][k], grid[ri][k2], grid[ri + 1][k2], grid[ri + 1][k]))
        for loop, (rr, kk) in zip(f.loops, ((ri, k), (ri, k2 if k2 else seg), (ri + 1, k2 if k2 else seg), (ri + 1, k))):
            loop[uv].uv = uv_for(rr, kk)
# caps
for ri in (0, len(grid) - 1):
    f = bm.faces.new(grid[ri] if ri else list(reversed(grid[ri])))
    yc = prof[ri][0]
    for loop in f.loops:
        loop[uv].uv = (cx / W, (yc + 0.5) / H)
bm.normal_update()
bm.to_mesh(mesh)
bm.free()
for p in mesh.polygons:
    p.use_smooth = True
bottle = bpy.data.objects.new("Bottle", mesh)
scene.collection.objects.link(bottle)
bottle.rotation_euler[2] = math.radians(a.yaw)
mod = bottle.modifiers.new("smooth", "SUBSURF")
mod.levels = mod.render_levels = 1

# ---------- materials ----------
def principled(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    return m, m.node_tree.nodes["Principled BSDF"], m.node_tree


def set_in(node, names, value):
    for nm in names:
        if nm in node.inputs:
            node.inputs[nm].default_value = value
            return


mat, bsdf, nt = principled("BrandPhoto")
tex = nt.nodes.new("ShaderNodeTexImage")
tex.image = img
tex.interpolation = "Cubic"
tex.extension = "EXTEND"
nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
set_in(bsdf, ["Roughness"], 0.16)
set_in(bsdf, ["Specular IOR Level", "Specular"], 0.6)
set_in(bsdf, ["Coat Weight", "Clearcoat"], 0.6)
set_in(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.04)
# the photo already carries its own shading; a little emission keeps the
# label colours true instead of going muddy in the low bar light
emit = nt.nodes.new("ShaderNodeEmission")
nt.links.new(tex.outputs["Color"], emit.inputs["Color"])
emit.inputs["Strength"].default_value = 0.10
add = nt.nodes.new("ShaderNodeAddShader")
out = nt.nodes["Material Output"]
nt.links.new(bsdf.outputs[0], add.inputs[0])
nt.links.new(emit.outputs[0], add.inputs[1])
nt.links.new(add.outputs[0], out.inputs["Surface"])
bottle.data.materials.append(mat)

# shelf: dark polished wood (procedural, no stock images)
shelf_m, sb, snt = principled("Shelf")
noise = snt.nodes.new("ShaderNodeTexWave")
noise.wave_type = "BANDS"
noise.inputs["Scale"].default_value = 3.0
noise.inputs["Distortion"].default_value = 6.0
ramp = snt.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].color = (0.035, 0.016, 0.012, 1)
ramp.color_ramp.elements[1].color = (0.085, 0.04, 0.026, 1)
snt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
snt.links.new(ramp.outputs["Color"], sb.inputs["Base Color"])
set_in(sb, ["Roughness"], 0.38)
set_in(sb, ["Coat Weight", "Clearcoat"], 0.15)

wall_m, wb, _ = principled("Wall")
set_in(wb, ["Base Color"], (0.016, 0.0035, 0.005, 1))  # oxblood, deep
set_in(wb, ["Roughness"], 0.85)

brass_m, bb, _ = principled("Brass")
set_in(bb, ["Base Color"], (0.56, 0.37, 0.15, 1))
set_in(bb, ["Metallic"], 1.0)
set_in(bb, ["Roughness"], 0.28)

# ---------- set: shelf, brass lip, back wall ----------
bh = a.height_cm / 100.0
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.02, -0.02))
shelf = bpy.context.object
shelf.scale = (1.4, 0.42, 0.04)
shelf.data.materials.append(shelf_m)
bpy.ops.mesh.primitive_cylinder_add(radius=0.006, depth=1.4, location=(0, -0.19, 0.001),
                                    rotation=(0, math.radians(90), 0))
bpy.context.object.data.materials.append(brass_m)
bpy.ops.mesh.primitive_plane_add(size=4, location=(0, 0.24, 1.0), rotation=(math.radians(90), 0, 0))
bpy.context.object.data.materials.append(wall_m)
wall = bpy.context.object
brass_lip = [o for o in bpy.data.objects if o.type == "MESH" and o.data.materials and o.data.materials[0] == brass_m]

# ---------- lights ----------
def area(name, loc, rot, size, power, color):
    bpy.ops.object.light_add(type="AREA", location=loc, rotation=[math.radians(r) for r in rot])
    L = bpy.context.object
    L.data.size = size
    L.data.energy = power
    L.data.color = color
    return L

area("Key", (-0.55, -0.55, bh * 1.25), (60, 0, -40), 0.35, 9, (1.0, 0.86, 0.68))      # warm brass key
# rim strips sit behind and to the side, so their highlight lands on the glass edge, not over the label text
for _n, _x, _ry, _rz in (("Strip L", -0.17, -90, -46), ("Strip R", 0.17, 90, 46)):
    _s = area(_n, (_x, 0.18, bh * 0.55), (0, _ry, _rz), 0.04, 0.0 if a.transparent else 3.0, (1.0, 0.95, 0.9))
    _s.data.shape = "RECTANGLE"
    _s.data.size_y = bh * 0.9
    _s.data.spread = math.radians(35)   # keep them off the shelf
area("Glow", (0, 0.16, bh * 0.6), (90, 0, 0), 0.6, 2.0, (0.9, 0.25, 0.28))              # oxblood halo behind
area("Fill", (0.6, -0.7, bh * 0.6), (75, 0, 40), 0.8, 0.8, (0.85, 0.85, 1.0))
w = bpy.data.worlds.new("World")
w.use_nodes = True
w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.004, 0.002, 0.002, 1)
scene.world = w

# ---------- camera ----------
bpy.ops.object.camera_add(location=(0, -1.05, bh * 0.52), rotation=(math.radians(90), 0, 0))
cam = bpy.context.object
cam.data.lens = 160  # long lens: sees the whole front label, like a packshot
cam.data.dof.use_dof = True
cam.data.dof.focus_object = bottle
cam.data.dof.aperture_fstop = 8.0
scene.camera = cam
# frame the bottle with some headroom
rx, ry = (int(v) for v in a.size.split("x"))
cam.data.sensor_fit = "VERTICAL" if ry >= rx else "HORIZONTAL"
cam.data.sensor_height = cam.data.sensor_width = 36.0
half_v = math.atan((36.0 / 2) / cam.data.lens)
if rx > ry:
    half_v = math.atan(math.tan(half_v) * ry / rx)
need_h = bh * 1.30
cam.location.y = -(need_h / 2) / math.tan(half_v)

# ---------- render ----------
r = scene.render
r.resolution_x, r.resolution_y = rx, ry
r.resolution_percentage = 100
r.engine = "CYCLES" if a.engine.upper() == "CYCLES" else "BLENDER_EEVEE"
if r.engine == "CYCLES":
    scene.cycles.device = "CPU"
    scene.cycles.samples = a.samples
    scene.cycles.use_denoising = False  # Ubuntu's Blender has no denoiser
    scene.cycles.max_bounces = 8
    scene.cycles.caustics_reflective = False
    scene.cycles.caustics_refractive = False
    scene.cycles.sample_clamp_indirect = 3.0
scene.view_settings.view_transform = "Filmic" if "Filmic" in [
    v.identifier for v in bpy.types.ColorManagedViewSettings.bl_rna.properties["view_transform"].enum_items
] else "AgX"
scene.view_settings.look = "Medium High Contrast" if scene.view_settings.view_transform == "Filmic" else "None"
scene.view_settings.exposure = a.exposure
if a.transparent:
    # The set still lights the bottle, but the camera sees only the bottle.
    for o in [shelf, wall] + brass_lip:
        o.visible_camera = False
    r.film_transparent = True
    r.image_settings.color_mode = "RGBA"
    cam.data.dof.use_dof = False
    # The app lights the bottle again in its own 3D bar, so keep the picture clean and true to the
    # brand photo: plain colour (no film look), a softer coat, a little more of the photo's own colour.
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    emit.inputs["Strength"].default_value = 0.6
    set_in(bsdf, ["Coat Weight", "Clearcoat"], 0.3)
r.image_settings.file_format = "PNG"
r.filepath = a.out
bpy.ops.render.render(write_still=True)
if a.blend:
    bpy.ops.wm.save_as_mainfile(filepath=a.blend)
print("BOTTLE3D_DONE", a.out, f"profile_rows={len(prof)}", f"axis_px={cx:.1f}", f"size_px={W}x{H}")
