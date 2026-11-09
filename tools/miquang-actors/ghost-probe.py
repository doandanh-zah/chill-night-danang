import bpy,sys,json
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=sys.argv[-1])
ms=[o for o in bpy.context.scene.objects if o.type=='MESH'];bpy.context.view_layer.update()
print('GHOSTPROBE',json.dumps([{'name':o.name,'verts':len(o.data.vertices),'mat':[m.name for m in o.data.materials],'bounds':[[min((o.matrix_world@v.co)[k] for v in o.data.vertices) for k in range(3)],[max((o.matrix_world@v.co)[k] for v in o.data.vertices) for k in range(3)]]} for o in ms]))
