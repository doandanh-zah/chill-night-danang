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
  let heading, time = 0, amount = 0;
  return {
    update(yaw, motion, speed, dt, reset = false) {
      if (heading === undefined || reset) heading = yaw;
      heading += angle(yaw - heading) * ease(9, dt);
      time += dt;
      const locomotion = gait(motion), target = locomotion && speed > .12 ? 1 : 0;
      amount += (target - amount) * ease(7, dt);
      const terminal = motion === 'capture' || motion === 'death';
      // Capture/death must retain their authored reach/fall without an overlay.
      return {
        yawOffset: angle(heading - yaw),
        turn: terminal ? 0 : THREE.MathUtils.clamp(angle(yaw - heading), -.65, .65),
        sway: terminal ? 0 : Math.sin(time * 3.1) * .022 * amount,
        drift: terminal ? 0 : Math.sin(time * 1.7 + .8) * .018 * amount,
      };
    },
  };
}

export function createPursuerArticulation(model) {
  model.updateMatrixWorld(true);
  const rotation = new THREE.Quaternion();
  const joints = ['Spine', 'Chest', 'Neck', 'Head'].map(name => {
    const bone = model.getObjectByName(name);
    if (!bone?.isBone) return null;
    const inverse = bone.getWorldQuaternion(new THREE.Quaternion()).invert();
    return {bone, base: bone.quaternion.clone(), yaw: new THREE.Vector3(0, 1, 0).applyQuaternion(inverse), roll: new THREE.Vector3(0, 0, 1).applyQuaternion(inverse)};
  });
  const turns = [0, .16, .12, .24], rolls = [.6, -.35, 0, -.4];
  return {
    // PropertyMixer may skip unchanged tracks (including a paused one-shot).
    // Restore the last unmodified pose before evaluation to prevent accumulation.
    restore() { for (const joint of joints) if (joint) joint.bone.quaternion.copy(joint.base); },
    apply(motion) {
      joints.forEach((joint, i) => {
        if (!joint) return;
        joint.base.copy(joint.bone.quaternion);
        const yaw = motion.turn * turns[i] + (i === 1 ? motion.drift : 0);
        joint.bone.quaternion.multiply(rotation.setFromAxisAngle(joint.yaw, yaw));
        joint.bone.quaternion.multiply(rotation.setFromAxisAngle(joint.roll, motion.sway * rolls[i]));
      });
    },
  };
}
