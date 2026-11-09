import * as THREE from 'three';
import { prepareTorchMaterials } from './torch-materials.js';

// Artistic night-navigation profile, not a physical torch photometry claim.
// Lower decay improves the useful middle/far field without multiplying the
// near-field intensity. No emissive substitution, shadow maps or post bloom.
export const FLASHLIGHT_PROFILE = Object.freeze({
  color: 0xfff1d6, intensity: 36, distance: 44, angle: 0.5,
  penumbra: 0.7, decay: 0.9, remoteGain: 0.75,
});

function readVector(value, out) {
  const x = value?.x ?? value?.[0], y = value?.y ?? value?.[1], z = value?.z ?? value?.[2];
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return false;
  out.set(x, y, z);
  return true;
}

function smoothWeight(low, high, value) {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

export function createFlashlightPool({ scene, camera, maxPlayers = 8, quality = 'high', optimizeMaterials = true }) {
  if (!scene?.isScene || !camera?.isCamera) throw new TypeError('A Three scene and camera are required');
  if (!Number.isInteger(maxPlayers) || maxPlayers < 1 || maxPlayers > 8) throw new RangeError('maxPlayers must be 1..8');
  if (!['high', 'medium', 'low'].includes(quality)) throw new RangeError('Unknown render quality');
  const profile = FLASHLIGHT_PROFILE;
  const materialLeases = optimizeMaterials ? [prepareTorchMaterials(scene)] : [];
  const lights = Array.from({ length: maxPlayers }, (_, i) => {
    const light = new THREE.SpotLight(profile.color, 0, profile.distance, profile.angle, profile.penumbra, profile.decay);
    light.name = `miquang-torch-${i}`;
    light.castShadow = false;
    // Keep every light visible even when off: Three's light count/program key
    // must remain stable across toggles, joins, disconnects and actor LOD.
    scene.add(light, light.target);
    return light;
  });
  const slots = new Map(), seen = new Set();
  const aims = lights.map(() => new THREE.Vector3());
  const origin = new THREE.Vector3(), direction = new THREE.Vector3();
  const offset = new THREE.Vector3(0.22, -0.16, -0.08);
  const localTarget = new THREE.Vector3(0.08, -0.10, -5);
  let disposed = false;

  function pose(light, data, local, index) {
    light.intensity = 0;
    if (data?.on !== true) return;
    if (local && data.origin == null && data.direction == null) {
      camera.updateWorldMatrix(true, false);
      origin.copy(offset).applyMatrix4(camera.matrixWorld);
      direction.copy(localTarget).applyMatrix4(camera.matrixWorld).sub(origin);
    } else if (!readVector(data.origin, origin) || !readVector(data.direction, direction)) return;
    const lengthSq = direction.lengthSq();
    if (!Number.isFinite(lengthSq) || lengthSq < 1e-12) return;
    direction.normalize();
    aims[index].copy(direction);
    light.position.copy(origin);
    light.target.position.copy(origin).addScaledVector(direction, 5);
    light.intensity = profile.intensity * (local ? 1 : profile.remoteGain);
  }

  return {
    // Read-only array ownership. Consumers must not add/remove/hide pool lights.
    lights: Object.freeze(lights),
    // Call once for newly added actor/LOD roots, never per frame. Opt-out gives
    // the unmodified native shader path for device-specific diagnosis.
    prepare(root) { if (!disposed && optimizeMaterials) materialLeases.push(prepareTorchMaterials(root)); },
    update({ local, remotes = [] } = {}) {
      if (disposed) return;
      pose(lights[0], local, true, 0);
      seen.clear();
      // Retain assignments across ordering changes. Membership, not on/off,
      // controls slot release, so toggling a torch never moves another beam.
      const members = [];
      for (const remote of remotes) {
        if (typeof remote?.id !== 'string' || !remote.id || seen.has(remote.id)) continue;
        seen.add(remote.id);
        members.push(remote);
      }
      for (const [id, slot] of slots) if (!seen.has(id)) {
        lights[slot].intensity = 0;
        slots.delete(id);
      }
      for (let i = 1; i < lights.length; i++) lights[i].intensity = 0;
      for (const remote of members) {
        let slot = slots.get(remote.id);
        if (slot == null) {
          for (let i = 1; i < lights.length; i++) {
            if (![...slots.values()].includes(i)) { slot = i; break; }
          }
          if (slot == null) continue;
          slots.set(remote.id, slot);
        }
        pose(lights[slot], remote, false, slot);
      }
      // Co-located parallel teammate torches must not wash a nearby wall white.
      // Continuous overlap weights avoid a brightness step as peers cross a
      // distance/angle boundary. Full sharing below2m/10deg fades to none at
      // 4m/30deg. Local and separated/divergent beams retain their full gain.
      for (let i = 1; i < lights.length; i++) {
        if (!lights[i].intensity) continue;
        let overlap = 1;
        for (let j = 1; j < lights.length; j++) {
          if (j === i || !lights[j].intensity) continue;
          const distance = 1 - smoothWeight(4, 16, lights[i].position.distanceToSquared(lights[j].position));
          const angle = smoothWeight(Math.cos(Math.PI / 6), Math.cos(Math.PI / 18), aims[i].dot(aims[j]));
          overlap += distance * angle;
        }
        lights[i].intensity = profile.intensity * profile.remoteGain / Math.max(1, overlap);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const light of lights) {
        light.intensity = 0;
        light.removeFromParent();
        light.target.removeFromParent();
        light.dispose();
      }
      slots.clear();
      for (const lease of materialLeases) lease.restore();
    },
  };
}
