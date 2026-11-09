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
  let heading, phase = 0, amount = 0, chase = 0, stepRate = 1;
  return {
    update(yaw, motion, speed, dt, reset = false, travelSpeed = speed) {
      if (heading === undefined || reset) heading = yaw;
      heading += angle(yaw - heading) * ease(9, dt);
      const locomotion = gait(motion), fast = motion === 'run' || motion === 'chase';
      const nominal = fast ? 4.5 : 1.8;
      // Actual rendered travel suppresses the shuffle when a path is blocked.
      // Never feed this observation back into the authority or collision root.
      const target = locomotion && speed > .12 ? THREE.MathUtils.clamp(travelSpeed / nominal, 0, 1) : 0;
      amount += (target - amount) * ease(7, dt);
      chase += ((fast ? 1 : 0) - chase) * ease(6, dt);
      const cadence = THREE.MathUtils.clamp(travelSpeed / nominal, .8, 1.2);
      stepRate += ((fast ? 1 / .75 : 1 / 1.083333) * cadence - stepRate) * ease(6, dt);
      phase = (phase + Math.PI * 2 * stepRate * dt) % (Math.PI * 4);
      const terminal = motion === 'capture' || motion === 'death';
      // Capture/death must retain their authored reach/fall without an overlay.
      return {
        yawOffset: angle(heading - yaw),
        turn: terminal ? 0 : THREE.MathUtils.clamp(angle(yaw - heading), -.65, .65),
        phase,
        amount: terminal ? 0 : amount,
        chase,
      };
    },
  };
}

export function createPursuerArticulation(model) {
  model.updateMatrixWorld(true);
  const rotation = new THREE.Quaternion();
  const names = ['Hips', 'Spine', 'Chest', 'Neck', 'Head', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'];
  const joints = new Map(names.map(name => {
    const bone = model.getObjectByName(name);
    if (!bone?.isBone) return [name, null];
    const inverse = bone.getWorldQuaternion(new THREE.Quaternion()).invert();
    return [name, {bone, base: bone.quaternion.clone(), position: bone.position.clone(),
      pitch: new THREE.Vector3(1, 0, 0).applyQuaternion(inverse),
      yaw: new THREE.Vector3(0, 1, 0).applyQuaternion(inverse),
      roll: new THREE.Vector3(0, 0, 1).applyQuaternion(inverse)}];
  }));
  const hips = joints.get('Hips');
  const parentInverse = hips?.bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
  const lateral = new THREE.Vector3(1, 0, 0), vertical = new THREE.Vector3(0, 1, 0);
  if (parentInverse) { lateral.applyQuaternion(parentInverse); vertical.applyQuaternion(parentInverse); }
  const rotate = (name, pitch = 0, yaw = 0, roll = 0) => {
    const joint = joints.get(name); if (!joint) return;
    joint.bone.quaternion.multiply(rotation.setFromAxisAngle(joint.pitch, pitch));
    joint.bone.quaternion.multiply(rotation.setFromAxisAngle(joint.yaw, yaw));
    joint.bone.quaternion.multiply(rotation.setFromAxisAngle(joint.roll, roll));
  };
  return {
    // PropertyMixer may skip unchanged tracks (including a paused one-shot).
    // Restore the last unmodified pose before evaluation to prevent accumulation.
    restore() { for (const joint of joints.values()) if (joint) { joint.bone.quaternion.copy(joint.base); joint.bone.position.copy(joint.position); } },
    apply(motion) {
      for (const joint of joints.values()) if (joint) { joint.base.copy(joint.bone.quaternion); joint.position.copy(joint.bone.position); }
      const {phase, amount, chase, turn} = motion, beat = Math.sin(phase), pulse = Math.cos(phase * 2);
      // Short alternating calf lifts under the fixed robe. The tight thigh /
      // skirt weighting cannot support a human running stride without clipping.
      for (const [side, sign] of [['Left', 1], ['Right', -1]]) {
        const swing = beat * sign, lift = Math.pow(Math.max(0, swing), 1.5) * amount;
        rotate(`${side}Leg`, .30 * lift);
        rotate(`${side}Foot`, -.14 * lift);
        // Arms now change silhouette rather than staying in the scan pose.
        rotate(`${side}Arm`, -(.16 * swing + .18 * chase) * amount);
        rotate(`${side}ForeArm`, -(.07 + .10 * Math.max(0, -swing) + .06 * chase) * amount);
      }
      if (hips) {
        // Shift over the planted side. Moving against this torso lean would
        // cancel it at the head and recreate the rigid frontal silhouette.
        hips.bone.position.addScaledVector(lateral, -.018 * beat * amount);
        hips.bone.position.addScaledVector(vertical, .004 * (1 - pulse) * amount);
      }
      rotate('Spine', .012 * amount, -.035 * beat * amount, .035 * beat * amount);
      rotate('Chest', (.025 + .045 * chase + .012 * pulse) * amount, turn * .16 + .05 * beat * amount, -.02 * beat * amount);
      rotate('Neck', -.025 * chase * amount, turn * .12, 0);
      rotate('Head', -.02 * chase * amount, turn * .24 - .02 * beat * amount, .045 * Math.sin(phase * .5 + .4) * amount);
    },
  };
}
