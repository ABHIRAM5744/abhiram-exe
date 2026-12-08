# ABHIRAM.EXE v14: realistic game cars (sedan, hatchback, SUV), mid-poly hard-surface workflow.
# Run headless:  blender -b --factory-startup --python build_cars.py -- <out_dir> <preview_dir>
# Body = lofted cross-sections (dense at the ends) -> Subdivision (applied) -> wheel arches cut with EXACT booleans.
# Cabin = lofted greenhouse (glass, painted roof) + pillars/trim. Wheels = tyre + 5-spoke rim + hub.
# Car faces +X, ground at z=0 (same contract as the old city car). Material names are the game's contract:
# METAL_PAINT, GLASS, RUBBER, EMIT_WHITE, EMIT_RED, EMIT_AMBER, CAR_CHROME, CAR_PLASTIC, CAR_PLATE.
import bpy, bmesh, math, os, sys
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else os.path.abspath('assets/models/vehicles')
PREV = argv[1] if len(argv) > 1 else OUT
os.makedirs(OUT, exist_ok=True); os.makedirs(PREV, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
COL = {'METAL_PAINT': (0.6, 0.05, 0.05, 1), 'GLASS': (0.03, 0.05, 0.06, 1), 'RUBBER': (0.02, 0.02, 0.02, 1),
       'EMIT_WHITE': (1, 1, 1, 1), 'EMIT_RED': (1, 0.05, 0.05, 1), 'EMIT_AMBER': (1, 0.55, 0.05, 1),
       'CAR_CHROME': (0.8, 0.8, 0.82, 1), 'CAR_PLASTIC': (0.035, 0.035, 0.04, 1), 'CAR_PLATE': (0.9, 0.9, 0.85, 1)}
M = {}
for k, c in COL.items():
    m = bpy.data.materials.new(k); m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF'); b.inputs['Base Color'].default_value = c
    b.inputs['Metallic'].default_value = 1.0 if k in ('CAR_CHROME',) else (0.5 if k == 'METAL_PAINT' else 0.0)
    b.inputs['Roughness'].default_value = {'CAR_CHROME': 0.12, 'GLASS': 0.05, 'METAL_PAINT': 0.35, 'RUBBER': 0.9}.get(k, 0.5)
    if k.startswith('EMIT'):
        b.inputs['Emission Color'].default_value = c; b.inputs['Emission Strength'].default_value = 3.0
    m.diffuse_color = c; M[k] = m

def interp(pts, x):
    """piecewise smoothstep interpolation through (x, v) control points sorted by x"""
    if x <= pts[0][0]: return pts[0][1]
    for (x0, v0), (x1, v1) in zip(pts, pts[1:]):
        if x <= x1:
            t = (x - x0) / (x1 - x0); t = t * t * (3 - 2 * t); return v0 + (v1 - v0) * t
    return pts[-1][1]

def loft(name, rings, mat):
    """rings: list of closed rings (lists of Vector), same vertex count; ends capped"""
    bm = bmesh.new(); vs = [[bm.verts.new(p) for p in r] for r in rings]; n = len(rings[0])
    for a, b in zip(vs, vs[1:]):
        for i in range(n):
            j = (i + 1) % n
            try: bm.faces.new((a[i], a[j], b[j], b[i]))
            except ValueError: pass
    bm.faces.new(vs[0][::-1]); bm.faces.new(vs[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o.data.materials.append(M[mat]); return o

def ring_from_half(x, half):
    """half profile from bottom-centre (y=0) round the +y side to top-centre (y=0) -> closed ring"""
    full = [Vector((x, y, z)) for y, z in half]
    mirror = [Vector((x, -y, z)) for y, z in reversed(half[1:-1])]
    return full + mirror

def apply_mods(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)

def prim(kind, mat, loc, scale=(1, 1, 1), rot=(0, 0, 0), **kw):
    if kind == 'cube': bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    elif kind == 'cyl': bpy.ops.mesh.primitive_cylinder_add(location=loc, rotation=rot, **kw)
    elif kind == 'sphere': bpy.ops.mesh.primitive_uv_sphere_add(location=loc, rotation=rot, **kw)
    o = bpy.context.active_object; o.scale = scale; bpy.ops.object.transform_apply(scale=True, rotation=True, location=False)
    o.data.materials.append(M[mat]); return o

def strut(p0, p1, t, mat, depth=None):
    p0, p1 = Vector(p0), Vector(p1); d = p1 - p0
    bpy.ops.mesh.primitive_cube_add(size=1, location=(p0 + p1) / 2)
    o = bpy.context.active_object; o.scale = (d.length, t, depth or t)
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('X', 'Z')
    bpy.ops.object.transform_apply(scale=True, rotation=True, location=False)
    bv = o.modifiers.new('bv', 'BEVEL'); bv.width = min(t, depth or t) * 0.3; bv.segments = 2; bv.limit_method = 'ANGLE'
    o.data.materials.append(M[mat]); return o

def rounded_box(mat, loc, size, bevel=0.02, segs=2):
    o = prim('cube', mat, loc, size)
    bv = o.modifiers.new('bv', 'BEVEL'); bv.width = bevel; bv.segments = segs; bv.limit_method = 'ANGLE'; bv.use_clamp_overlap = True
    return o

def build(V):
    L, W, R, CL = V['L'], V['W'], V['r'], V['clear']
    hw = W / 2; parts = []
    def body_w(x):
        d = max(0.0, abs(x) - (L / 2 - V['endR'])); f = math.sqrt(max(0.0, 1 - (d / V['endR']) ** 2))
        w = hw * max(0.62, f) if d > 0 else hw
        return w * interp([(-L / 2, 0.97), (-L / 2 + 0.9, 1.0), (L / 2 - 0.9, 1.0), (L / 2, 0.95)], x)
    # ---------- lower body ----------
    N = 38; rings = []
    for i in range(N + 1):
        t = i / N; x = -L / 2 + L * (0.5 - 0.5 * math.cos(math.pi * t))
        d = max(0.0, abs(x) - (L / 2 - V['endR'])); f = math.sqrt(max(0.0, 1 - (d / V['endR']) ** 2))
        w = hw * max(0.62, f) if d > 0 else hw
        w *= interp([(-L / 2, 0.97), (-L / 2 + 0.9, 1.0), (L / 2 - 0.9, 1.0), (L / 2, 0.95)], x)
        ztop = interp(V['top'], x)
        zb = CL + 0.13 * (1 - min(1, (L / 2 - abs(x)) / 0.55))
        zs = interp(V['sill'], x) if 'sill' in V else zb + 0.2
        half = [(0, zb - 0.02), (w * 0.82, zb), (w - 0.03, zb + 0.06), (w, zs), (w, zs + 0.18),
                (w * 1.005, (zs + ztop) / 2), (w - 0.04, ztop - 0.07), (w - 0.16, ztop - 0.005), (w * 0.45, ztop + 0.02), (0, ztop + 0.025)]
        rings.append(ring_from_half(x, half))
    body = loft('body', rings, 'METAL_PAINT')
    sub = body.modifiers.new('sub', 'SUBSURF'); sub.levels = 1; sub.render_levels = 1
    apply_mods(body)
    # wheel arches
    ax = V['axles']
    for x in ax:
        bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=R + 0.075, depth=W + 0.6, location=(x, 0, R + 0.02), rotation=(math.pi / 2, 0, 0))
        cut = bpy.context.active_object
        bo = body.modifiers.new('arch', 'BOOLEAN'); bo.operation = 'DIFFERENCE'; bo.solver = 'EXACT'; bo.object = cut
        apply_mods(body); bpy.data.objects.remove(cut, do_unlink=True)
    # lower faces (sills, bumper lips, underbody) in black plastic
    body.data.materials.clear(); body.data.materials.append(M['METAL_PAINT']); body.data.materials.append(M['CAR_PLASTIC'])
    for p in body.data.polygons: p.material_index = 0
    for p in body.data.polygons:
        c = p.center
        if p.normal.z < -0.5 or c.z < CL + 0.1:
            p.material_index = 1
    parts.append(body)
    # ---------- cabin / greenhouse ----------
    belt = V['belt']; rp = V['roof']; xs0, xs1 = rp[0][0], rp[-1][0]
    NC = 26; rings = []
    for i in range(NC + 1):
        t = i / NC; x = xs0 + (xs1 - xs0) * t
        zr = interp(rp, x); wb = hw - 0.1; wr = hw - V['tumble']
        h = max(0.04, zr - belt)
        half = [(0, belt - 0.06), (wb, belt - 0.06), (wb - 0.005, belt + 0.03), (wb - (wb - wr) * 0.45, belt + h * 0.55),
                (wr, zr - 0.06), (wr - 0.12, zr - 0.005), (wr * 0.45, zr + 0.012), (0, zr + 0.015)]
        rings.append(ring_from_half(x, half))
    cab = loft('cabin', rings, 'GLASS')
    sub = cab.modifiers.new('sub', 'SUBSURF'); sub.levels = 1; apply_mods(cab)
    cab.data.materials.append(M['METAL_PAINT'])
    rf0, rf1 = V['roofFlat']
    for p in cab.data.polygons:
        if p.normal.z > 0.82 and rf0 - 0.05 < p.center.x < rf1 + 0.05: p.material_index = 1
    parts.append(cab)
    # pillars + window trim (both sides)
    wb = hw - 0.1; wr = hw - V['tumble']; zR = interp(rp, (rf0 + rf1) / 2)
    for s in (1, -1):
        for (xa, xb) in V['pillars']:
            parts.append(strut((xa, s * (wb - 0.02), belt + 0.02), (xb, s * (wr + 0.005), zR - 0.04), 0.075, 'METAL_PAINT', 0.05))
        parts.append(strut((max(xs0 + 0.12, -L / 2 + V['endR'] + 0.05), s * (wb + 0.004), belt + 0.035), (min(xs1 - 0.12, L / 2 - V['endR'] - 0.05), s * (wb + 0.004), belt + 0.035), 0.03, 'CAR_CHROME', 0.025))
        # roof rails (SUV)
        if V.get('rails'):
            parts.append(strut((rf0 + 0.05, s * (wr - 0.1), zR + 0.04), (rf1 - 0.05, s * (wr - 0.1), zR + 0.04), 0.045, 'CAR_PLASTIC', 0.04))
        # mirrors
        mx = V['mirrorX']
        parts.append(rounded_box('METAL_PAINT', (mx, s * (hw + 0.07), belt + 0.08), (0.14, 0.16, 0.11), 0.03))
        parts.append(rounded_box('CAR_PLASTIC', (mx, s * (hw - 0.02), belt + 0.06), (0.08, 0.12, 0.05), 0.015))
        # door handles
        for dx in V['handles']:
            parts.append(rounded_box('CAR_CHROME', (dx, s * (hw + 0.006), belt - 0.08), (0.16, 0.025, 0.03), 0.008))
        # head lamps (wrapping into the side), indicators, tail lamps
        fx = L / 2 - 0.2; wf = body_w(fx); zh = interp(V['top'], fx) - 0.09
        o = prim('sphere', 'EMIT_WHITE', (fx, s * (wf - 0.24), zh), (0.15, 0.22, 0.06), segments=16, ring_count=8); parts.append(o)
        parts.append(rounded_box('CAR_PLASTIC', (fx - 0.02, s * (wf - 0.24), zh), (0.18, 0.44, 0.1), 0.03))
        parts.append(rounded_box('EMIT_AMBER', (fx - 0.35, s * (body_w(fx - 0.35) - 0.005), zh - 0.03), (0.12, 0.02, 0.035), 0.008))
        bx = -L / 2 + 0.16; wbk = body_w(bx); zt = interp(V['top'], bx) - 0.11
        parts.append(rounded_box('EMIT_RED', (bx, s * (wbk - 0.2), zt), (0.22, 0.36, 0.1), 0.03))
        # wheels: tyre + rim + spokes + hub, and the brake disc behind
        for x in ax:
            y = s * (hw - 0.16)
            ty = prim('cyl', 'RUBBER', (x, y, R), rot=(math.pi / 2, 0, 0), vertices=32, radius=R, depth=0.24)
            bv = ty.modifiers.new('bv', 'BEVEL'); bv.width = 0.05; bv.segments = 3; bv.limit_method = 'ANGLE'; parts.append(ty)
            rim = prim('cyl', 'CAR_CHROME', (x, y + s * 0.112, R), rot=(math.pi / 2, 0, 0), vertices=32, radius=R * 0.66, depth=0.02); parts.append(rim)
            parts.append(prim('cyl', 'CAR_PLASTIC', (x, y + s * 0.118, R), rot=(math.pi / 2, 0, 0), vertices=24, radius=R * 0.56, depth=0.012))
            for k in range(5):
                a = k * 2 * math.pi / 5
                p0 = Vector((x, y + s * 0.126, R)); p1 = p0 + Vector((math.cos(a), 0, math.sin(a))) * R * 0.62
                parts.append(strut(p0, p1, 0.06, 'CAR_CHROME', 0.025))
            parts.append(prim('cyl', 'CAR_CHROME', (x, y + s * 0.13, R), rot=(math.pi / 2, 0, 0), vertices=12, radius=0.06, depth=0.03))
    # rear light bar, grille, plates, exhaust, interior block (so the glass is not see-through)
    bx = -L / 2 + 0.05; zt = interp(V['top'], bx) - 0.11
    parts.append(rounded_box('EMIT_RED', (bx + 0.02, 0, zt + 0.02), (0.05, W - 0.9, 0.03), 0.01))
    fx = L / 2 - 0.06; zg = interp(V['top'], fx) - 0.25
    parts.append(rounded_box('CAR_PLASTIC', (fx, 0, zg), (0.08, W * 0.46, V['grilleH']), 0.03))
    for k in range(3): parts.append(rounded_box('CAR_CHROME', (fx + 0.035, 0, zg - V['grilleH'] / 2 + (k + 1) * V['grilleH'] / 4), (0.02, W * 0.44, 0.012), 0.004))
    parts.append(rounded_box('CAR_PLATE', (L / 2 - 0.02, 0, CL + 0.24), (0.02, 0.5, 0.12), 0.01))
    parts.append(rounded_box('CAR_PLATE', (-L / 2 + 0.02, 0, zt - 0.2), (0.02, 0.5, 0.12), 0.01))
    parts.append(prim('cyl', 'CAR_CHROME', (-L / 2 + 0.05, -hw + 0.4, CL + 0.12), rot=(0, math.pi / 2, 0), vertices=12, radius=0.04, depth=0.12))
    rf0, rf1 = V['roofFlat']
    parts.append(prim('cube', 'CAR_PLASTIC', ((rf0 + rf1) / 2, 0, belt + 0.1), (rf1 - rf0, W - 0.5, 0.24)))
    # apply, join, smooth by angle
    for o in parts: apply_mods(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active = body; bpy.ops.object.join()
    car = bpy.context.active_object; car.name = V['name']
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(34))
    return car

SEDAN = dict(name='car_sedan', L=4.65, W=1.84, r=0.335, clear=0.17, endR=0.5, axles=(1.42, -1.36), belt=0.98,
             top=[(-2.325, 0.86), (-2.1, 0.99), (-1.5, 1.0), (1.0, 0.96), (1.9, 0.86), (2.325, 0.72)],
             sill=[(-2.4, 0.36), (2.4, 0.36)],
             roof=[(-1.62, 1.0), (-0.95, 1.43), (0.1, 1.45), (0.95, 1.0)], roofFlat=(-0.9, 0.05), tumble=0.33,
             pillars=[(0.92, 0.08), (-0.38, -0.4), (-1.58, -0.88)], mirrorX=0.8, handles=(0.25, -0.75), grilleH=0.2)
HATCH = dict(name='car_hatch', L=4.05, W=1.78, r=0.32, clear=0.16, endR=0.45, axles=(1.27, -1.28), belt=0.99,
             top=[(-2.025, 0.9), (-1.9, 1.0), (0.9, 0.96), (1.65, 0.86), (2.025, 0.73)],
             sill=[(-2.1, 0.35), (2.1, 0.35)],
             roof=[(-1.98, 1.02), (-1.82, 1.42), (0.05, 1.49), (0.82, 1.0)], roofFlat=(-1.75, 0.0), tumble=0.32,
             pillars=[(0.8, 0.02), (-0.5, -0.52)], mirrorX=0.68, handles=(0.15, -0.85), grilleH=0.18)
SUV = dict(name='car_suv', L=4.75, W=1.93, r=0.38, clear=0.24, endR=0.45, axles=(1.45, -1.4), belt=1.13,
           top=[(-2.375, 1.02), (-2.2, 1.13), (1.2, 1.1), (2.0, 1.02), (2.375, 0.9)],
           sill=[(-2.4, 0.46), (2.4, 0.46)],
           roof=[(-2.32, 1.15), (-2.18, 1.74), (0.3, 1.77), (1.05, 1.14)], roofFlat=(-2.1, 0.25), tumble=0.3, rails=True,
           pillars=[(1.02, 0.28), (-0.45, -0.47), (-1.35, -1.37), (-2.3, -2.16)], mirrorX=0.92, handles=(0.3, -0.9), grilleH=0.3)

report = []
cars = [build(V) for V in (SEDAN, HATCH, SUV)]
for i, car in enumerate(cars): car.location.y = (i - 1) * 3.0
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(PREV, 'cars_v14.blend'))
for car in cars:
    y = car.location.y; car.location.y = 0
    bpy.ops.object.select_all(action='DESELECT'); car.select_set(True); bpy.context.view_layer.objects.active = car
    path = os.path.join(OUT, car.name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_texcoords=True, export_normals=True, export_materials='EXPORT', export_extras=False)
    tris = sum(len(p.vertices) - 2 for p in car.data.polygons)
    report.append(f"{car.name}: {tris} tris, {os.path.getsize(path)//1024} KB, dims {tuple(round(v, 2) for v in car.dimensions)}, mats {[m.name if m else None for m in car.data.materials]}")
    car.location.y = y
# preview render: workbench, material colours, 3/4 front + 3/4 rear
sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
sc.display.shading.show_cavity = True; sc.display.shading.show_shadows = True
sc.render.resolution_x, sc.render.resolution_y = 1600, 900; sc.render.film_transparent = False
bpy.ops.mesh.primitive_plane_add(size=40); bpy.context.active_object.data.materials.append(M['CAR_PLATE'])
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 50
for tag, pos, ortho in (('front', (8.5, -9.5, 4.2), 0), ('rear', (-8.5, -9.5, 4.2), 0), ('side', (0, -20, 0.8), 6.0), ('top', (0, 0, 20), 10.5)):
    cam.data.type = 'ORTHO' if ortho else 'PERSP'
    if ortho: cam.data.ortho_scale = ortho
    cam.location = pos; d = Vector((0, 0 if tag != 'side' else 0, 0.7 if tag != 'top' else 0)) - cam.location
    if tag == 'side': d = Vector((0, 1, 0))
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    if tag == 'side':
        for c in cars: c.hide_render = c.name != 'car_sedan'
    else:
        for c in cars: c.hide_render = False
    sc.render.filepath = os.path.join(PREV, f'cars_{tag}.png'); bpy.ops.render.render(write_still=True)
print('\n'.join(report)); print('CARS_DONE')
