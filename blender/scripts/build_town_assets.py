"""
ABHIRAM.EXE - open-world town asset library (Green Valley farm, Pine Ridge village, Harbour Town).
Run:  blender.exe -b --factory-startup --python build_town_assets.py -- <newgame folder>
Same pipeline and material-name contract as build_city_assets.py, plus the town materials:
WOOD WOOD_RED WOOD_DARK ROOF ROOF_METAL WHITEWASH STONE HAY PAINT_WHITE PAINT_RED PAINT_BLUE PAINT_YELLOW PAINT_GREEN
Saves blender/source/open_world_assets.blend and one GLB per asset in assets/models/town/.
"""
import bpy, bmesh, math, os, random, sys
from mathutils import Vector

ROOT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else os.getcwd()
OUT = os.path.join(ROOT, 'assets', 'models', 'town'); os.makedirs(OUT, exist_ok=True)
SRC = os.path.join(ROOT, 'blender', 'source'); os.makedirs(SRC, exist_ok=True)
random.seed(5744)
bpy.ops.wm.read_factory_settings(use_empty=True)

# ---------- materials ----------
M = {}
def mat(name, color, rough=0.6, metal=0.0, emit=None, strength=0.0, alpha=1.0):
    if name in M: return M[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = strength
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        try: m.surface_render_method = 'BLENDED'
        except Exception: pass
    M[name] = m; return m

mat('FACADE', (0.32, 0.33, 0.35), 0.8)
mat('CONCRETE', (0.45, 0.44, 0.42), 0.88)
mat('METAL_DARK', (0.08, 0.09, 0.1), 0.38, 0.85)
mat('METAL_PAINT', (0.18, 0.2, 0.22), 0.45, 0.6)
mat('RUST', (0.28, 0.16, 0.09), 0.75, 0.5)
mat('GLASS', (0.05, 0.08, 0.1), 0.05, 0.2, alpha=0.45)
mat('WIN', (0.03, 0.05, 0.07), 0.08, 0.3)
mat('RUBBER', (0.02, 0.02, 0.02), 0.9)
mat('PLASTIC', (0.6, 0.6, 0.58), 0.45)
mat('BARK', (0.16, 0.11, 0.07), 0.95)
mat('LEAF', (0.1, 0.22, 0.07), 0.75)
mat('SOIL', (0.08, 0.06, 0.04), 1.0)
mat('SCREEN', (0.01, 0.01, 0.015), 0.2, 0.1, emit=(0.2, 0.6, 1.0), strength=2)
for n, c in {'EMIT_WARM': (1.0, 0.62, 0.3), 'EMIT_CYAN': (0.1, 0.85, 1.0), 'EMIT_MAGENTA': (1.0, 0.15, 0.75), 'EMIT_RED': (1.0, 0.05, 0.03),
             'EMIT_AMBER': (1.0, 0.55, 0.0), 'EMIT_GREEN': (0.1, 1.0, 0.35), 'EMIT_WHITE': (0.92, 0.95, 1.0), 'EMIT_PURPLE': (0.55, 0.2, 1.0)}.items():
    mat(n, (0.02, 0.02, 0.02), 0.3, 0, emit=c, strength=6)

# ---------- helpers ----------
parts = []
def _link(o):
    bpy.context.collection.objects.link(o) if o.name not in bpy.context.collection.objects else None
def box(sx, sy, sz, x=0, y=0, z=0, m='CONCRETE', bevel=0.0, rz=0.0, rx=0.0):
    """size in metres, z-up, origin at bottom centre"""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz + sz / 2))
    me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('p', me); bpy.context.collection.objects.link(o)
    o.location = (x, y, z); o.rotation_euler = (rx, 0, rz)
    o.data.materials.append(M[m])
    if bevel > 0:
        md = o.modifiers.new('bv', 'BEVEL'); md.width = bevel; md.segments = 2; md.limit_method = 'ANGLE'
    parts.append(o); return o
