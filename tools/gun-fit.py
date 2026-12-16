# Cuts and places the gun models once (src/client/models/rifle.glb, sniper.glb), from Quaternius's Sci-Fi Essentials Kit (CC0). Needs Blender's Python module (pip install bpy, Python 3.11):
#   python tools/gun-fit.py <the kit's glTF folder>/      run from the repository's root
import bpy,sys
from mathutils import Vector
Q=sys.argv[-1]
def load(n):
    bpy.ops.object.select_all(action='DESELECT'); bpy.ops.import_scene.gltf(filepath=Q+n+'.gltf'); o=[x for x in bpy.context.selected_objects if x.type=='MESH'][0]; return o
def box(o): v=[o.matrix_world@x.co for x in o.data.vertices]; return [round(min(p[i] for p in v),3) for i in range(3)],[round(max(p[i] for p in v),3) for i in range(3)]
def sel(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
D='src/client/models/'
import os; os.makedirs(D,exist_ok=True)

from mathutils import Matrix
def put(o,s,oz,oy):
    for v in o.data.vertices: p=o.matrix_world@v.co; v.co=Vector((p.y*s,-(p.x*s+oz),p.z*s+oy))
    o.matrix_world=Matrix.Identity(4)
def join(ps,name): 
    bpy.ops.object.select_all(action='DESELECT')
    for p in ps: p.select_set(True)
    bpy.context.view_layer.objects.active=ps[0]
    if len(ps)>1: bpy.ops.object.join()
    ps[0].name=name; return ps[0]
def tris(o): return sum(len(p.vertices)-2 for p in o.data.polygons)
for g,m,out in (('Gun_Rifle','Gun_SMG_Ammo','rifle'),('Gun_Sniper','Gun_Sniper_Ammo','sniper')):
    bpy.ops.wm.read_factory_settings(use_empty=True); G=load(g); M=load(m)
    sel(G); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.mesh.separate(type='LOOSE'); bpy.ops.object.mode_set(mode='OBJECT')
    ps=list(bpy.context.selected_objects); old=None
    if out=='sniper':
        old=[p for p in ps if abs(box(p)[0][0]+.319)<.002 and abs(box(p)[0][2]+.12)<.002][0]; ps.remove(old); bpy.data.objects.remove(M); M=old
    G=join(ps,'gun'); s=.85
    if out=='rifle': put(G,s,.075,-.11); b=box(M); put(M,1,0,0); cz=b[1][2]; 
    else: put(G,s,.1,-.078); put(M,s,0,0); 
    b=box(M); c=[(b[0][k]+b[1][k])/2 for k in range(3)]; H=b[1][2]-b[0][2]; k=(.2/H,.9,.85) if out=='rifle' else (1,1,1)
    for v in M.data.vertices: v.co=Vector(((v.co.x-c[0])*k[2],(v.co.y-c[1])*k[1],(v.co.z-b[1][2])*k[0]))
    M.name='mag'; sel(G); bpy.ops.object.duplicate(); F=bpy.context.active_object; F.name='far'; d=F.modifiers.new('d','DECIMATE'); d.ratio=900/tris(F); bpy.ops.object.modifier_apply(modifier='d')
    for o in (G,F,M): o.data.materials.clear(); print(out,o.name,tris(o),box(o))
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=D+out+'.glb',export_format='GLB',export_apply=True,export_materials='NONE',export_animations=False)
print('DONE')
