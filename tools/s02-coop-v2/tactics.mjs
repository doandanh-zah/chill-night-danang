import {dist} from './plan.mjs';
const point=(level,c)=>{const[x,z]=level.center(c);return{x,z};};
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
// The actual public monster pose enters memory only after this camera/LOS gate.
export function observeThreat({me,mon,elapsed,world,horizontalFov=Math.PI/2,range=40}){
 if(elapsed<30||!Number.isFinite(mon?.x)||!Number.isFinite(mon?.z)||dist(me,mon)>range||!world.lineOfSight(me,mon))return null;
 const yaw=Math.atan2(-(mon.x-me.x),-(mon.z-me.z));if(Math.abs(wrap(yaw-me.yaw))>horizontalFov/2)return null;
 return Object.freeze({x:mon.x,z:mon.z,at:elapsed,speed:Math.max(0,Math.min(4.5,Number(mon.v)||0)),source:'camera-los'});
}
export function threatRisk(p,seen,now,world){
 if(!seen||now-seen.at>20||now<seen.at)return 0;
 const age=now-seen.at,d=dist(p,seen),radius=28+Math.min(20,age*2);
 if(d>=radius)return 0;const exposed=world.lineOfSight(seen,p);
 return (exposed?50:8)*Math.pow(1-d/radius,2);
}
class Heap{
 a=[];push(cell,cost){const a=this.a;let i=a.length;a.push({cell,cost});while(i){const p=(i-1)>>1;if(a[p].cost<=cost)break;a[i]=a[p];i=p;}a[i]={cell,cost};}
 pop(){const a=this.a,first=a[0],last=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let c=i*2+1;if(c+1<a.length&&a[c+1].cost<a[c].cost)c++;if(last.cost<=a[c].cost)break;a[i]=a[c];i=c;}a[i]=last;}return first;}
}
export function createNavigator(level,world,{roadPenalty=()=>0,maxExpanded=30000}={}){
 const edges=new Map();let replans=0,lastConnections=null;
 const clear=(a,b)=>{const key=a<b?a+':'+b:b+':'+a;if(!edges.has(key))edges.set(key,world.canMove(point(level,a),point(level,b),{radius:.3}));return edges.get(key);};
 function path(from,to,{seen=null,now=0,cap=maxExpanded}={}){
  replans++;
  // A clear world-space approach may cut around a stand even when its nearest
  // grid-centre connector clips the stand. Preserve observed-threat avoidance.
  const directSamples=Math.max(1,Math.ceil(dist(from,to)/2));let directSafe=true;
  if(seen)for(let i=0;i<=directSamples;i++){const p={x:from.x+(to.x-from.x)*i/directSamples,z:from.z+(to.z-from.z)*i/directSamples};if(threatRisk(p,seen,now,world)>.5){directSafe=false;break;}}
  if(directSafe&&world.canMove(from,to,{radius:.3}))return{points:[{x:to.x,z:to.z}],expanded:0,cost:dist(from,to)};
  // Attach each real endpoint to nearby swept-clear nodes. A single nearest
  // centre can clip a shop corner even though a neighbouring approach is clear.
  const attach=p=>{const base=level.openCellAt(p.x,p.z),bx=base%level.W,bz=Math.floor(base/level.W),out=[];
   for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){const x=bx+dx,z=bz+dz;if(x<0||z<0||x>=level.W||z>=level.H)continue;const cell=z*level.W+x,node=point(level,cell);if(level.isOpen&&!level.isOpen(cell))continue;if(world.canMove(p,node,{radius:.3}))out.push({cell,node,cost:dist(p,node)});}return out;};
  const starts=attach(from),ends=attach(to),goals=new Map(ends.map(e=>[e.cell,e.cost]));lastConnections={starts:starts.length,goals:ends.length};
  if(!starts.length||!ends.length)return null;
  const heap=new Heap(),cost=new Map(),prev=new Map(),closed=new Set();
  for(const start of starts){const n=start.cost+threatRisk(start.node,seen,now,world);cost.set(start.cell,n);heap.push(start.cell,n+dist(start.node,to));}
  let expanded=0;
  while(heap.a.length&&expanded++<cap){const c=heap.pop().cell;if(closed.has(c))continue;closed.add(c);if(goals.has(c)){
    const cells=[c];while(prev.has(cells[0]))cells.unshift(prev.get(cells[0]));const route=cells.map(cell=>point(level,cell));
    if(dist(from,route[0])<.001)route.shift();route.push({x:to.x,z:to.z});
    return{points:route,expanded,cost:cost.get(c)+goals.get(c)};
   }
   for(const n of level.neighbours(c)){if(closed.has(n)||!clear(c,n))continue;const p=point(level,n),ng=cost.get(c)+dist(point(level,c),p)+threatRisk(p,seen,now,world)+roadPenalty(p);
    if(ng<(cost.get(n)??Infinity)){cost.set(n,ng);prev.set(n,c);heap.push(n,ng+dist(p,to));}}
  }
  return null;
 }
 return{path,diagnostics:()=>({replans,cachedEdges:edges.size,lastConnections}),world,level};
}
export function chooseCover({me,seen,now,navigator}){
 if(!seen||now-seen.at>12)return null;const{level,world}=navigator,initial=dist(me,seen),candidates=[];
 // Real nearby cells behind geometry, with a bounded CPU search. Crouching
 // there is ordinary player input, never a hidden/invulnerable state grant.
 for(let r=8;r<=28;r+=4)for(let i=0;i<24;i++){
  const q={x:me.x+Math.cos(i*Math.PI/12)*r,z:me.z+Math.sin(i*Math.PI/12)*r},p=point(level,level.openCellAt(q.x,q.z));
  if(dist(p,me)>32||dist(p,seen)<initial-1||world.lineOfSight(seen,p)||!world.canMove(p,p,{radius:.3}))continue;
  candidates.push({p,score:dist(p,me)-Math.min(20,dist(p,seen)-initial)});
 }
 candidates.sort((a,b)=>a.score-b.score);
 for(const {p}of candidates.slice(0,12)){const route=navigator.path(me,p,{seen:null,now,cap:6000});if(!route)continue;
  const clearance=Math.min(...route.points.map(v=>dist(v,seen)));let length=0,last=me,firstBreak=Infinity;for(const v of route.points){length+=dist(last,v);last=v;if(firstBreak===Infinity&&!world.lineOfSight(seen,v))firstBreak=length;}
  if(length<=60&&firstBreak<=35&&clearance>=Math.min(10,initial-2))return{point:p,route,seenAt:seen.at,reason:'geometry-occluded'};
 }
 return null;
}
export function drivePath({me,path,input,world,sprint=false,arrival=.8,shortcut=true}){
 while(path.length>1&&dist(me,path[0])<arrival)path.shift();
 for(let i=shortcut?Math.min(6,path.length-1):0;i>0;i--)if(world.canMove(me,path[i],{radius:.3})){path.splice(0,i);break;}
 const p=path[0];if(!p||dist(me,p)<arrival){input.keys.clear();return true;}
 const yaw=Math.atan2(-(p.x-me.x),-(p.z-me.z));input.lookDX=wrap(me.yaw-yaw);input.keys.clear();input.keys.add('KeyW');
 if(sprint&&!me.exhausted&&me.stamina>.1)input.keys.add('ShiftLeft');return false;
}
export function interceptSignalPoint(v,{front=6.5,side=.6}={}){
 return{x:v.x+Math.sin(v.yaw)*front+Math.cos(v.yaw)*side,z:v.z+Math.cos(v.yaw)*front-Math.sin(v.yaw)*side};
}
export function chooseVendorStage({vendor,anchors,me,world,inRoad,routeGeometry,routePose}){
 const route=routeGeometry(anchors.vendorRoute),choices=[];
 for(const s of route.crossings)for(const dir of [-1,1]){
  const p=routePose(route,s,dir),right={x:Math.cos(p.yaw),z:-Math.sin(p.yaw)};
  for(const side of [-1,1])for(const offset of [4,6,8,10,12]){const q={x:p.x+right.x*offset*side,z:p.z+right.z*offset*side};if(!inRoad(q.x,q.z,.5)&&world.canMove(q,q,{radius:.3}))choices.push({...q,id:'vendor-stage',type:'stage',title:'Chờ xe ở lề đường',score:dist(me,q)+dist(vendor,p)*.15});}
 }
 return choices.sort((a,b)=>a.score-b.score)[0]??null;
}

