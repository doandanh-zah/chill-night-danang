"""Selected ghost static sculpture -> metre-scale skinned runtime derivative.
CPU only; Blender 4.5.7; no source file is modified.
Usage: Blender -b --threads 2 --python build-ghost.py -- SOURCE OUTPUT
"""
import bpy,sys,math,json,pathlib
from mathutils import Vector,Quaternion
src,out=sys.argv[sys.argv.index('--')+1:];out=pathlib.Path(out);out.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=src)
scene=bpy.context.scene;scene.render.fps=24;ms=[o for o in scene.objects if o.type=='MESH'];bpy.context.view_layer.update()
ps=[o.matrix_world@v.co for o in ms for v in o.data.vertices];lo=Vector([min(p[k] for p in ps) for k in range(3)]);hi=Vector([max(p[k] for p in ps) for k in range(3)])
scale=1.85/(hi.z-lo.z);center=Vector(((hi.x+lo.x)*.5,(hi.y+lo.y)*.5,lo.z))
for o in ms:
 mat=o.matrix_world.copy();o.parent=None
 for v in o.data.vertices:v.co=(mat@v.co-center)*scale
 o.matrix_world.identity()
for o in list(scene.objects):
 if o not in ms:bpy.data.objects.remove(o,do_unlink=True)
for im in bpy.data.images:
 if im.size[0]>1024:im.scale(1024,1024)
for m in bpy.data.materials:
 if not m.use_nodes:continue
 bs=m.node_tree.nodes.get('Principled BSDF')
 if bs:
  for l in list(m.node_tree.links):
   if l.to_node==bs and l.to_socket==bs.inputs['Alpha']:m.node_tree.links.remove(l)
  bs.inputs['Alpha'].default_value=1;bs.inputs['Metallic'].default_value=0;bs.inputs['Roughness'].default_value=.91
# Bind skeleton matches the source's relaxed pose, not a T-pose assumption.
def V(x,y,z):return Vector((x,y,z))
spec=[('Hips',V(0,0,.92),V(0,0,1.08),None),('Spine',V(0,0,1.08),V(0,0,1.28),'Hips'),('Chest',V(0,0,1.28),V(0,0,1.48),'Spine'),('Neck',V(0,0,1.48),V(0,-.012,1.59),'Chest'),('Head',V(0,-.012,1.59),V(0,-.015,1.83),'Neck')]
for side,s in [('Left',1),('Right',-1)]:
 spec.extend([(side+'Shoulder',V(0,0,1.43),V(s*.21,0,1.43),'Chest'),(side+'Arm',V(s*.21,0,1.43),V(s*.28,-.015,1.10),side+'Shoulder'),(side+'ForeArm',V(s*.28,-.015,1.10),V(s*.30,-.022,.76),side+'Arm'),(side+'Hand',V(s*.30,-.022,.76),V(s*.30,-.035,.62),side+'ForeArm'),(side+'UpLeg',V(s*.105,0,.93),V(s*.10,0,.50),'Hips'),(side+'Leg',V(s*.10,0,.50),V(s*.10,0,.10),side+'UpLeg'),(side+'Foot',V(s*.10,0,.10),V(s*.10,-.10,.045),side+'Leg'),(side+'Skirt',V(s*.13,0,.91),V(s*.14,0,.48),'Hips')])
adata=bpy.data.armatures.new('SelectedGhostRig');arm=bpy.data.objects.new('SelectedGhostRig',adata);scene.collection.objects.link(arm);bpy.context.view_layer.objects.active=arm;arm.select_set(True);bpy.ops.object.mode_set(mode='EDIT')
for name,a,b,parent in spec:
 bone=adata.edit_bones.new(name);bone.head=a;bone.tail=b
 if parent:bone.parent=adata.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
# Reduce the source once, then solve skinning on its actual connected surfaces.
# Euclidean hard arm/dress partitions produced sleeve fans; surface distance avoids that shortcut.
for o in ms:
 bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
 mod=o.modifiers.new('Source to high LOD','DECIMATE');mod.ratio=.14;bpy.ops.object.modifier_apply(modifier=mod.name)
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent))
from skin_geodesic import assign_surface_weights
segments={n:(a,b) for n,a,b,_ in spec}
skin_report=assign_surface_weights(ms,segments)
for o in ms:
 o.parent=arm;mod=o.modifiers.new('Selected ghost deformation','ARMATURE');mod.object=arm
