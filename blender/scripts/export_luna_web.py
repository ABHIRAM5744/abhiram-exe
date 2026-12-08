# Luna (the user's golden retriever, from IndianLivingWorld/SourceArt/Luna/Luna.blend) → a web-ready GLB.
# Read-only on the source: the reduced scene is saved as newgame/blender/source/luna_web.blend.
#   body 88.6k → ~9k tris, fur cards → ~3k, eyes/nose/pupils/tag decimated; rig (21 bones) + Idle/Walk/Trot kept;
#   tag recoloured blue (the user asked for a blue tag on her collar).
import bpy, sys, os
root = sys.argv[sys.argv.index('--') + 1]
TARGET = {'Luna_Body': 9000, 'Luna_FurCards': 3000}
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    t = tris(o)
    goal = TARGET.get(o.name, 260 if t > 600 else t)
    if t <= goal * 1.05: continue
    m = o.modifiers.new('web_decimate', 'DECIMATE'); m.decimate_type = 'COLLAPSE'; m.ratio = goal / t; m.use_collapse_triangulate = True
    with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o]):
        bpy.ops.object.modifier_move_to_index(modifier=m.name, index=0)
        bpy.ops.object.modifier_apply(modifier=m.name)
    print(f"[luna] {o.name}: {t} -> {tris(o)} tris")
tag = bpy.data.materials.get('Luna_Brass')
if tag and tag.node_tree:
    b = next((n for n in tag.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if b: b.inputs['Base Color'].default_value = (0.05, 0.28, 0.85, 1.0); b.inputs['Metallic'].default_value = 0.6; b.inputs['Roughness'].default_value = 0.3
    tag.name = 'Luna_BlueTag'
for m in list(bpy.data.materials):
    if m.users == 0: bpy.data.materials.remove(m)
os.makedirs(os.path.join(root, 'blender', 'source'), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(root, 'blender', 'source', 'luna_web.blend'), copy=True)
out = os.path.join(root, 'assets', 'models', 'characters', 'Luna.glb')
for o in bpy.data.objects: o.select_set(o.type in ('MESH', 'ARMATURE'))
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_animations=True,
    export_animation_mode='ACTIONS', export_force_sampling=True, export_apply=False, export_yup=True)
total = sum(tris(o) for o in bpy.data.objects if o.type == 'MESH')
print(f"[luna] total tris {total}; wrote {out} ({os.path.getsize(out)//1024} KB); actions {[a.name for a in bpy.data.actions]}")
