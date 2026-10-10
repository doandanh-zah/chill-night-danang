import { PLAYER } from './config.js';

// Rental bicycle tuning. Speeds are gameplay values: steady pedalling is only a
// little faster than the ghost chasing a cyclist (MONSTER.chaseBike), hard
// pedalling (sprint) escapes but drains stamina like running does.
export const BIKE = {
  radius: 0.3, // per wheel circle
  half: 0.55, // wheel centres from the middle, along the frame
  cruise: 6.4,
  sprint: 8.2,
  reverse: 1.1,
  accel: 3.0,
  sprintAccel: 4.2,
  brake: 8.5,
  roll: 0.35, // rolling resistance, m/s²
  gravity: 9.8 * 0.4, // effective slope pull, includes rider effort
  steerLow: 2.4, // rad/s when slow
  steerHigh: 1.05, // rad/s at cruise speed
  turnIn: 7, // 1/s: how fast the turn rate follows the handlebars
  eye: 1.78,
  crash: 4.6, // impact speed that stops the bike dead
  noiseEvery: 3.2, // metres between chain/tyre noise events
};

const forward = (yaw) => [-Math.sin(yaw), -Math.cos(yaw)];
const TAU = Math.PI * 2;

// Any angle into [-PI, PI). The old `(a + 3PI) % 2PI - PI` breaks for a < -3PI
// (JS % keeps the sign), which is exactly what a yaw that keeps growing produces.
export const wrapAngle = (a) => a - TAU * Math.floor((a + Math.PI) / TAU);

// Advances one bike in place. b = {x, z, yaw, speed}; ctl = {throttle -1..1,
// steer -1..1, sprint}. Uses level collision (both wheels) and heightAt for slopes.
// Returns {moved, crashed, bumped}.
export function stepBike(L, b, ctl, dt) {
  const throttle = Math.max(-1, Math.min(1, ctl.throttle || 0));
  const steer = Math.max(-1, Math.min(1, ctl.steer || 0));
  const sprint = !!ctl.sprint && throttle > 0.2;
  let v = b.speed || 0;
  if (throttle > 0.05) {
    const top = sprint ? BIKE.sprint : BIKE.cruise;
    if (v < 0) v = Math.min(0, v + BIKE.brake * dt);
    else if (v < top * throttle) v = Math.min(top * throttle, v + (sprint ? BIKE.sprintAccel : BIKE.accel) * dt);
    else v = Math.max(top * throttle, v - BIKE.roll * 3 * dt);
  } else if (throttle < -0.05) {
    // Brake first; once stopped, walk the bike backwards slowly.
    if (v > 0.05) v = Math.max(0, v - BIKE.brake * -throttle * dt);
    else v = Math.max(-BIKE.reverse, v - 2 * dt);
  } else {
    const s = Math.sign(v);
    v = s * Math.max(0, Math.abs(v) - BIKE.roll * dt);
  }
  // Slope along the frame from the deck/ramp height field.
  const [fx, fz] = forward(b.yaw);
  const hf = L.surfaceAt(b.x + fx * BIKE.half, b.z + fz * BIKE.half, b.y),
    hr = L.surfaceAt(b.x - fx * BIKE.half, b.z - fz * BIKE.half, b.y);
  let slope = (hf - hr) / (BIKE.half * 2);
  // heightAt() is discontinuous along the sides of the Dragon Bridge ramps (a
  // walker snaps up there too). Treat such steps like the walker does instead of
  // as an unclimbable wall, so bike and walking routes stay the same.
  if (Math.abs(slope) > 0.3) slope = 0;
  v -= slope * BIKE.gravity * dt;
  if (Math.abs(v) < 0.02 && Math.abs(throttle) < 0.05) v = 0;
  // Steering authority drops with speed; nothing turns a stationary bike.
  const k = Math.min(1, Math.abs(v) / 1.2);
  const rate = BIKE.steerLow + (BIKE.steerHigh - BIKE.steerLow) * Math.min(1, Math.abs(v) / BIKE.cruise);
  // The frame swings into a turn rather than snapping to the new rate.
  const turn = steer * rate * k * Math.sign(v || 1);
  b.turn = (b.turn || 0) + (turn - (b.turn || 0)) * Math.min(1, dt * BIKE.turnIn);
  b.yaw -= b.turn * dt;
  const [nx, nz] = forward(b.yaw);
  const want = v * dt;
  const ox = b.x,
    oz = b.z;
  // Collide each wheel, then rebuild the frame between them.
  const front = { x: b.x + nx * (BIKE.half + want), z: b.z + nz * (BIKE.half + want), vehicle: true, ignore: b.dyn },
    rear = { x: b.x - nx * (BIKE.half - want), z: b.z - nz * (BIKE.half - want), vehicle: true, ignore: b.dyn };
  L.collide(front, BIKE.radius);
  L.collide(rear, BIKE.radius);
  let cx = (front.x + rear.x) / 2,
    cz = (front.z + rear.z) / 2;
  const len = Math.hypot(front.x - rear.x, front.z - rear.z);
  if (len > 0.4) {
    // Grazing a wall swings the frame instead of locking it.
    const yaw = Math.atan2(-(front.x - rear.x), -(front.z - rear.z));
    const d = wrapAngle(yaw - b.yaw);
    if (Math.abs(d) > 1e-3) b.yaw += Math.max(-0.25, Math.min(0.25, d)) * Math.min(1, dt * 30);
  }
  // Keep the centre itself legal too (narrow gaps between wheel probes).
  const centre = { x: cx, z: cz, vehicle: true, ignore: b.dyn };
  L.collide(centre, BIKE.radius);
  cx = centre.x;
  cz = centre.z;
  const moved = Math.hypot(cx - ox, cz - oz);
  let crashed = false,
    bumped = false;
  if (Math.abs(want) > 1e-4) {
    const along = Math.max(0, ((cx - ox) * nx + (cz - oz) * nz) / want);
    if (along < 0.9) {
      // Grazing a kerb post or wall scrubs a little speed and slides along it;
      // only riding nearly straight into something fast is a crash.
      if (along < 0.25 && Math.abs(v) > BIKE.crash) crashed = true;
      else if (along < 0.6 && Math.abs(v) > 1.5) bumped = true;
      v *= crashed ? 0 : 0.4 + 0.6 * along;
    }
  }
  b.x = cx;
  b.z = cz;
  b.yaw = wrapAngle(b.yaw);
  b.speed = v;
  return { moved, crashed, bumped };
}

