import bpy,sys,pathlib
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=sys.argv[-1]);ms=[o for o in bpy.context.scene.objects if o.type=='MESH'];bpy.context.view_layer.update()
ps=[o.matrix_world@v.co for o in ms for v in o.data.vertices];lo=Vector([min(p[k] for p in ps) for k in range(3)]);hi=Vector([max(p[k] for p in ps) for k in range(3)])
s=['<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="700"><rect width="1000" height="700" fill="#192023"/>']
for axis,start in [(0,30),(1,525)]:
 scale=600/(hi.z-lo.z);s.append(f'<text x="{start}" y="25" fill="white">CPU geometry projection axis {axis} / up Z</text>')
 for m in ms:
  c='#e0d9c8' if m.material_slots[0].name.endswith('25') else '#b06f58'
  for i,v in enumerate(m.data.vertices):
   if i%12:continue
   p=m.matrix_world@v.co;x=start+210+(p[axis]-(hi[axis]+lo[axis])*.5)*scale;y=660-(p.z-lo.z)*scale
   s.append(f'<circle cx="{x:.2f}" cy="{y:.2f}" r="1" fill="{c}"/>')
s.append('</svg>');pathlib.Path('raw/miquang-actors/geometry.svg').write_text(''.join(s))
