"""Explorer gear for the player character (attached to the rig in-game).
blender.exe -b --factory-startup --python build_character_gear.py -- <newgame folder>"""
import bpy, bmesh, math, os, sys
from mathutils import Vector
ROOT = sys.argv[sys.argv.index('--') + 1]
OUT = os.path.join(ROOT, 'assets', 'models', 'character'); os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
M = {}
def mat(n, c, r=0.5, m=0.0, e=None, s=0):
    x = bpy.data.materials.new(n); x.use_nodes = True; b = x.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = m
    if e: b.inputs['Emission Color'].default_value = (*e, 1); b.inputs['Emission Strength'].default_value = s
    M[n] = x
mat('GEAR_FABRIC', (0.05, 0.055, 0.06), 0.85); mat('GEAR_STRAP', (0.02, 0.02, 0.022), 0.7); mat('GEAR_METAL', (0.3, 0.32, 0.35), 0.35, 0.9)
mat('EMIT_CYAN', (0.02, 0.02, 0.02), 0.3, 0, (0.1, 0.85, 1.0), 6); mat('GEAR_VISOR', (0.01, 0.02, 0.03), 0.05, 0.6, (0.05, 0.5, 0.9), 1.5)
parts = []
def rbox(sx, sy, sz, x, y, z, m, bev=0.02, seg=3):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z)); o = bpy.context.object; o.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True); o.data.materials.append(M[m])
    if bev: md = o.modifiers.new('b', 'BEVEL'); md.width = bev; md.segments = seg
    parts.append(o); return o
def finish(name):
    global parts
    for o in parts:
        bpy.context.view_layer.objects.active = o
        for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
        for p in o.data.polygons: p.use_smooth = True
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join()
    o = bpy.context.object; o.name = name
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.cube_project(cube_size=0.3); bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + '.glb'), export_format='GLB', use_selection=True, export_apply=True)
    print(name, len(o.data.polygons), 'faces'); parts = []
    return o
# backpack (z up, origin = contact point on the back, pack extends along -y)
rbox(0.32, 0.16, 0.42, 0, -0.08, 0, 'GEAR_FABRIC', 0.04)
rbox(0.26, 0.06, 0.2, 0, -0.18, -0.08, 'GEAR_FABRIC', 0.025)            # front pocket
for sx in (-1, 1): rbox(0.06, 0.12, 0.26, sx * 0.19, -0.08, -0.02, 'GEAR_FABRIC', 0.02)   # side pouches
rbox(0.3, 0.02, 0.02, 0, -0.165, 0.12, 'EMIT_CYAN', 0)                   # light strip
rbox(0.04, 0.03, 0.04, 0.12, -0.17, 0.18, 'GEAR_METAL', 0.008)           # clip
for sx in (-1, 1): rbox(0.05, 0.02, 0.5, sx * 0.1, 0.01, 0.02, 'GEAR_STRAP', 0.008)      # shoulder straps
bpy.ops.mesh.primitive_cylinder_add(radius=0.012, depth=0.22, location=(0.14, -0.06, 0.3)); a = bpy.context.object; a.data.materials.append(M['GEAR_METAL']); parts.append(a)  # antenna
finish('backpack')
# visor: curved band around the eyes (origin at head centre)
bm = bmesh.new()
segs = 16
for i in range(segs + 1):
    a = math.radians(-70 + 140 * i / segs)
    for z in (-0.025, 0.025): bm.verts.new((math.sin(a) * 0.105, math.cos(a) * 0.105, z))
bm.verts.ensure_lookup_table()
for i in range(segs):
    v = bm.verts; bm.faces.new((v[i * 2], v[i * 2 + 2], v[i * 2 + 3], v[i * 2 + 1]))
me = bpy.data.meshes.new('visor'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('visor', me); bpy.context.collection.objects.link(o)
o.data.materials.append(M['GEAR_VISOR']); md = o.modifiers.new('s', 'SOLIDIFY'); md.thickness = 0.008; parts.append(o)
rbox(0.02, 0.02, 0.02, 0.1, 0.03, 0.03, 'EMIT_CYAN', 0)
finish('visor')
# utility belt (origin at hips centre)
bpy.ops.mesh.primitive_torus_add(major_radius=0.17, minor_radius=0.018, location=(0, 0, 0)); t = bpy.context.object; t.scale = (1, 0.82, 1.6); bpy.ops.object.transform_apply(scale=True); t.data.materials.append(M['GEAR_STRAP']); parts.append(t)
for a in (40, 140, 200, 320):
    r = math.radians(a); rbox(0.07, 0.04, 0.08, math.cos(r) * 0.17, math.sin(r) * 0.14, -0.02, 'GEAR_FABRIC', 0.012)
rbox(0.06, 0.02, 0.04, 0, 0.145, 0, 'GEAR_METAL', 0.008)
finish('belt')
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'blender', 'source', 'explorer_gear.blend'))
print('GEAR_DONE')
