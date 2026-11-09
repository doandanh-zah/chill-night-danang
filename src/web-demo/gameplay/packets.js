// Transport bounds do not establish gameplay schemas. Validate before touching
// interpolation, AI, bike ownership or quest array/object lookups.
import { CELL, MAP } from '../../config.js';
const finite = (n, limit = 1e6) => Number.isFinite(n) && Math.abs(n) <= limit;
const index = (n, count) => Number.isInteger(n) && n >= 0 && n < count;
const poseFlags = 1 | 2 | 16 | 32;
export function inMap(p, level) {
  return finite(p?.x) && finite(p?.z) && p.x >= 0 && p.z >= 0
    && p.x <= (level?.size?.x ?? MAP.W * CELL) && p.z <= (level?.size?.z ?? MAP.H * CELL);
}
export function validPose(p, level, bike) {
  if (!inMap(p, level) || !finite(p.yaw) || !finite(p.pitch, Math.PI / 2)
      || !Number.isSafeInteger(p.ts) || p.ts < 0 || p.ts > 1e13 || !Number.isInteger(p.f)
      || p.f < 0 || p.f > poseFlags || (p.f & ~poseFlags) !== 0 || ![0, 1, false, true].includes(p.v)) return false;
  if (p.b === undefined) return p.by === undefined && !(p.f & 32);
  return !!bike && index(p.b, level?.quest?.bikeCount ?? 64) && p.b === bike.id && finite(p.by);
}
export function validNoise(p, level) {
  return inMap(p, level) && Number.isFinite(p.r) && p.r > 0 && p.r <= 120
    && (p.spot == null || index(p.spot, level?.hides?.length ?? 0));
}
export function validRequest(p, level, quest) {
  if (!p || typeof p !== 'object' || Array.isArray(p) || typeof p.k !== 'string') return false;
  switch (p.k) {
    case 'clue': return index(p.id, quest.clues.length);
    case 'stare': return index(p.id, quest.patrols.length);
    case 'name': return index(p.pick, quest.options.length);
    case 'machine': return p.id == null || index(p.id, quest.sites.machines.length);
    case 'rent': return p.station == null || index(p.station, quest.sites.stations.length);
    case 'mount': return index(p.bike, quest.bikes.length);
    case 'park': return inMap(p, level) && finite(p.yaw);
    case 'take': return p.item === 'lantern';
    case 'drop': return index(p.id, level.drops.length);
    case 'hide': return index(p.spot, level.hides.length);
    case 'lantern': case 'light': case 'dock': case 'unhide': return true;
    default: return false;
  }
}
