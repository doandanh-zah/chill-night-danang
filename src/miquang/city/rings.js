// Baked clipping can leave collinear out-and-back runs (zero-width spikes).
// They occupy no interior but otherwise generate freestanding wall curtains and
// incorrectly hide a neighbour's real party wall. Preserve the measured outline
// to 4mm while dropping these redundant vertices for BOTH render and collision.
export function cleanBuildingRing(points) {
  const p=points.slice(0,-1).map(q=>[...q]);
  let changed=true;
  while(changed&&p.length>3){
    changed=false;
    for(let i=0;i<p.length;i++){
      const a=p[(i+p.length-1)%p.length],b=p[i],c=p[(i+1)%p.length];
      const dx=c[0]-a[0],dz=c[1]-a[1],len=Math.hypot(dx,dz);
      const distance=len<.004?0:Math.abs(dx*(b[1]-a[1])-dz*(b[0]-a[0]))/len;
      if(distance<=.004){p.splice(i,1);changed=true;break;}
    }
  }
  return [...p,[...p[0]]];
}

export function cleanBuilding(building) {
  const points=cleanBuildingRing(building.points);
  if(!building.frontage)return{...building,points};
  const old=building.points,i=building.frontage.edge,a=old[i],b=old[i+1]||old[0];
  const x=(a[0]+b[0])/2,z=(a[1]+b[1])/2;
  let edge=0,best=Infinity;
  for(let j=1;j<points.length;j++){
    const p=points[j-1],q=points[j],dx=q[0]-p[0],dz=q[1]-p[1],len=dx*dx+dz*dz;
    const t=len?Math.max(0,Math.min(1,((x-p[0])*dx+(z-p[1])*dz)/len)):0;
    const d=Math.hypot(x-p[0]-dx*t,z-p[1]-dz*t);
    if(d<best){best=d;edge=j-1;}
  }
  return{...building,points,frontage:{...building.frontage,edge}};
}
