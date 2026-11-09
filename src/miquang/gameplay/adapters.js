// Integration mappings preserve every S01 ID. No guessed world coordinates.
export function economyAnchors(anchors, streetModule) {
 const vendorId=streetModule?.VENDOR_ID, p=anchors.vendorRoute?.[0];
 if(!vendorId||!p||!Number.isFinite(p.x)||!Number.isFinite(p.z))throw Error('Vendor route/API unavailable');
 const kinds={water:'drinks',cookware:'kitchen',fuel:'kitchen'};
 return {...anchors,shops:[...anchors.shops.map(s=>({...s,kind:kinds[s.kind]??s.kind})),{id:vendorId,kind:'vendor',x:p.x,z:p.z}]};
}
export function collisionAuthority(level,anchors){
 const canMove=(a,b,{radius=.4,halfLength=0,yawFrom=0,yawTo=0}={})=>{
  if(![a?.x,a?.z,b?.x,b?.z,radius,halfLength,yawFrom,yawTo].every(Number.isFinite))return false;
  const n=Math.max(1,Math.ceil((Math.hypot(b.x-a.x,b.z-a.z)+Math.abs(yawTo-yawFrom)*halfLength)/.2));
  for(let i=0;i<=n;i++)for(const offset of halfLength?[-halfLength,0,halfLength]:[0]){
   const f=i/n,yaw=yawFrom+(yawTo-yawFrom)*f,p={x:a.x+(b.x-a.x)*f+Math.sin(yaw)*offset,z:a.z+(b.z-a.z)*f+Math.cos(yaw)*offset};
   if(p.x<radius||p.z<radius||p.x>level.size.x-radius||p.z>level.size.z-radius||level.solidAt?.(p.x,p.z))return false;
   const q={...p};level.collide(q,radius);if(Math.hypot(p.x-q.x,p.z-q.z)>.025)return false;
  }return true;
 };
 return{canMove,lineOfSight:(a,b)=>level.los(a.x,a.z,b.x,b.z),escapeFor:(actor,route)=>{
  const segmentDistance=(p,a,b)=>{const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t);};
  const sites=[];
  // Search only swept-collision-reachable, off-lane local escape positions.
  for(let radius=3;radius<=7;radius++)for(let i=0;i<16;i++){const a=i*Math.PI/8,p={x:actor.x+Math.cos(a)*radius,z:actor.z+Math.sin(a)*radius};if(route.slice(1).every((b,j)=>segmentDistance(p,route[j],b)>2.8)&&canMove(actor,p,{radius:.4}))sites.push(p);} 
  return sites[0]?{...sites[0],reachable:true}:null;
 }};
}
