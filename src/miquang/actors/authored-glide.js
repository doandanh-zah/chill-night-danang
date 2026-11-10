import * as T from 'three';

export const GLIDE_VERSION = 'suspended-pursuit-v1';
// Six authored poses: gather -> suspend -> reach -> hang -> release -> recover.
// Units are metres/radians. The closed curves interpolate these poses; they
// are baked once to ordinary AnimationClips, not evaluated as a per-frame gait.
const poses = [
  {lift:.055, roll:.025, twist:-.04, head:.10, tilt:-.06, left:-.15, right:-.28, elbowL:-.22, elbowR:-.45, openL:.08, openR:-.18},
  {lift:.090, roll:.055, twist:-.09, head:.02, tilt:-.09, left:-.24, right:-.14, elbowL:-.42, elbowR:-.30, openL:.18, openR:-.08},
  {lift:.140, roll:.030, twist:0, head:-.12, tilt:-.04, left:-.38, right:-.18, elbowL:-.55, elbowR:-.20, openL:.24, openR:-.12},
  {lift:.110, roll:-.020, twist:.07, head:-.06, tilt:.07, left:-.30, right:-.36, elbowL:-.35, elbowR:-.32, openL:.17, openR:-.22},
  {lift:.055, roll:-.045, twist:.11, head:.08, tilt:.09, left:-.18, right:-.40, elbowL:-.18, elbowR:-.50, openL:.10, openR:-.24},
  {lift:.035, roll:-.025, twist:.015, head:.13, tilt:.015, left:-.10, right:-.32, elbowL:-.16, elbowR:-.55, openL:.06, openR:-.20},
];
function sample(phase, key) {
  const index = phase * poses.length, i = Math.floor(index), t = index - i;
  const v = offset => poses[(i + offset + poses.length) % poses.length][key];
  const a=v(-1), b=v(0), c=v(1), d=v(2);
  return .5 * (2*b + (-a+c)*t + (2*a-5*b+4*c-d)*t*t + (-a+3*b-3*c+d)*t*t*t);
}

export function authorPursuerGlide(root) {
  root.updateMatrixWorld(true);
  const bones=[];root.traverse(b=>{if(b.isBone)bones.push(b);});
  for(const name of ['Hips','Spine','Chest','Neck','Head','LeftArm','RightArm','LeftForeArm','RightForeArm','LeftLeg','RightLeg','LeftFoot','RightFoot']) {
    if(!bones.some(b=>b.name===name))throw Error(`Selected ghost glide requires ${name}`);
  }
  const joints=bones.map(b=>{
    const inverse=b.getWorldQuaternion(new T.Quaternion()).invert();
    return {bone:b,rest:b.quaternion.clone(),x:new T.Vector3(1,0,0).applyQuaternion(inverse),y:new T.Vector3(0,1,0).applyQuaternion(inverse),z:new T.Vector3(0,0,1).applyQuaternion(inverse)};
  });
  const hips=root.getObjectByName('Hips'), up=new T.Vector3(0,1,0).applyQuaternion(hips.parent.getWorldQuaternion(new T.Quaternion()).invert());
  const rotation=new T.Quaternion(), clips={};
  for(const [name,duration,threat] of [['walk',3,0],['run',1.8,1],['chase',1.8,1]]) {
    const count=Math.ceil(duration*30),times=Array.from({length:count+1},(_,i)=>i*duration/count),tracks=[];
    for(const joint of joints) {
      const values=[];
      for(let i=0;i<=count;i++) {
        const phase=i/count, roll=sample(phase,'roll'), twist=sample(phase,'twist'), head=sample(phase,'head'), tilt=sample(phase,'tilt');
        let x=0,y=0,z=0;
        switch(joint.bone.name) {
          case 'Spine':x=.018+threat*.02;y=twist*.3;z=roll*.6;break;
          case 'Chest':x=.035+threat*.06;y=twist*.7;z=roll*.4;break;
          case 'Neck':x=-threat*.025;y=head*.4;z=tilt*.25;break;
          case 'Head':x=-threat*.035;y=head*.6;z=tilt*.75-roll*.4;break;
          case 'LeftArm':x=sample(phase,'left')-threat*.12;z=sample(phase,'openL');break;
          case 'RightArm':x=sample(phase,'right')-threat*.12;z=sample(phase,'openR');break;
          case 'LeftForeArm':x=sample(phase,'elbowL')-threat*.05;break;
          case 'RightForeArm':x=sample(phase,'elbowR')-threat*.05;break;
          // Both legs hang with a small delayed ankle pendulum; no fake stride.
          case 'LeftLeg':case 'RightLeg':x=.025+.015*sample((phase+.15)%1,'lift')/.14;break;
          case 'LeftFoot':case 'RightFoot':x=-.025;break;
        }
        const q=joint.rest.clone().multiply(rotation.setFromAxisAngle(joint.x,x)).multiply(rotation.setFromAxisAngle(joint.y,y)).multiply(rotation.setFromAxisAngle(joint.z,z));
        q.toArray(values,values.length);
      }
      tracks.push(new T.QuaternionKeyframeTrack(`${joint.bone.name}.quaternion`,times,values));
    }
    const positions=[];
    for(let i=0;i<=count;i++)hips.position.clone().addScaledVector(up,T.MathUtils.clamp(sample(i/count,'lift'),.03,.15)).toArray(positions,positions.length);
    tracks.push(new T.VectorKeyframeTrack('Hips.position',times,positions));
    clips[name]=new T.AnimationClip(name,duration,tracks);
  }
  return clips;
}
