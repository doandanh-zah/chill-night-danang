import * as THREE from 'three';

const gait = name => ['walk', 'run', 'chase'].includes(name);
const angle = value => Math.atan2(Math.sin(value), Math.cos(value));
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

// Keep the complete pose weighted during interrupted transitions. Restarting
// fadeIn/fadeOut ramps on a quick chase -> idle -> chase loses that continuity.
export function createPursuerAnimation(mixer, actions) {
  const weights = new Map(), from = new Map();
  let current, elapsed = 0, cadence = 1;
  return {
    play(name) {
      const next = actions[name] || actions.idle;
      if (!next || next === current) return;
      const previous = current;
      if (!weights.has(next)) {
        next.reset().setEffectiveWeight(0).play();
        if (previous && gait(name) && gait(previous.getClip().name)) {
          next.time = previous.time / previous.getClip().duration * next.getClip().duration;
        }
        weights.set(next, 0);
      }
      current = next;
      from.clear();
      for (const [action, weight] of weights) from.set(action, weight);
      elapsed = 0;
      if (!previous) { weights.set(next, 1); from.set(next, 1); next.setEffectiveWeight(1); }
    },
    update(dt, speed) {
      elapsed = Math.min(.26, elapsed + dt);
      const t = elapsed / .26, blend = t * t * (3 - 2 * t);
      const nominal = current?.getClip().name === 'walk' ? 1.8 : 4.5;
      const targetCadence = THREE.MathUtils.clamp(Math.abs(speed) / nominal, .8, 1.2);
      cadence += (targetCadence - cadence) * ease(6, dt);
      for (const [action] of weights) {
        const target = action === current ? 1 : 0;
        const weight = (from.get(action) ?? target) * (1 - blend) + target * blend;
        weights.set(action, weight);
        action.setEffectiveWeight(weight);
        action.setEffectiveTimeScale(gait(action.getClip().name) ? cadence : 1);
        if (blend === 1 && action !== current) { action.stop(); weights.delete(action); }
      }
      mixer.update(dt);
    },
  };
}

// The simulation root stays exactly at its supplied pose. Only its visual
// holders lag a turn; this cannot cut corners or move the capture/collision root.
export function createPursuerPresentation() {
  let heading, observedSpeed=0, moving=false;
  return {
    update(yaw,motion,speed,dt,reset=false,travelSpeed=speed){
      if(heading===undefined||reset){heading=yaw;observedSpeed=Math.max(0,travelSpeed);}
      heading+=angle(yaw-heading)*ease(9,dt);
      observedSpeed+=(Math.max(0,travelSpeed)-observedSpeed)*ease(7,dt);
      if(observedSpeed>.12)moving=true;else if(observedSpeed<.06)moving=false;
      const terminal=['capture','death','scream'].includes(motion),locomotion=gait(motion);
      return {yawOffset:angle(heading-yaw),turn:terminal?0:THREE.MathUtils.clamp(angle(yaw-heading),-.65,.65),
        animation:locomotion&&(!moving||speed<=.12)?'idle':motion,speed:observedSpeed,
        amount:terminal?0:THREE.MathUtils.clamp(observedSpeed/(motion==='walk'?1.8:4.5),0,1)};
    },
  };
}

// Only direction response remains procedural. All cyclic body/arm/hover motion
// now comes from authored AnimationClips, avoiding two competing locomotions.
export function createPursuerArticulation(model) {
  model.updateMatrixWorld(true);const rotation=new THREE.Quaternion();
  const joints=['Spine','Chest','Neck','Head','LeftArm','RightArm'].map(name=>{
    const bone=model.getObjectByName(name);if(!bone?.isBone)return null;
    return {bone,base:bone.quaternion.clone(),axis:new THREE.Vector3(0,1,0).applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion()).invert())};
  });
  const lead=[.04,.12,.16,.35,-.12,-.12];
  return {
    restore(){for(const joint of joints)if(joint)joint.bone.quaternion.copy(joint.base);},
    apply(motion){joints.forEach((joint,i)=>{if(!joint)return;joint.base.copy(joint.bone.quaternion);joint.bone.quaternion.multiply(rotation.setFromAxisAngle(joint.axis,motion.turn*lead[i]));});},
  };
}
