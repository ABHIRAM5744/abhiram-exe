"""Render a review sheet of every asset: blender.exe -b <blend> --python render_contact_sheet.py -- <out.png>"""
import bpy, sys, math
from mathutils import Vector
out = sys.argv[sys.argv.index('--') + 1]
objs = [o for o in bpy.data.objects if o.type == 'MESH']
big = [o for o in objs if max(o.dimensions) > 12]; small = [o for o in objs if o not in big]
x = 0
for o in big:
    o.location = (x, 0, 0); x += max(o.dimensions.x, o.dimensions.y) + 6
x = -2
for i, o in enumerate(small):
    o.location = ((i % 12) * 4.5, -30 - (i // 12) * 6, 0)
sc = bpy.context.scene
sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items.keys() else 'BLENDER_EEVEE_NEXT'
sc.render.resolution_x, sc.render.resolution_y = 1920, 1080
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.02, 0.025, 0.04, 1); w.node_tree.nodes['Background'].inputs['Strength'].default_value = 1
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 2.5; so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so); so.rotation_euler = (0.9, 0.2, 0.7)
area = bpy.data.lights.new('fill', 'AREA'); area.energy = 60000; area.size = 60; ao = bpy.data.objects.new('fill', area); sc.collection.objects.link(ao); ao.location = (40, -60, 60); ao.rotation_euler = (0.8, 0, 0.5)
cam = bpy.data.cameras.new('cam'); cam.lens = 28; co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
co.location = (45, -95, 55); co.rotation_euler = (math.radians(62), 0, math.radians(18))
sc.render.filepath = out
bpy.ops.render.render(write_still=True)
print('RENDERED', out)