def cyl(r1, r2, h, x=0, y=0, z=0, m='METAL_DARK', seg=16, rx=0.0, ry=0.0, rz=0.0):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r1, radius2=r2, depth=h)
    for v in bm.verts: v.co.z += h / 2
    me = bpy.data.meshes.new('c'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('c', me); bpy.context.collection.objects.link(o)
    o.location = (x, y, z); o.rotation_euler = (rx, ry, rz); o.data.materials.append(M[m])
    for p in o.data.polygons: p.use_smooth = True
    parts.append(o); return o
def blob(r, x, y, z, m='LEAF', sub=3, amp=0.28, sx=1, sy=1, sz=1):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    for v in bm.verts:
        n = v.co.normalized(); k = 1 + amp * (math.sin(v.co.x * 3.1 + x) * math.cos(v.co.y * 2.7 + y) * math.sin(v.co.z * 3.3) + random.uniform(-0.35, 0.35))
        v.co = Vector((n.x * r * k * sx, n.y * r * k * sy, n.z * r * k * sz))
    me = bpy.data.meshes.new('b'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('b', me); bpy.context.collection.objects.link(o)
    o.location = (x, y, z); o.data.materials.append(M[m])
    for p in o.data.polygons: p.use_smooth = True
    parts.append(o); return o

assets = []
def finish(name, uv=2.0):
    """apply modifiers, join, cube-project UVs (consistent texel density), keep for export"""
    global parts
    col = bpy.data.collections.new(name); bpy.context.scene.collection.children.link(col)
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    for o in parts:
        for md in list(o.modifiers):
            with bpy.context.temp_override(object=o, active_object=o):
                bpy.ops.object.modifier_apply(modifier=md.name)
    with bpy.context.temp_override(active_object=parts[0], selected_editable_objects=parts, selected_objects=parts):
        bpy.ops.object.join()
    o = parts[0]; o.name = name; o.data.name = name
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=0.0005)
    bpy.ops.uv.cube_project(cube_size=uv, scale_to_bounds=False, correct_aspect=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    for c in o.users_collection: c.objects.unlink(o)
    col.objects.link(o)
    assets.append(o); parts = []; return o


for n, c, r in [('WOOD', (0.42, 0.29, 0.17), 0.8), ('WOOD_RED', (0.45, 0.08, 0.06), 0.75), ('WOOD_DARK', (0.18, 0.11, 0.06), 0.85),
                ('ROOF', (0.45, 0.16, 0.09), 0.7), ('ROOF_METAL', (0.2, 0.22, 0.24), 0.45), ('WHITEWASH', (0.86, 0.84, 0.78), 0.85),
                ('STONE', (0.42, 0.4, 0.37), 0.92), ('HAY', (0.72, 0.58, 0.25), 0.95), ('PAINT_WHITE', (0.9, 0.9, 0.88), 0.5),
                ('PAINT_RED', (0.7, 0.06, 0.05), 0.5), ('PAINT_BLUE', (0.16, 0.36, 0.62), 0.6), ('PAINT_YELLOW', (0.86, 0.68, 0.22), 0.6),
                ('PAINT_GREEN', (0.12, 0.42, 0.16), 0.45)]:
    mat(n, c, r)

def roof(w, d, h, x=0, y=0, z=0, m='ROOF', over=0.4, thick=0.18):
    """gable roof along X: w wide (X), d deep (Y), ridge height h above z"""
    W, D = w / 2 + over, d / 2 + over
    bm = bmesh.new()
    v = [bm.verts.new(p) for p in [(-W, -D, 0), (W, -D, 0), (W, 0, h), (-W, 0, h), (-W, D, 0), (W, D, 0),
                                    (-W, -D, -thick), (W, -D, -thick), (W, 0, h - thick), (-W, 0, h - thick), (-W, D, -thick), (W, D, -thick)]]
    for f in [(0, 1, 2, 3), (3, 2, 5, 4), (7, 6, 9, 8), (8, 9, 10, 11), (0, 6, 7, 1), (4, 5, 11, 10), (0, 3, 9, 6), (3, 4, 10, 9), (1, 7, 8, 2), (2, 8, 11, 5)]:
        bm.faces.new([v[i] for i in f])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('r'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('r', me); bpy.context.collection.objects.link(o)
    o.location = (x, y, z); o.data.materials.append(M[m]); parts.append(o); return o
def gable(w, d, h, x=0, y=0, z=0, m='WHITEWASH'):
    """triangular wall infill under a gable roof (both ends)"""
    for sx in (-1, 1):
        bm = bmesh.new(); a = bm.verts.new((0, -d / 2, 0)); b = bm.verts.new((0, d / 2, 0)); c = bm.verts.new((0, 0, h))
        a2 = bm.verts.new((0.2 * sx, -d / 2, 0)); b2 = bm.verts.new((0.2 * sx, d / 2, 0)); c2 = bm.verts.new((0.2 * sx, 0, h))
        for f in [(a, b, c), (c2, b2, a2), (a, a2, b2, b), (b, b2, c2, c), (c, c2, a2, a)]: bm.faces.new(f)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new('g'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('g', me); bpy.context.collection.objects.link(o)
        o.location = (x + sx * (w / 2 - 0.1), y, z); o.data.materials.append(M[m]); parts.append(o)
def windows(w, d, z, rows, m='WIN', frame='PAINT_WHITE', side_y=True, step=2.2):
    n = max(1, int(w / step))
    for r in range(rows):
        for i in range(n):
            x = -w / 2 + (i + 0.5) * w / n
            for sy in ((-1, 1) if side_y else (-1,)):
                box(0.9, 0.06, 1.1, x, sy * (d / 2 + 0.03), z + r * 2.9, m); box(1.06, 0.04, 0.08, x, sy * (d / 2 + 0.05), z + r * 2.9 - 0.06, frame)

def farmhouse():
    box(10, 8, 6, 0, 0, 0, 'WHITEWASH'); box(10.4, 8.4, 0.5, 0, 0, 0, 'STONE')
    windows(10, 8, 1.2, 2)
    box(1.3, 0.12, 2.3, 0, -4.06, 0.3, 'WOOD_DARK')
    gable(10, 8, 3.2, 0, 0, 6, 'WHITEWASH'); roof(10, 8, 3.2, 0, 0, 6, 'ROOF')
    box(0.9, 0.9, 3.4, 3, 1.6, 6.8, 'STONE')
    box(10, 2.6, 0.2, 0, -5.3, 0.4, 'WOOD'); roof(10, 2.6, 0.6, 0, -5.3, 3.0, 'ROOF', 0.1, 0.12)
    for x in (-4.6, -1.6, 1.6, 4.6): cyl(0.1, 0.1, 2.6, x, -6.4, 0.4, 'PAINT_WHITE', 8)
    finish('farmhouse', 2.0)
def barn():
    box(14, 10, 6, 0, 0, 0, 'WOOD_RED'); box(14.2, 10.2, 0.4, 0, 0, 0, 'STONE')
    gable(14, 10, 5, 0, 0, 6, 'WOOD_RED'); roof(14, 10, 5, 0, 0, 6, 'ROOF_METAL', 0.5)
    for sx in (-1, 1):
        box(0.15, 5.2, 4.6, sx * 7.06, 0, 0.4, 'WOOD_DARK')
        for a in (0.73, -0.73): box(0.12, 6.6, 0.18, sx * 7.14, 0, 2.7, 'PAINT_WHITE', rx=a)
        box(0.12, 5.4, 0.18, sx * 7.14, 0, 5.0, 'PAINT_WHITE'); box(0.12, 5.4, 0.18, sx * 7.14, 0, 0.4, 'PAINT_WHITE')
    box(1.6, 0.1, 1.4, 0, -5.06, 7.6, 'WOOD_DARK')
    finish('barn', 2.0)
def silo():
    cyl(2.6, 2.6, 13, 0, 0, 0, 'PAINT_WHITE', 20)
    for z in range(1, 13, 2): cyl(2.66, 2.66, 0.12, 0, 0, z, 'METAL_PAINT', 20)
    cyl(2.7, 0.3, 2.2, 0, 0, 13, 'ROOF_METAL', 20)
    box(0.5, 0.15, 13, 0, -2.7, 0, 'METAL_DARK')
    finish('silo', 3.0)
def windmill():
    cyl(3.0, 1.8, 13, 0, 0, 0, 'WHITEWASH', 12); cyl(2.1, 0.5, 2.6, 0, 0, 13, 'ROOF', 12)
    box(1.1, 0.12, 2.0, 0, -2.95, 0, 'WOOD_DARK'); box(0.8, 0.1, 1.0, 0, -2.4, 6.5, 'WIN', rx=0.08)
    cyl(0.25, 0.25, 1.6, 0, -1.6, 13.2, 'WOOD_DARK', 10, rx=math.pi / 2)
    finish('windmill', 2.5)
def windmill_blades():
    # rotor at the origin, blades in the XZ plane (spins around Y in Blender = -Z in glTF/three)
    cyl(0.35, 0.35, 0.5, 0, 0, -0.25, 'WOOD_DARK', 10, rx=math.pi / 2)
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4
        b = box(0.22, 0.12, 6.4, 0, -0.1, 0, 'WOOD'); b.rotation_euler = (0, a, 0)
        ox, oz = 0.85, 1.6                      # sail sits beside the arm, rotated with it about Y
        s_ = box(1.3, 0.04, 4.8, ox * math.cos(a) + oz * math.sin(a), -0.16, -ox * math.sin(a) + oz * math.cos(a), 'PAINT_WHITE'); s_.rotation_euler = (0, a, 0)
    finish('windmill_blades', 1.5)
def haybale():
    cyl(0.75, 0.75, 1.3, 0, -0.65, 0.75, 'HAY', 14, rx=math.pi / 2)
    finish('haybale', 1.0)
def fence():
    for x in (-2, 0, 2): box(0.14, 0.14, 1.25, x, 0, 0, 'WOOD')
    box(4.2, 0.08, 0.14, 0, 0, 0.5, 'WOOD'); box(4.2, 0.08, 0.14, 0, 0, 1.0, 'WOOD')
    finish('fence', 1.0)
def tractor():
    box(2.2, 1.2, 1.0, 0.6, 0, 0.9, 'PAINT_GREEN', bevel=0.05); box(1.3, 1.3, 1.5, -0.6, 0, 1.0, 'PAINT_GREEN', bevel=0.05)
    box(1.2, 1.25, 0.9, -0.6, 0, 2.5, 'GLASS'); box(1.4, 1.4, 0.1, -0.6, 0, 3.4, 'PAINT_GREEN')
    for y in (-0.85, 0.85):
        cyl(0.85, 0.85, 0.5, -0.8, y + (0.25 if y > 0 else -0.25) * 0, 0.85, 'RUBBER', 18, rx=math.pi / 2)
        cyl(0.48, 0.48, 0.35, 1.3, y, 0.48, 'RUBBER', 14, rx=math.pi / 2)
    cyl(0.08, 0.08, 1.2, 1.2, 0, 1.4, 'METAL_DARK', 8)
    finish('tractor', 1.0)
def cabin():
    for i in range(9):
        z = i * 0.34
        cyl(0.18, 0.18, 7.4, -3.7, -2.9, z + 0.18, 'WOOD', 8, ry=math.pi / 2); cyl(0.18, 0.18, 7.4, -3.7, 2.9, z + 0.18, 'WOOD', 8, ry=math.pi / 2)
        cyl(0.18, 0.18, 6.2, -3.5, -3.1, z + 0.35, 'WOOD', 8, rx=-math.pi / 2); cyl(0.18, 0.18, 6.2, 3.5, -3.1, z + 0.35, 'WOOD', 8, rx=-math.pi / 2)
    box(7.0, 5.8, 3.0, 0, 0, 0, 'WOOD_DARK')
    gable(7.0, 6.0, 2.4, 0, 0, 3.05, 'WOOD'); roof(7.0, 6.0, 2.4, 0, 0, 3.05, 'ROOF_METAL', 0.6)
    box(1.0, 1.0, 5.6, 2.4, 1.6, 0, 'STONE')
    box(1.1, 0.12, 2.1, 0, -2.95, 0.1, 'WOOD_RED'); box(1.0, 0.1, 0.9, -2.0, -2.97, 1.3, 'WIN'); box(1.0, 0.1, 0.9, 2.0, -2.97, 1.3, 'WIN')
    box(7.4, 1.8, 0.2, 0, -3.9, 0.3, 'WOOD')
    finish('cabin', 1.5)
def chapel():
    box(7, 12, 6, 0, 0, 0, 'WHITEWASH'); gable(7, 12, 3.6, 0, 0, 6, 'WHITEWASH')
    r = roof(12, 7, 3.6, 0, 0, 6, 'ROOF'); r.rotation_euler = (0, 0, math.pi / 2)
    box(3.2, 3.2, 10, 0, -7.2, 0, 'WHITEWASH'); cyl(2.3, 0.05, 5, 0, -7.2, 10, 'ROOF_METAL', 4, rz=math.pi / 4)
    for y in (-3, 0, 3): box(0.08, 0.8, 2.4, 3.54, y, 2.0, 'WIN'); box(0.08, 0.8, 2.4, -3.54, y, 2.0, 'WIN')
    box(1.6, 0.12, 2.8, 0, -8.84, 0.2, 'WOOD_DARK'); box(1.0, 0.1, 1.0, 0, -8.82, 7.6, 'EMIT_WARM')
    finish('chapel', 2.0)
def cottage(name, wall):
    box(6, 7, 3.2, 0, 0, 0, wall); box(6.2, 7.2, 0.3, 0, 0, 0, 'STONE')
    gable(6, 7, 2.6, 0, 0, 3.2, wall); roof(6, 7, 2.6, 0, 0, 3.2, 'ROOF', 0.45)
    box(1.0, 0.1, 2.1, 0, -3.55, 0.2, 'WOOD_DARK')
    for x in (-1.9, 1.9): box(0.9, 0.08, 1.0, x, -3.55, 1.3, 'WIN'); box(1.06, 0.06, 0.1, x, -3.58, 1.25, 'PAINT_WHITE')
    box(0.9, 0.08, 1.0, 0, 3.55, 1.3, 'WIN')
    box(0.7, 0.7, 2.2, 1.8, 1.8, 4.2, 'STONE')
    finish(name, 1.5)
def lighthouse():
    for i in range(6): cyl(3.0 - i * 0.18, 3.0 - (i + 1) * 0.18, 3.4, 0, 0, i * 3.4, 'PAINT_RED' if i % 2 == 0 else 'PAINT_WHITE', 20)
    cyl(2.3, 2.3, 0.3, 0, 0, 20.4, 'METAL_DARK', 20); cyl(1.4, 1.4, 2.2, 0, 0, 20.7, 'GLASS', 16); cyl(0.6, 0.6, 1.6, 0, 0, 21.0, 'EMIT_WARM', 12)
    cyl(1.6, 0.2, 1.6, 0, 0, 22.9, 'PAINT_RED', 16)
    for i in range(16):
        a = i / 16 * math.pi * 2; cyl(0.04, 0.04, 1.0, math.cos(a) * 2.2, math.sin(a) * 2.2, 20.7, 'METAL_DARK', 6)
    box(1.2, 0.12, 2.1, 0, -2.95, 0, 'WOOD_DARK')
    cyl(4.2, 4.6, 0.8, 0, 0, -0.6, 'STONE', 20)
    finish('lighthouse', 2.0)
def fishing_boat():
    prof = [(-3.2, 0.9), (2.4, 0.9), (3.6, 1.4), (3.3, 0.2), (-2.9, 0.0), (-3.3, 0.5)]
    bm = bmesh.new(); a = [bm.verts.new((x, -1.2, z)) for x, z in prof]; b = [bm.verts.new((x, 1.2, z)) for x, z in prof]
    for i in range(len(prof)):
        j = (i + 1) % len(prof); bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(a[::-1]); bm.faces.new(b); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('boat'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('boat', me); bpy.context.collection.objects.link(o)
    o.data.materials.append(M['PAINT_BLUE']); md = o.modifiers.new('bv', 'BEVEL'); md.width = 0.15; md.segments = 2; parts.append(o)
    box(6.4, 2.5, 0.1, -0.3, 0, 0.95, 'WOOD'); box(1.8, 1.8, 1.6, -1.6, 0, 1.0, 'PAINT_WHITE'); box(1.9, 1.9, 0.12, -1.6, 0, 2.6, 'PAINT_RED')
    box(0.08, 1.2, 0.6, -0.68, 0, 1.6, 'WIN'); cyl(0.07, 0.07, 3.0, 1.2, 0, 1.0, 'METAL_DARK', 8)
    finish('fishing_boat', 1.0)

farmhouse(); barn(); silo(); windmill(); windmill_blades(); haybale(); fence(); tractor(); cabin(); chapel()
cottage('cottage_blue', 'PAINT_BLUE'); cottage('cottage_yellow', 'PAINT_YELLOW'); cottage('cottage_white', 'WHITEWASH')
lighthouse(); fishing_boat()

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SRC, 'open_world_assets.blend'))
report = []
for o in assets:
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    path = os.path.join(OUT, o.name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_texcoords=True, export_normals=True, export_materials='EXPORT', export_extras=False)
    report.append(f"{o.name}: {len(o.data.polygons)} faces, {os.path.getsize(path)//1024} KB, materials={[m.name for m in o.data.materials]}")
print('\\n'.join(report))
print('TOWN_ASSETS_DONE', len(assets))
