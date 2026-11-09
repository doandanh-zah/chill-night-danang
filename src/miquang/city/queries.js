import { inCarriageway } from '../../street-space.js';
const point=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z);

// Host-injected collision services for S05. Functions never enter snapshots.
export function createMiquangWorldQueries(level) {
  const canMove=(from,to,{radius=.3}={})=>{
    if(!point(from)||!point(to)||!Number.isFinite(radius)||radius<.1||radius>.8)return false;
    const n=Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.z-from.z)/.25));
    if(n>16000)return false;
    for(let i=0;i<=n;i++){
      const x=from.x+(to.x-from.x)*i/n,z=from.z+(to.z-from.z)*i/n;
      if(x<radius||z<radius||x>level.size.x-radius||z>level.size.z-radius)return false;
      const p={x,z};level.collide(p,radius);
      if(Math.hypot(p.x-x,p.z-z)>.001)return false;
    }
    return true;
  };
  const lineOfSight=(a,b)=>point(a)&&point(b)&&level.los(a.x,a.z,b.x,b.z);
  const escapeFor=(actor,route)=>{
    if(!point(actor))return null;
    const points=Array.isArray(route)?route:route?.points;
    if(!Array.isArray(points)||points.length<2)return null;
    for(let r=1;r<=8;r+=.5)for(let i=0;i<24;i++){
      const p={x:actor.x+Math.cos(i*Math.PI/12)*r,z:actor.z+Math.sin(i*Math.PI/12)*r};
      if(inCarriageway(p.x,p.z,.35)||!canMove(actor,p,{radius:.3}))continue;
      return{...p,reachable:true};
    }
    return null;
  };
  return{canMove,lineOfSight,escapeFor};
}
