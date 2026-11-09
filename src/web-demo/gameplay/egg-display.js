// Final Unity ce0e0b3 KeepBack: presentation only. The host still validates
// seeded patrol + LOS with the four-metre allowance in night1-rules.js.
export function keepBackEgg(previous,target,players,dt,collide){
 const p={x:target.x,z:target.z};let pushed=false;
 for(let pass=0;pass<2;pass++)for(const player of players){
  if(!player.alive||player.escaped)continue;
  let dx=p.x-player.x,dz=p.z-player.z,d=Math.hypot(dx,dz);
  if(d>=3.6)continue;
  if(d<.05&&previous){dx=previous.x-player.x;dz=previous.z-player.z;d=Math.hypot(dx,dz);}
  if(d<.05){dx=1;dz=0;d=1;}
  p.x=player.x+dx/d*3.6;p.z=player.z+dz/d*3.6;pushed=true;
 }
 collide?.(p,.3);
 if(!previous||Math.hypot(p.x-previous.x,p.z-previous.z)>8)return p;
 const d=Math.hypot(p.x-previous.x,p.z-previous.z),step=(pushed?5.5:1.6)*Math.max(0,dt),k=d>step?step/d:1;
 return {x:previous.x+(p.x-previous.x)*k,z:previous.z+(p.z-previous.z)*k};
}