# Robed ghost locomotion is a restrained glide, not a human sprint inside a tight skirt.
# Only view motion changes; host pursuit/root pose and capture reach stay unchanged.
# Authored motions: clear provenance, no invented source animations.
arm.animation_data_create();samples=[]
for name,end in [('idle',48),('walk',26),('run',18),('turn',30),('chase',18),('capture',24),('death',32)]:
 act=bpy.data.actions.new(name);arm.animation_data.action=act
 for f in range(1,end+1):
  t=(f-1)/(end-1);p=math.tau*t
  for b in arm.pose.bones:
   b.rotation_mode='QUATERNION';b.rotation_quaternion=Quaternion();b.location=(0,0,0);a=0;side=1 if b.name.startswith('Left') else -1
   if name in ['walk','run','chase']:
    amp=.018 if name=='walk' else .025;v=math.sin(p)*side
    if 'UpLeg' in b.name:a=amp*v
    elif b.name.endswith('Leg'):a=-max(0,-v)*(.012 if name=='walk' else .018)
    elif b.name.endswith('Arm'):a=-(.05 if name=='walk' else .08)*v
    elif b.name.endswith('ForeArm'):a=-.04-max(0,v)*.025
    elif 'Skirt' in b.name:a=(.008 if name=='walk' else .012)*v
    if b.name=='Hips':b.location=b.bone.matrix_local.to_quaternion().inverted()@Vector((0,0,abs(math.sin(p))*(.006 if name=='walk' else .010)))
    if b.name=='Chest':a=.025 if name=='walk' else .045
   elif name=='idle':
    if b.name in ['Spine','Neck']:a=.012*math.sin(p)
    if 'Skirt' in b.name:a=.025*math.sin(p+side)
   elif name=='capture':
    reach=math.sin(math.pi*t/2)
    if b.name.endswith('Arm'):a=-1.1*reach
    elif b.name.endswith('ForeArm'):a=-.30*reach
    elif b.name in ['Spine','Chest']:a=.10*reach
   elif name=='death':
    fall=min(1,t*1.6)
    if 'UpLeg' in b.name:a=-.75*fall
    elif b.name.endswith('Leg'):a=-1.1*fall
    elif b.name in ['Spine','Chest']:a=.22*fall
    if b.name=='Hips':b.location=b.bone.matrix_local.to_quaternion().inverted()@Vector((0,0,-.42*fall))
   # Convert world sagittal axis to the bone's rest-local frame.
   if a:b.rotation_quaternion=Quaternion(b.bone.matrix_local.to_quaternion().inverted()@Vector((1,0,0)),a)
   if name=='turn' and b.name in ['Spine','Chest','Head']:b.rotation_quaternion=Quaternion(b.bone.matrix_local.to_quaternion().inverted()@Vector((0,0,1)),.13*math.sin(p))
   b.keyframe_insert('rotation_quaternion',frame=f,group=b.name)
   if b.name=='Hips':b.keyframe_insert('location',frame=f,group=b.name)
 track=arm.animation_data.nla_tracks.new();track.name=name;track.strips.new(name,1,act)
arm.animation_data.action=None
report={'source':pathlib.Path(src).name,'heightMetres':1.85,'skinJoints':len(spec),'skinWeights':skin_report,'locomotionStyle':'robed ghost glide: restrained under-robe steps; no host pursuit/root motion changes','animationProvenance':'Seven original authored in-place motions. Source was static, no supplied rig or animations. Geometric skin weights; human art review still required.','lods':[]}
for tr in arm.animation_data.nla_tracks:tr.mute=True
for tr in arm.animation_data.nla_tracks:
 tr.mute=False
 for frame in [1,int(tr.strips[0].frame_end/2),int(tr.strips[0].frame_end)]:
  scene.frame_set(frame);bpy.context.view_layer.update();deps=bpy.context.evaluated_depsgraph_get();ps=[o.matrix_world@Vector(c) for o in ms for c in o.evaluated_get(deps).bound_box]
  assert all(math.isfinite(x) for p in ps for x in p)
  samples.append({'clip':tr.name,'frame':frame,'min':[min(p[k] for p in ps) for k in range(3)],'max':[max(p[k] for p in ps) for k in range(3)]})
 tr.mute=True
for b in arm.pose.bones:b.rotation_quaternion=Quaternion();b.location=(0,0,0)
for tr in arm.animation_data.nla_tracks:tr.mute=False
for label,ratio in [('high',1.0),('low',.25)]:
 copies=[]
 for o in ms:
  dup=o.copy();dup.data=o.data.copy();scene.collection.objects.link(dup);copies.append(dup);o.hide_set(True);o.hide_render=True
  bpy.ops.object.select_all(action='DESELECT');dup.select_set(True);bpy.context.view_layer.objects.active=dup
  mod=dup.modifiers.new('Runtime reduction','DECIMATE');mod.ratio=ratio;bpy.ops.object.modifier_move_up(modifier=mod.name);bpy.ops.object.modifier_apply(modifier=mod.name)
  for p in dup.data.polygons:p.use_smooth=True
 if label=='low':
  for dup in copies:dup.vertex_groups.clear()
  low_skin_report=assign_surface_weights(copies,segments)
 bpy.ops.object.select_all(action='DESELECT');arm.select_set(True)
 for o in copies:o.select_set(True)
 path=out/('pursuer-'+label+'.glb')
 bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,export_animations=True,export_animation_mode='NLA_TRACKS',export_force_sampling=True,export_skins=True,export_image_format='AUTO',export_yup=True)
 report['lods'].append({'level':label,'triangles':sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in copies),'bytes':path.stat().st_size,'skinWeights':low_skin_report if label=='low' else skin_report})
 for dup in copies:bpy.data.objects.remove(dup,do_unlink=True)
 for o in ms:o.hide_set(False);o.hide_render=False
report['deformationSamples']=samples;(out/'build-report.json').write_text(json.dumps(report,indent=2));print('S06_GHOST_BUILD',json.dumps(report['lods']))
