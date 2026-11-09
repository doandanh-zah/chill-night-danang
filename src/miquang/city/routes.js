// Exact polyline compaction, never line-of-sight/RDP shortcuts. Keep every
// direction change (including U turns), stable point IDs and bounded edges.
export function compactRoadSamples(points,maxEdge=64) {
  const out=[points[0]];
  for(let i=1;i<points.length;i++){
    const a=out.at(-1),b=points[i],c=points[i+1];
    const ux=b.x-a.x,uz=b.z-a.z,vx=c?c.x-b.x:0,vz=c?c.z-b.z:0;
    if(!c||ux*vz-uz*vx!==0||ux*vx+uz*vz<=0||Math.hypot(c.x-a.x,c.z-a.z)>maxEdge)out.push(b);
  }
  return out;
}

// The 4m four-neighbour grid makes diagonal roads into tiny right-angle stairs.
// A replacement span is allowed only within 8m of the original samples AND
// when the caller independently sweeps the full rider on asphalt. Subdivide
// failed spans, retaining the collision-safe original edge as the base case.
export function smoothRoadSamples(points,canTraverse,maxEdge=64,tolerance=8) {
  const visit=(a,b)=>{
    if(b===a+1)return[points[a],points[b]];
    const p=points[a],q=points[b],dx=q.x-p.x,dz=q.z-p.z,len2=dx*dx+dz*dz;
    let far=a+1,max=-1;
    for(let i=a+1;i<b;i++){
      const v=points[i],t=len2?Math.max(0,Math.min(1,((v.x-p.x)*dx+(v.z-p.z)*dz)/len2)):0;
      const d=Math.hypot(v.x-p.x-dx*t,v.z-p.z-dz*t);
      if(d>max){max=d;far=i;}
    }
    if(Math.sqrt(len2)<=maxEdge&&max<=tolerance&&canTraverse(p,q))return[p,q];
    if(max<=tolerance)far=Math.floor((a+b)/2);
    return[...visit(a,far).slice(0,-1),...visit(far,b)];
  };
  return visit(0,points.length-1);
}
