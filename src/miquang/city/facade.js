// Probe both sides locally. A fixed 10cm step can jump across a clipped thin
// appendage and mistake its inward normal for the exterior. Coordinates remain
// untouched: this chooses orientation only, including for split party-wall spans.
export function exteriorWallNormal(points,a,b) {
  const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
  if(length<1e-9)return[0,0,0];
  const nx=-dz/length,nz=dx/length;
  const inside=(x,z)=>{
    let hit=false;
    for(let i=0,j=points.length-1;i<points.length;j=i++){
      const p=points[i],q=points[j];
      if((p[1]>z)!==(q[1]>z)&&x<(q[0]-p[0])*(z-p[1])/(q[1]-p[1])+p[0])hit=!hit;
    }
    return hit;
  };
  for(const epsilon of [1e-4,1e-5,1e-6,1e-7])for(const t of [.5,.25,.75]){
    const x=a[0]+dx*t,z=a[1]+dz*t,left=inside(x+nx*epsilon,z+nz*epsilon),right=inside(x-nx*epsilon,z-nz*epsilon);
    if(left!==right)return left?[-nx,0,-nz]:[nx,0,nz];
  }
  // Exact zero-width/retraced spans have no distinguishable local interior.
  // Ring winding gives a deterministic direction without moving the boundary.
  let area=0;
  for(let i=0,j=points.length-1;i<points.length;j=i++)area+=points[j][0]*points[i][1]-points[i][0]*points[j][1];
  return area>=0?[-nx,0,-nz]:[nx,0,nz];
}
