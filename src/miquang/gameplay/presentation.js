// Presentation only: never used by movement, capture or life authority.
export function localGhostThreat({ghost,player,actorId,elapsed,now,hidden=false}){
 if(hidden||!player||player.connected===false||player.hidden!=null||elapsed<30||!ghost||ghost.s==='grace'||ghost.s==='rest'||[player.recoverUntil,player.protectedUntil,player.interactionSafeUntil].some(until=>until>now))return 'calm';
 const distance=Math.hypot(player.x-ghost.x,player.z-ghost.z);
 if(!Number.isFinite(distance))return 'calm';
 if(['chase','notice'].includes(ghost.s)&&ghost.t===actorId&&distance<=30)return 'chase';
 return distance<=20?'near':'calm';
}