// Somewhere to stand after getting off: beside, behind, then in front. Each
// candidate must be open ground that collision does not push around.
export function dismountSpot(L, b) {
  const [fx, fz] = forward(b.yaw);
  const rx = -fz,
    rz = fx;
  const tries = [
    [rx * 0.95, rz * 0.95],
    [-rx * 0.95, -rz * 0.95],
    [-fx * 1.5, -fz * 1.5],
    [fx * 1.5, fz * 1.5],
    [rx * 1.6, rz * 1.6],
    [-rx * 1.6, -rz * 1.6],
  ];
  for (const [dx, dz] of tries) {
    const p = { x: b.x + dx, z: b.z + dz };
    if (!L.isOpen(L.cellAt(p.x, p.z))) continue;
    const by = b.y ?? L.heightAt(b.x, b.z);
    if (Math.abs(L.surfaceAt(p.x, p.z, by) - by) > 0.5) continue;
    const q = { ...p };
    L.collide(q, PLAYER.radius);
    if (Math.hypot(q.x - p.x, q.z - p.z) < 0.05 && L.los(b.x, b.z, p.x, p.z)) return p;
  }
  return null;
}

// Two circles per parked bike, for the player/bike collision pass.
export function parkedColliders(bikes, exceptId = -1) {
  const out = [];
  for (const b of bikes) {
    if (b.rider !== null || b.id === exceptId) continue;
    const [fx, fz] = forward(b.yaw);
    out.push({ x: b.x + fx * BIKE.half, z: b.z + fz * BIKE.half, r: BIKE.radius, bike: b.id });
    out.push({ x: b.x - fx * BIKE.half, z: b.z - fz * BIKE.half, r: BIKE.radius, bike: b.id });
  }
  return out;
}
