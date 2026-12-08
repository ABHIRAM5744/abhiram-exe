import bpy
a = bpy.data.objects['Luna_Rig']
for n in ('root', 'head', 'tail_2', 'front_R_2', 'hind_R_2'):
    b = a.data.bones[n]; print('BONE', n, tuple(round(v, 3) for v in (a.matrix_world @ b.head_local)))
