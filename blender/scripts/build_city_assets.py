"""
ABHIRAM.EXE - Neon District asset library.
Run:  blender.exe -b --factory-startup --python build_city_assets.py -- <newgame folder>
Builds every asset with bpy/bmesh, saves blender/source/neon_district_assets.blend
and exports one optimized GLB per asset to assets/models/city/.
Material names are a contract with the game (src/engine/materials.js):
FACADE CONCRETE METAL_DARK METAL_PAINT RUST GLASS WIN RUBBER PLASTIC BARK LEAF SOIL SCREEN EMIT_*
"""
import bpy, bmesh, math, os, random, sys
from mathutils import Vector

ROOT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else os.getcwd()
OUT = os.path.join(ROOT, 'assets', 'models', 'city'); os.makedirs(OUT, exist_ok=True)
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

# ---------- architecture ----------
def tower(name, w, d, floors, style):
    fh = 3.6; h = floors * fh
    box(w + 0.6, d + 0.6, 4.4, m='CONCRETE', bevel=0.05)                      # podium
    box(w, d, h, z=4.4, m='FACADE')                                           # core
    for f in range(floors):                                                    # ribbon windows + slab edges
        z = 4.4 + f * fh
        box(w + 0.12, d + 0.12, 0.35, z=z, m='CONCRETE')
        box(w + 0.04, d + 0.04, fh - 1.0, z=z + 0.55, m='WIN')
    step = 2.4 if style == 'fins' else 4.8                                     # vertical fins
    for axis in (0, 1):
        L = w if axis == 0 else d; Do = d if axis == 0 else w
        n = int(L // step)
        for i in range(n + 1):
            p = -L / 2 + i * (L / n)
            for s in (-1, 1):
                if axis == 0: box(0.22, 0.5, h, p, s * (Do / 2 + 0.2), 4.4, 'METAL_DARK')
                else: box(0.5, 0.22, h, s * (Do / 2 + 0.2), p, 4.4, 'METAL_DARK')
    top = 4.4 + h
    box(w + 0.3, d + 0.3, 1.1, z=top, m='CONCRETE')                            # parapet
    if style == 'crown':
        box(w * 0.7, d * 0.7, 6, z=top + 1.1, m='FACADE'); box(w * 0.72, d * 0.72, 0.35, z=top + 4.0, m='EMIT_CYAN')
        cyl(0.12, 0.05, 14, 0, 0, top + 7.1, 'METAL_DARK', 8); box(0.5, 0.5, 0.5, 0, 0, top + 21, 'EMIT_RED')
    else:
        for i in range(4):                                                     # rooftop plant
            box(2.2, 1.6, 1.3, random.uniform(-w / 3, w / 3), random.uniform(-d / 3, d / 3), top + 1.1, 'METAL_PAINT', 0.04)
        cyl(1.3, 1.3, 2.4, w / 4, d / 4, top + 2.2, 'RUST', 18); cyl(1.4, 0.1, 0.8, w / 4, d / 4, top + 4.6, 'RUST', 18)
        for (lx, ly) in ((1, 1), (-1, 1), (1, -1), (-1, -1)): box(0.12, 0.12, 1.1, w / 4 + lx * 0.9, d / 4 + ly * 0.9, top + 1.1, 'METAL_DARK')
        cyl(0.06, 0.04, 8, -w / 3, -d / 3, top + 1.1, 'METAL_DARK', 6); box(0.35, 0.35, 0.35, -w / 3, -d / 3, top + 9.1, 'EMIT_RED')
    # neon edge strips on the podium
    box(w + 0.66, 0.08, 0.08, 0, (d + 0.6) / 2, 4.3, 'EMIT_MAGENTA' if style == 'fins' else 'EMIT_CYAN')
    finish(name, 4.0)

tower('tower_fins', 16, 14, 18, 'fins')
tower('tower_crown', 12, 12, 26, 'crown')
tower('tower_block', 20, 12, 11, 'block')

def apartment():
    w, d, floors = 18, 10, 9
    box(w, d, floors * 3.2 + 1, m='FACADE')
    for f in range(1, floors):
        z = f * 3.2
        for i in range(4):
            x = -w / 2 + 2.4 + i * 4.4
            box(3.4, 1.3, 0.18, x, d / 2 + 0.6, z, 'CONCRETE')                 # balcony slab
            box(3.4, 0.05, 1.0, x, d / 2 + 1.22, z + 0.18, 'GLASS')            # balustrade
            box(2.6, 0.1, 2.3, x, d / 2 + 0.02, z + 0.25, 'WIN')               # balcony door
            if random.random() < 0.5: box(0.9, 0.6, 0.6, x + 1.2, d / 2 + 0.6, z + 0.18, 'METAL_PAINT', 0.03)  # AC
    for f in range(floors):                                                    # side windows
        for i in range(2): box(0.1, 1.6, 1.5, w / 2 + 0.02, -d / 4 + i * d / 2, f * 3.2 + 1, 'WIN')
    # fire escape on the side
    for f in range(1, floors):
        box(0.1, 4, 0.08, -w / 2 - 1.1, 0, f * 3.2, 'RUST'); box(1.1, 4, 0.06, -w / 2 - 0.55, 0, f * 3.2, 'RUST')
        box(0.05, 4, 0.9, -w / 2 - 1.1, 0, f * 3.2 + 0.06, 'RUST')
    box(w + 0.2, d + 0.2, 0.8, z=floors * 3.2 + 1, m='CONCRETE')
    finish('apartment', 4.0)
apartment()

def lab(name, accent):
    # low futuristic lab: concrete frame, glass curtain wall, cantilevered roof, roof equipment
    w, d, h = 14, 10, 7
    box(w, d, 0.5, m='CONCRETE', bevel=0.04)
    box(w - 0.6, d - 0.6, h, z=0.5, m='GLASS')
    for i in range(8):
        x = -w / 2 + 0.6 + i * (w - 1.2) / 7
        box(0.3, 0.3, h, x, d / 2 - 0.3, 0.5, 'METAL_DARK'); box(0.3, 0.3, h, x, -d / 2 + 0.3, 0.5, 'METAL_DARK')
    box(w + 3, d + 2, 0.6, 0, 0.6, h + 0.5, 'CONCRETE', 0.05)
    box(w + 3.05, 0.1, 0.12, 0, d / 2 + 1.6, h + 0.75, accent)
    box(3, 2, 1.4, -3, -1, h + 1.1, 'METAL_PAINT', 0.05); box(2, 2, 1.0, 3, -1.5, h + 1.1, 'METAL_PAINT', 0.05)
    for i in range(3): cyl(0.5, 0.5, 0.6, 3 + i * 0.0, 1.5 - i * 1.4, h + 1.1, 'METAL_DARK', 14)
    finish(name, 4.0)
lab('lab_cyan', 'EMIT_CYAN'); lab('lab_magenta', 'EMIT_MAGENTA')

def storefront():
    w = 10
    box(w, 0.4, 4, 0, 0, 0, 'FACADE')
    box(w - 1, 0.1, 3, 0, 0.25, 0.3, 'WIN')
    box(w + 0.4, 1.8, 0.12, 0, 1.0, 3.6, 'METAL_PAINT', rx=-0.18)
    box(w - 1.2, 0.06, 0.06, 0, 0.32, 3.35, 'EMIT_CYAN'); box(0.06, 0.06, 3.0, -(w - 1.2) / 2, 0.32, 0.3, 'EMIT_CYAN'); box(0.06, 0.06, 3.0, (w - 1.2) / 2, 0.32, 0.3, 'EMIT_CYAN')
    box(w * 0.8, 0.2, 1.2, 0, 0.35, 4.0, 'METAL_DARK')
    finish('storefront', 2.0)
storefront()

# ---------- street props ----------
def streetlight():
    box(0.4, 0.4, 0.5, m='METAL_DARK', bevel=0.03)
    cyl(0.09, 0.07, 7.5, 0, 0, 0.5, 'METAL_DARK', 12)
    for i in range(8):  # curved arm
        a = i / 7 * 1.2
        box(0.1, 0.28, 0.1, 0, -math.sin(a) * 1.4, 8.0 + (1 - math.cos(a)) * -0.5 + math.cos(a) * 0.3 - 0.3, 'METAL_DARK', rx=a)
    box(0.42, 1.0, 0.16, 0, -1.6, 7.55, 'METAL_DARK', 0.03); box(0.34, 0.8, 0.03, 0, -1.6, 7.52, 'EMIT_WARM')
    finish('streetlight', 1.0)
streetlight()

def traffic_signal():
    cyl(0.12, 0.1, 6, m='METAL_PAINT', seg=12); box(0.12, 4.5, 0.15, 0, -2.25, 5.7, 'METAL_PAINT')
    box(0.45, 0.4, 1.25, 0, -4.2, 4.6, 'METAL_DARK', 0.03)
    for i, e in enumerate(('EMIT_RED', 'EMIT_AMBER', 'EMIT_GREEN')):
        cyl(0.12, 0.12, 0.05, 0.24, -4.2, 5.55 - i * 0.37, e, 14, ry=math.pi / 2)
        box(0.18, 0.3, 0.05, 0.3, -4.2, 5.68 - i * 0.37, 'METAL_DARK', rx=0.4)
    box(0.3, 0.3, 0.5, 0, 0, 2.6, 'METAL_DARK', 0.02)  # pedestrian box
    finish('traffic_signal', 1.0)
traffic_signal()

def small_props():
    box(0.9, 0.45, 1.4, m='METAL_PAINT', bevel=0.03); box(0.7, 0.05, 0.25, 0, 0.23, 1.05, 'PLASTIC'); box(0.1, 0.06, 0.1, 0.3, 0.24, 1.2, 'EMIT_GREEN')
    finish('electrical_box', 1.0)
    # jersey barrier
    bm = bmesh.new(); prof = [(-0.3, 0), (0.3, 0), (0.18, 0.25), (0.1, 0.8), (-0.1, 0.8), (-0.18, 0.25)]
    vs0 = [bm.verts.new((x, -1, z)) for x, z in prof]; vs1 = [bm.verts.new((x, 1, z)) for x, z in prof]
    for i in range(len(prof)):
        j = (i + 1) % len(prof); bm.faces.new((vs0[i], vs0[j], vs1[j], vs1[i]))
    bm.faces.new(vs0[::-1]); bm.faces.new(vs1)
    me = bpy.data.meshes.new('jb'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('jb', me); bpy.context.collection.objects.link(o); o.data.materials.append(M['CONCRETE']); parts.append(o)
    box(0.62, 0.3, 0.12, 0, 0.6, 0.45, 'EMIT_AMBER'); box(0.62, 0.3, 0.12, 0, -0.6, 0.45, 'EMIT_AMBER')
    finish('barrier', 1.0)
    for x in (-0.8, 0.8): box(0.08, 0.5, 0.45, x, 0, 0, 'METAL_DARK')
    for i in range(5): box(1.9, 0.08, 0.05, 0, -0.2 + i * 0.1, 0.45, 'METAL_PAINT')
    for i in range(3): box(1.9, 0.05, 0.08, 0, -0.28, 0.55 + i * 0.12, 'METAL_PAINT')
    finish('bench', 1.0)
    cyl(0.32, 0.28, 0.95, m='METAL_PAINT', seg=20); cyl(0.34, 0.34, 0.08, 0, 0, 0.95, 'METAL_DARK', 20); box(0.25, 0.04, 0.15, 0, 0.33, 0.7, 'EMIT_GREEN')
    finish('trash_bin', 1.0)
    cyl(0.62, 0.62, 0.04, m='RUST', seg=32)
    for i in range(7): box(1.0 - abs(i - 3) * 0.12, 0.05, 0.02, 0, -0.45 + i * 0.15, 0.04, 'METAL_DARK')
    finish('manhole', 1.0)
    box(1.0, 0.5, 0.04, m='METAL_DARK')
    for i in range(9): box(0.04, 0.46, 0.02, -0.44 + i * 0.11, 0, 0.04, 'RUST')
    finish('drain', 1.0)
    # street sign
    cyl(0.04, 0.04, 3.2, m='METAL_PAINT', seg=8); box(1.4, 0.04, 0.35, 0.6, 0, 2.8, 'EMIT_CYAN'); box(1.44, 0.03, 0.39, 0.6, -0.03, 2.78, 'METAL_DARK')
    finish('street_sign', 1.0)
    # ad billboard (screen texture applied in game)
    box(0.3, 0.3, 4, m='METAL_DARK'); box(4.2, 0.25, 2.6, 0, 0, 4, 'METAL_DARK', 0.03); box(4.0, 0.05, 2.4, 0, 0.13, 4.1, 'SCREEN')
    finish('billboard', 1.0)
small_props()

# ---------- technology props ----------
def tech():
    box(0.6, 1.0, 2.0, m='METAL_DARK', bevel=0.02)
    for i in range(14):
        box(0.52, 0.04, 0.1, 0, 0.5, 0.1 + i * 0.13, 'METAL_PAINT')
        box(0.04, 0.02, 0.03, -0.2 + (i % 3) * 0.06, 0.52, 0.14 + i * 0.13, random.choice(['EMIT_GREEN', 'EMIT_CYAN', 'EMIT_AMBER']))
    finish('server_rack', 0.5)
    # holographic terminal kiosk
    cyl(0.35, 0.45, 0.25, m='METAL_DARK', seg=24); box(0.5, 0.35, 1.0, 0, 0, 0.25, 'METAL_PAINT', 0.04)
    box(0.9, 0.08, 0.6, 0, 0.05, 1.3, 'METAL_DARK', 0.02, rx=-0.45); box(0.8, 0.02, 0.5, 0, 0.1, 1.33, 'SCREEN', rx=-0.45)
    cyl(0.4, 0.4, 0.02, 0, 0, 0.26, 'EMIT_CYAN', 32)
    finish('kiosk', 0.5)
    box(0.25, 0.2, 0.02, m='METAL_DARK'); cyl(0.03, 0.03, 0.35, 0, 0, 0.02, 'METAL_DARK', 8)
    box(0.9, 0.05, 0.55, 0, 0, 0.37, 'METAL_DARK', 0.01); box(0.84, 0.01, 0.49, 0, 0.03, 0.4, 'SCREEN')
    finish('monitor', 0.5)
    box(1.6, 0.8, 0.05, 0, 0, 0.72, 'PLASTIC', 0.01)
    for x in (-0.75, 0.75): box(0.05, 0.7, 0.72, x, 0, 0, 'METAL_DARK')
    for x in (-0.4, 0.4): box(0.55, 0.04, 0.34, x, -0.2, 0.8, 'METAL_DARK'); box(0.5, 0.01, 0.29, x, -0.18, 0.83, 'SCREEN')
    finish('workstation', 0.5)
    box(0.08, 0.3, 0.08, 0, -0.15, 0, 'METAL_PAINT'); box(0.16, 0.38, 0.16, 0, -0.4, -0.12, 'PLASTIC', 0.02, rx=0.3)
    cyl(0.05, 0.05, 0.03, 0, -0.6, -0.05, 'GLASS', 12, rx=math.pi / 2 + 0.3); box(0.03, 0.03, 0.03, 0.05, -0.55, -0.0, 'EMIT_RED')
    finish('security_camera', 0.5)
    box(0.8, 0.15, 1.6, m='METAL_DARK', bevel=0.02); box(0.7, 0.02, 1.1, 0, 0.08, 0.35, 'SCREEN')
    for i in range(4): box(0.1, 0.02, 0.06, -0.25 + i * 0.17, 0.08, 0.15, random.choice(['EMIT_RED', 'EMIT_GREEN', 'EMIT_AMBER', 'EMIT_CYAN']))
    finish('control_panel', 0.5)
tech()

# ---------- vegetation ----------
def tree(name, seed):
    random.seed(seed)
    box(2.2, 2.2, 0.7, m='CONCRETE', bevel=0.05); box(2.0, 2.0, 0.05, 0, 0, 0.62, 'SOIL')
    cyl(0.14, 0.2, 3.0, 0, 0, 0.6, 'BARK', 9)
    for i in range(5):
        a = i / 5 * math.tau + random.uniform(-0.3, 0.3); l = random.uniform(1.0, 1.6)
        cyl(0.04, 0.08, l, math.cos(a) * 0.1, math.sin(a) * 0.1, 2.6 + i * 0.15, 'BARK', 6, rx=math.sin(a) * -0.7, ry=math.cos(a) * 0.7)
    for i in range(7):
        a = i / 7 * math.tau; r = 0.9 if i else 0
        blob(random.uniform(0.85, 1.2), math.cos(a) * r, math.sin(a) * r, 4.0 + random.uniform(-0.3, 0.5) + (0.6 if i == 0 else 0), 'LEAF', 3, 0.3)
    finish(name, 1.0)
tree('planter_tree_a', 1); tree('planter_tree_b', 2)
def bush():
    box(1.6, 1.0, 0.6, m='CONCRETE', bevel=0.04); box(1.45, 0.85, 0.05, 0, 0, 0.55, 'SOIL')
    for i in range(4): blob(0.45, -0.5 + i * 0.33, random.uniform(-0.1, 0.1), 0.85, 'LEAF', 2, 0.3)
    finish('planter_bush', 1.0)
bush()

# ---------- vehicle ----------
def car():
    # body built from a lofted profile then bevelled
    prof = [(-2.3, 0.35), (2.3, 0.35), (2.35, 0.75), (1.4, 0.9), (0.7, 1.35), (-1.0, 1.38), (-1.9, 0.95), (-2.35, 0.85)]
    bm = bmesh.new(); a = [bm.verts.new((x, -0.9, z)) for x, z in prof]; b = [bm.verts.new((x, 0.9, z)) for x, z in prof]
    for i in range(len(prof)):
        j = (i + 1) % len(prof); bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(a[::-1]); bm.faces.new(b)
    me = bpy.data.meshes.new('car'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('car', me); bpy.context.collection.objects.link(o)
    o.data.materials.append(M['METAL_PAINT']); md = o.modifiers.new('bv', 'BEVEL'); md.width = 0.12; md.segments = 3; parts.append(o)
    box(1.55, 1.84, 0.42, -0.2, 0, 0.92, 'GLASS')
    for x in (-1.45, 1.45):
        for y in (-0.88, 0.88): cyl(0.36, 0.36, 0.26, x, y - (0.13 if y > 0 else -0.13), 0.36, 'RUBBER', 18, rx=math.pi / 2)
    box(0.05, 0.5, 0.12, 2.36, 0.55, 0.62, 'EMIT_WHITE'); box(0.05, 0.5, 0.12, 2.36, -0.55, 0.62, 'EMIT_WHITE')
    box(0.05, 1.6, 0.08, -2.36, 0, 0.72, 'EMIT_RED')
    finish('car', 1.0)
car()

# ---------- save + export ----------
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SRC, 'neon_district_assets.blend'))
report = []
for o in assets:
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    path = os.path.join(OUT, o.name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_texcoords=True, export_normals=True, export_materials='EXPORT', export_extras=False)
    report.append(f"{o.name}: {len(o.data.polygons)} faces, {os.path.getsize(path)//1024} KB, materials={[m.name for m in o.data.materials]}")
print('\n'.join(report))
print('ASSETS_DONE', len(assets))
