export const PUBLIC_CAMERA_PLAN=Object.freeze({
 site:'https://chillnight-miquang-preview-20261110.onrender.com',source:'8dfeb0476515f70495fa73d6bd892683ee763293',
 viewport:{width:1000,height:700},attempts:1,contexts:1,videoMs:20000,inputTickMs:40,
 wallMs:90000,scenarioMs:72000,httpBytes:32*1024*1024,stopHttpBytes:28*1024*1024,
 mic:false,uiOnly:true,localServer:false,
});
export function requirePublicCameraGrant(env){if(env.S01_PUBLIC_GPU_GRANT!==PUBLIC_CAMERA_PLAN.source||env.S03_GPU_RELEASED!=='yes')throw Error('public-camera-root-grant-and-S03-release-required');}
export function cameraMouseX(ms){
 const knots=[[0,500],[2000,500],[6000,150],[10000,850],[14000,150],[18000,850],[20000,500]];
 for(let i=1;i<knots.length;i++)if(ms<=knots[i][0]){const a=knots[i-1],b=knots[i],t=Math.max(0,(ms-a[0])/(b[0]-a[0]));return a[1]+(b[1]-a[1])*t;}return 500;
}
// Per-request maxima prevent counting both streaming and final CDP totals twice.
export class PublicHttpLedger{
 constructor(){this.bytes=0;this.requests=new Map();}
 event(id,kind,n=0){
  let r=this.requests.get(id);if(!r){r={base:0,headers:0,chunks:0,total:0,accounted:0};this.requests.set(id,r);}
  if(!Number.isFinite(n)||n<0)throw Error('invalid-http-byte-counter');
  if(kind==='redirect'){this.event(id,'finish',n);r.base=r.accounted;r.headers=0;r.chunks=0;r.total=0;return this.bytes;}
  if(kind==='headers')r.headers=Math.max(r.headers,n);else if(kind==='data')r.chunks+=n;else if(kind==='finish')r.total=Math.max(r.total,n);else throw Error('invalid-http-event');
  const next=r.base+Math.max(r.total,r.headers+r.chunks);this.bytes+=next-r.accounted;r.accounted=next;return this.bytes;
 }
}

// For connected BrowserServer clients, path() is unavailable. Copy while the
// owning server is still alive, after the recording context has finalized.
export async function persistPublicCameraVideo(video,destination,bound){
 if(!video)throw Error('video-object-unavailable');
 await bound(video.saveAs(destination),2000,'video-save-timeout');
 return {path:'public-solo-continuous.webm',audioRecorded:false};
}

// Passive native DOM diagnostics, not an application/private-state hook.
// Serialized into the existing public document only after title load.
export function publicPointerDiagnostics(action='snapshot'){
 const read=()=>{
  const canvas=document.getElementById('game'),hit=document.elementFromPoint(innerWidth/2,innerHeight/2),element=e=>e?{id:e.id??'',tag:e.tagName??''}:null,coarse=matchMedia('(pointer: coarse)').matches,touchProperty='ontouchstart' in globalThis;
  return {pointerLocked:document.pointerLockElement===canvas,lockedElement:element(document.pointerLockElement),hitAtCanvasClick:element(hit),activeElement:element(document.activeElement),documentFocused:document.hasFocus(),userActivation:{isActive:navigator.userActivation?.isActive??null,hasBeenActive:navigator.userActivation?.hasBeenActive??null},pointerCoarse:coarse,touchProperty,maxTouchPoints:navigator.maxTouchPoints??null,sourceIsTouchExpression:coarse||touchProperty,requestPointerLockSupported:typeof canvas?.requestPointerLock==='function'};
 };
 if(action==='install')for(const type of ['pointerdown','click','pointerlockchange','pointerlockerror'])document.addEventListener(type,e=>{
  const row={type:e.type,isTrusted:e.isTrusted,target:{id:e.target?.id??'',tag:e.target?.tagName??''},message:typeof e.message==='string'?e.message:null,name:typeof e.name==='string'?e.name:null,...read()};
  globalThis.__s01NativePointerSink?.(row).catch(()=>{});
 },{capture:true,passive:true});
 return read();
}
