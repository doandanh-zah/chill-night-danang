"""Surface-distance weights prevent detached sleeve points from following nearby dress bones.
CPU-only helper for the selected ghost. Weld position seams for the graph only; UVs stay intact.
"""
import heapq,math
from array import array
from mathutils import Vector

def assign_surface_weights(meshes,segments):
 positions=[];lookup={};ids={};adj=[]
 for o in meshes:
  local=[]
  for v in o.data.vertices:
   key=tuple(round(c*100000) for c in v.co)
   if key not in lookup:lookup[key]=len(positions);positions.append(v.co.copy());adj.append({})
   local.append(lookup[key])
  ids[o.name]=local
  for poly in o.data.polygons:
   vs=poly.vertices
   for i in range(len(vs)):
    a,b=local[vs[i]],local[vs[(i+1)%len(vs)]]
    if a!=b:
     d=(positions[a]-positions[b]).length;adj[a][b]=d;adj[b][a]=d
 components=[];seen=set()
 for i in range(len(positions)):
  if i in seen:continue
  comp=[];todo=[i];seen.add(i)
  while todo:
   q=todo.pop();comp.append(q)
   for n in adj[q]:
    if n not in seen:seen.add(n);todo.append(n)
  components.append(comp)
 def segment_distance(p,a,b):
  d=b-a;t=max(0,min(1,(p-a).dot(d)/d.length_squared));return (p-(a+t*d)).length
 names=list(segments);rigid={};retargeted=[]
 clothing=set()
 for o in meshes:
  if '28' in o.data.materials[0].name:clothing.update(ids[o.name])
 for comp in components:
  if len(comp)<=128:
   center=sum((positions[q] for q in comp),Vector())/len(comp)
   name=min(segments,key=lambda n:segment_distance(center,*segments[n]))
   # Selected-source cuff flakes can sit next to the skirt in the bind sculpture.
   # Retarget only small cloth-only islands in this narrow forearm/waist band;
   # bare hands/face and all source vertices/UVs stay untouched.
   if len(comp)<=20 and all(q in clothing for q in comp) and all(.74<=positions[q].z<=.88 and .20<=abs(positions[q].x)<=.32 for q in comp) and any(k in name for k in ['Skirt','Hips','Spine']):
    previous=name;name=('Left' if center.x>0 else 'Right')+'ForeArm'
    retargeted.append({'vertices':len(comp),'fromBone':previous,'toBone':name,'min':[min(positions[q][k] for q in comp) for k in range(3)],'max':[max(positions[q][k] for q in comp) for k in range(3)]})
   for q in comp:rigid[q]=name
 # Classify sleeves on the connected surface before selecting a bone chain.
 # A hanging sleeve can be millimetres from the skirt but is connected via the shoulder;
 # Euclidean arm/skirt competition must never label these touching surfaces.
 region_fields={}
 for region in ['Body','Left','Right']:
  dist=array('f',[math.inf])*len(positions);queue=[]
  for comp in components:
   if len(comp)<=128:continue
   for q in comp:
    x,y,z=positions[q]
    threshold=.255 if z<1.12 else .205
    seed=(abs(x)<.13 or z<.52 or z>1.50) if region=='Body' else ((x>threshold if region=='Left' else x < -threshold) and .56<z<1.46)
    if seed:dist[q]=0;heapq.heappush(queue,(0.0,q))
  while queue:
   d,q=heapq.heappop(queue)
   if d>dist[q]+1e-6:continue
   for n,length in adj[q].items():
    nd=d+length
    if nd<dist[n]-1e-6:dist[n]=nd;heapq.heappush(queue,(float(dist[n]),n))
  region_fields[region]=dist
 dense=[]
 for q,p in enumerate(positions):
  if q in rigid:name=rigid[q]
  else:
   region=min(region_fields,key=lambda r:region_fields[r][q])
   if region!='Body':candidates=[region+n for n in ['Shoulder','Arm','ForeArm','Hand']]
   elif q in clothing:candidates=['Hips','Spine','Chest','Neck','LeftSkirt','RightSkirt']
   else:candidates=['Hips','Spine','Chest','Neck','Head']+[side+n for side in ['Left','Right'] for n in ['UpLeg','Leg','Foot']]
   name=min(candidates,key=lambda n:segment_distance(p,*segments[n]))
  dense.append([1.0 if n==name else 0.0 for n in names])
 # Vectorized CPU relaxation weights short scan edges strongly, preventing large
 # influence jumps on 2-4mm edges. Solve each LOD on its own final topology.
 import numpy as np
 dense=np.asarray(dense,dtype=np.float64)
 rows=[];cols=[];spring=[]
 for q,neighbors in enumerate(adj):
  for n,length in neighbors.items():rows.append(q);cols.append(n);spring.append(1/(length+.0005)**2)
 rows=np.asarray(rows);cols=np.asarray(cols);spring=np.asarray(spring)
 totals=np.bincount(rows,weights=spring,minlength=len(positions));totals[totals==0]=1
 pinned=np.asarray(list(rigid),dtype=np.int64)
 for iteration in range(240):
  mean=np.column_stack([np.bincount(rows,weights=spring*dense[cols,k],minlength=len(positions))/totals for k in range(len(names))])
  new=.35*dense+.65*mean
  if len(pinned):new[pinned]=dense[pinned]
  dense=new
 for o in meshes:
  groups={name:o.vertex_groups.new(name=name) for name in segments}
  for v,q in zip(o.data.vertices,ids[o.name]):
   ranked=sorted(zip(dense[q],names),reverse=True)[:4];total=sum(w for w,name in ranked)
   for w,name in ranked:
    if w>1e-8:groups[name].add([v.index],w/total,'REPLACE')
 return {'method':'surface-separated sleeve/body regions, bone-chain seeds, 240 inverse-edge-length-squared harmonic smoothing passes per final LOD, 4 influences; rigid small islands','graphVertices':len(positions),'components':len(components),'smallRigidIslandVertices':len(rigid),'retargetedCuffIslands':retargeted}
