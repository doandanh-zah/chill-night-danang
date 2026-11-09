import {distance,safely} from './routes.js';
export const STREET_RENDER_LIMITS=Object.freeze({defaultSeconds:.1,minSeconds:.08,maxSeconds:.12,maxGap:.6,resetFrame:.25,maxCatchupDistance:8,catchupMultiplier:1.5,maxTracks:18});
export const angleDelta=(to,from)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));
const coordinates=p=>({x:p.x,z:p.z,yaw:Math.atan2(Math.sin(p.yaw),Math.cos(p.yaw))});
const near=(a,b)=>distance(a,b)<.001&&Math.abs(angleDelta(a.yaw,b.yaw))<.001;
export function renderWindow(seconds){return seconds===0?0:Number.isFinite(seconds)?Math.min(.12,Math.max(.08,seconds)):.1;}
// Read-only centre/wheel sweeps. An unknown or throwing world query fails closed.
function clearSegment(query,a,b,kind){
  const vehicle=kind!=='tourist',radius=kind==='vendor_rider' ? .7 : kind==='rowdy_rider' ? .65 : .35;
  const options={kind:kind==='vendor_rider'?'vendor':kind==='rowdy_rider'?'convoy':'tourist',radius,halfLength:0,yawFrom:a.yaw,yawTo:b.yaw};
  if(safely(query,{x:a.x,z:a.z},{x:b.x,z:b.z},options)!==true)return false;
  if(!vehicle)return true;
  const turn=angleDelta(b.yaw,a.yaw),steps=Math.max(1,Math.ceil(Math.abs(turn)/(Math.PI/16)));
  for(const sign of [-1,1]){
    let prev={x:a.x+Math.sin(a.yaw)*.9*sign,z:a.z+Math.cos(a.yaw)*.9*sign};
    for(let i=1;i<=steps;i++){
      const k=i/steps,yaw=a.yaw+turn*k,next={x:a.x+(b.x-a.x)*k+Math.sin(yaw)*.9*sign,z:a.z+(b.z-a.z)*k+Math.cos(yaw)*.9*sign};
      if(safely(query,prev,next,{...options,radius:.35})!==true)return false;prev=next;
    }
  }
  return true;
}
export function createStreetPoseTrack({seconds=.1,canInterpolate}={}){
  const window=renderWindow(seconds);let rendered=null,target=null,lastAt=-1,lastKind=null,reason='initial';
  const snap=(next,why)=>{rendered={...next};reason=why;return {...rendered};};
  return {
    sample(pose,kind,hostNow,dt){
      const next=coordinates(pose),gap=hostNow-lastAt,changed=target&&(distance(next,target)>.000001||Math.abs(angleDelta(next.yaw,target.yaw))>.000001);
      const maxSpeed=kind==='tourist' ? .75 : 12,previous=target;
      const first=!rendered||lastKind!==kind;
      target=next;lastAt=hostNow;lastKind=kind;
      if(first)return snap(next,'initial');
      if(window===0||typeof canInterpolate!=='function')return snap(next,'disabled');
      if(dt>STREET_RENDER_LIMITS.resetFrame)return snap(next,'frame');
      if(gap<0||gap>STREET_RENDER_LIMITS.maxGap)return snap(next,'gap');
      if(changed&&gap===0)return snap(next,'correction');
      if((previous&&distance(previous,next)>Math.max(3,maxSpeed*Math.max(0,gap)+1))||distance(rendered,next)>STREET_RENDER_LIMITS.maxCatchupDistance)return snap(next,'teleport');
      if(pose.state==='stopped'||kind!=='tourist'&&Number.isFinite(pose.speed)&&pose.speed<=.02)return snap(next,'stopped');
      if(near(rendered,next))return snap(next,'settled');
      if(changed&&!clearSegment(canInterpolate,rendered,next,kind))return snap(next,'blocked');
      const frame=Math.min(.1,dt),alpha=1-Math.exp(-frame/window),d=distance(rendered,next);
      // Never overshoot a known target; cap visual catch-up to 1.5x cruise.
      const k=d>.000001?Math.min(alpha,maxSpeed*STREET_RENDER_LIMITS.catchupMultiplier*frame/d):alpha;
      const candidate={x:rendered.x+(next.x-rendered.x)*k,z:rendered.z+(next.z-rendered.z)*k,yaw:rendered.yaw+angleDelta(next.yaw,rendered.yaw)*k};
      // Recheck the short proposed step every frame for newly placed blockers.
      if(!clearSegment(canInterpolate,rendered,candidate,kind))return snap(next,'blocked');
      rendered={...candidate,yaw:Math.atan2(Math.sin(candidate.yaw),Math.cos(candidate.yaw))};reason='interpolating';
      return {...rendered};
    },
    diagnostics(){return {reason,window,lastAt};},
    reset(){rendered=null;target=null;lastAt=-1;lastKind=null;reason='initial';},
  };
}
