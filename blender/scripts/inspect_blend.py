# Read-only report of a .blend: objects, meshes (tris), armatures (bones), actions, materials, images.
import bpy, sys
print("=== OBJECTS ===")
for o in bpy.data.objects:
    extra = ""
    if o.type == 'MESH':
        me = o.data; tris = sum(len(p.vertices) - 2 for p in me.polygons)
        extra = f"tris={tris} verts={len(me.vertices)} mats={[m.name for m in me.materials if m]} mods={[m.type for m in o.modifiers]} shapekeys={len(me.shape_keys.key_blocks) if me.shape_keys else 0} vcols={len(me.color_attributes)}"
    if o.type == 'ARMATURE':
        extra = f"bones={len(o.data.bones)} names={[b.name for b in o.data.bones][:40]}"
    print(o.name, o.type, "parent=", o.parent.name if o.parent else None, "dims=", tuple(round(d, 3) for d in o.dimensions), extra)
print("=== ACTIONS ===")
for a in bpy.data.actions:
    print(a.name, "frames", tuple(a.frame_range), "users", a.users)
print("=== MATERIALS ===")
for m in bpy.data.materials:
    nodes = [n.type for n in m.node_tree.nodes] if m.use_nodes and m.node_tree else []
    print(m.name, nodes[:12])
print("=== IMAGES ===")
for i in bpy.data.images:
    print(i.name, i.size[:], i.filepath, "packed" if i.packed_file else "")
print("scene fps", bpy.context.scene.render.fps, "unit scale", bpy.context.scene.unit_settings.scale_length)
