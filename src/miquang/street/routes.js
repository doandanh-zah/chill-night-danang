export const finite = n => Number.isFinite(n) && Math.abs(n) <= 100000;
export const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
export function routeGeometry(points) {
  if (!Array.isArray(points) || points.length < 2 || points.length > 512) throw new TypeError('street-route');
  const p = points.map((v,i) => ({id:String(v.id ?? i), x:Array.isArray(v)?v[0]:v.x, z:Array.isArray(v)?v[1]:v.z,crossing:v.crossing===true}));
  if (p.some(v=>!finite(v.x)||!finite(v.z))) throw new TypeError('street-coordinate');
  const lengths = [], cumulative = [0];
  for (let i=1;i<p.length;i++) { const d=distance(p[i-1],p[i]); if(d<.01||d>250)throw new TypeError('street-segment'); lengths.push(d); cumulative.push(cumulative.at(-1)+d); }
  // Navigation samples are not intersections. Simplify only for identifying
  // significant bends; motion always follows every original collision-safe point.
  const bends=new Set([0,p.length-1]);
  function simplify(a,b){let far=-1,max=2;for(let i=a+1;i<b;i++){const d=segmentDistance(p[i],p[a],p[b]);if(d>max){max=d;far=i;}}if(far>=0){bends.add(far);simplify(a,far);simplify(far,b);}}
  simplify(0,p.length-1);
  const indices=[...bends].sort((a,b)=>a-b);
  const crossings=indices.filter((idx,j)=>{if(j===0||j===indices.length-1)return true;const a=p[indices[j-1]],b=p[idx],c=p[indices[j+1]],u=Math.atan2(b.x-a.x,b.z-a.z),v=Math.atan2(c.x-b.x,c.z-b.z);return Math.abs(Math.atan2(Math.sin(v-u),Math.cos(v-u)))>.5;});
  for(let i=0;i<p.length;i++)if(p[i].crossing)crossings.push(i);
  const windows=Object.freeze([...new Set(crossings)].sort((a,b)=>a-b).map(i=>cumulative[i]));
  return Object.freeze({crossings:windows,points:Object.freeze(p.map(Object.freeze)),lengths:Object.freeze(lengths),cumulative:Object.freeze(cumulative),length:cumulative.at(-1),closed:distance(p[0],p.at(-1))<.1});
}
export function routePose(route,s,dir=1) {
  s=Math.max(0,Math.min(route.length,s));let i=route.lengths.length-1;
  for(let k=0;k<route.lengths.length;k++)if(s<=route.cumulative[k+1]){i=k;break;}
  const a=route.points[i],b=route.points[i+1],t=(s-route.cumulative[i])/route.lengths[i];
  const previous=route.crossings.findLast(v=>v<=s)??0,next=route.crossings.find(v=>v>=s)??route.length;
  return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,yaw:Math.atan2((b.x-a.x)*dir,(b.z-a.z)*dir),toCrossing:dir>0?next-s:s-previous,fromCrossing:dir>0?s-previous:next-s};
}
export function segmentDistance(p,a,b) {
  const x=b.x-a.x,z=b.z-a.z,l=x*x+z*z,t=l?Math.max(0,Math.min(1,((p.x-a.x)*x+(p.z-a.z)*z)/l)):0;
  return Math.hypot(p.x-a.x-t*x,p.z-a.z-t*z);
}
export const safely = (fn,...args) => {try{return typeof fn==='function'?fn(...args):false;}catch{return false;}};