export function chooseRetreat({me,seen,now,navigator}){
 if(!seen||now-seen.at>12)return null;const{world,level}=navigator,options=[];
 for(let i=0;i<16;i++){const q={x:me.x+Math.cos(i*Math.PI/8)*20,z:me.z+Math.sin(i*Math.PI/8)*20},p=point(level,level.openCellAt(q.x,q.z));if(dist(p,seen)>dist(me,seen)+8&&world.canMove(p,p,{radius:.3}))options.push(p);}
 options.sort((a,b)=>dist(b,seen)-dist(a,seen));
 for(const p of options.slice(0,6)){const route=navigator.path(me,p,{seen:null,now,cap:6000});if(!route)continue;let length=0,last=me,min=Infinity;for(const q of route.points){length+=dist(last,q);last=q;min=Math.min(min,dist(q,seen));}if(length<=45&&min>=dist(me,seen)-2)return{point:p,route,seenAt:seen.at,reason:'early-retreat-no-cover-claim'};}
 return null;
}
export function chooseBackoff({me,seen,world}){
 const options=[];for(let i=0;i<16;i++){const p={x:me.x+Math.cos(i*Math.PI/8)*2,z:me.z+Math.sin(i*Math.PI/8)*2};if(dist(p,seen)>dist(me,seen)+1&&world.canMove(me,p,{radius:.3}))options.push(p);}
 return options.sort((a,b)=>dist(b,seen)-dist(a,seen))[0]??null;
}
