// Shared pure Night 1 rules; QuestState and Game wire these into the runtime.
// Sources: docs/UNITY_PARITY_HANDOFF.md (final numbers take precedence) and
// docs/unity-parity/ref/{QuestState,GameManager.Night}.cs.txt.
// No character identity, dialogue, rendering, transport or storage belongs here.

export const NIGHT1_DEFAULT_MODE = 'casual';
export const NIGHT1_BREATHS = 3;
export const NIGHT1_SAFE_RADIUS = 6;
export const NIGHT1_STARE_ANGLE = 13;
export const NIGHT1_STARE_COOLDOWN = 3;
export const NIGHT1_HOST_RANGE_ALLOWANCE = 4;
export const NIGHT1_STALLS = Object.freeze([
  Object.freeze({ x: 450, z: 548 }),
  Object.freeze({ x: 452, z: 436 }),
  Object.freeze({ x: 452, z: 324 }),
]);

export const NIGHT1_MODES = Object.freeze({
  casual: Object.freeze({ jumpscares: 0, stareSeconds: 3, stareRange: 15, pursuerSpeedScale: 0.8, graceSeconds: 45, nightSeconds: 30 * 60 }),
  horror: Object.freeze({ jumpscares: 2, stareSeconds: 2, stareRange: 22, pursuerSpeedScale: 1, graceSeconds: 30, nightSeconds: 22 * 60 }),
});

export function night1Mode(mode = NIGHT1_DEFAULT_MODE) {
  if (!Object.hasOwn(NIGHT1_MODES, mode)) throw new RangeError(`Unknown Night 1 mode: ${mode}`);
  return NIGHT1_MODES[mode];
}

const point = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.z);
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const activeActor = (a) => point(a) && a.alive === true && !a.escaped;
const darkStage = (stage) => ['dark', 'seek', 'lantern', 'call'].includes(stage);

export function inNight1SafeZone(p, stalls = NIGHT1_STALLS) {
  return !!point(p) && stalls.some((s) => point(s) && distance(p, s) <= NIGHT1_SAFE_RADIUS);
}

// Grace starts at dreamAt (the authoritative dark event), not round creation.
// The final call stage starts the hunt even if players finished very quickly.
export function night1PursuerActive({ stage, elapsed, dreamAt, mode = NIGHT1_DEFAULT_MODE }) {
  if (!darkStage(stage) || !Number.isFinite(elapsed) || !Number.isFinite(dreamAt) || dreamAt < 0 || elapsed < dreamAt) return false;
  return stage === 'call' || elapsed - dreamAt >= night1Mode(mode).graceSeconds;
}

export function night1TimedOut({ stage, elapsed, dreamAt, mode = NIGHT1_DEFAULT_MODE }) {
  return darkStage(stage) && Number.isFinite(elapsed) && Number.isFinite(dreamAt) && dreamAt >= 0 && elapsed - dreamAt > night1Mode(mode).nightSeconds;
}

// ghost.y is the head/face target in web world coordinates, not its feet.
// forward is the camera's world direction; ground distance matches Unity.
export function lookingAtNight1Ghost({ player, camera, forward, ghost, los, mode = NIGHT1_DEFAULT_MODE }) {
  if (!point(player) || !point(camera) || !point(ghost) || !point(forward) || !Number.isFinite(camera.y) || !Number.isFinite(ghost.y) || !Number.isFinite(forward.y) || typeof los !== 'function') return false;
  if (distance(player, ghost) >= night1Mode(mode).stareRange) return false;
  const dx = ghost.x - camera.x, dy = ghost.y - camera.y, dz = ghost.z - camera.z;
  const toLength = Math.hypot(dx, dy, dz), forwardLength = Math.hypot(forward.x, forward.y, forward.z);
  if (toLength === 0 || forwardLength === 0) return false;
  const cosine = (dx * forward.x + dy * forward.y + dz * forward.z) / (toLength * forwardLength);
  return cosine > Math.cos(NIGHT1_STARE_ANGLE * Math.PI / 180) && !!los(player.x, player.z, ghost.x, ghost.z);
}

// Keep one state per viewer AND ghost. This is a local warning/request timer,
// never permission to change breath. The host validates the resulting request.
export function advanceNight1Stare(state, dt, { looking, dark = true, controlled = true, mode = NIGHT1_DEFAULT_MODE } = {}) {
  if (!Number.isFinite(dt) || dt < 0) throw new RangeError('Stare dt must be finite and non-negative');
  let seconds = state?.seconds ?? 0, cooldown = state?.cooldown ?? 0;
  if (!Number.isFinite(seconds) || seconds < 0 || !Number.isFinite(cooldown) || cooldown < 0) throw new RangeError('Invalid stare state');
  const need = night1Mode(mode).stareSeconds;
  if (!dark) return { seconds: 0, cooldown: 0, progress: 0, trigger: false };
  // Pause/cutscene/faint must not accumulate a queued scare or clear cooldown.
  if (!controlled) return { seconds: Math.max(0, seconds - dt), cooldown, progress: 0, trigger: false };
  if (cooldown > 0) return { seconds: 0, cooldown: Math.max(0, cooldown - dt), progress: 0, trigger: false };
  seconds = looking ? seconds + dt : Math.max(0, seconds - 2 * dt);
  if (seconds >= need) return { seconds: 0, cooldown: NIGHT1_STARE_COOLDOWN, progress: 1, trigger: true };
  return { seconds, cooldown: 0, progress: seconds / need, trigger: false };
}

// Host only. ghost must come from the host's seeded patrol at host time;
// actor must come from hostPos(), never from request coordinates. The reference
// rechecks range/LOS, but cannot prove the client's camera angle or stare time.
// Keep nextAllowedAt per actor/ghost and update it only after applying a loss.
export function canAcceptNight1Stare({ actor, ghost, breaths, stage, now, nextAllowedAt = 0, los, mode = NIGHT1_DEFAULT_MODE }) {
  if (!activeActor(actor) || actor.hidden != null || !point(ghost) || !darkStage(stage) || !Number.isInteger(breaths) || breaths <= 0 || breaths > NIGHT1_BREATHS || !Number.isFinite(now) || !Number.isFinite(nextAllowedAt) || now < nextAllowedAt || typeof los !== 'function') return false;
  return distance(actor, ghost) <= night1Mode(mode).stareRange + NIGHT1_HOST_RANGE_ALLOWANCE && !!los(actor.x, actor.z, ghost.x, ghost.z);
}

// Call only after a host-approved stare or a validated WRONG name choice.
// The quest owns name correctness and lantern ownership; no client may submit
// arbitrary breath-loss or faint events. Fainting is separate from elimination.
export function loseNight1Breath(breaths) {
  if (!Number.isInteger(breaths) || breaths < 1 || breaths > NIGHT1_BREATHS) throw new RangeError('Breath loss needs 1–3 remaining breaths');
  const remaining = breaths - 1;
  return { breaths: remaining, faint: remaining === 0 };
}

// Match the reference's nearest stall clear of an active pursuer by >25 m.
// Respawn offsets are from HostScare; the caller must still apply Level.collide
// before broadcasting/teleporting. If all are occupied, reference falls back to 0.
export function night1WakePoint(player, { stalls = NIGHT1_STALLS, pursuer = null } = {}) {
  if (!point(player) || !stalls.length || stalls.some((s) => !point(s)) || (pursuer?.active && !point(pursuer))) throw new TypeError('Valid player, stalls and active pursuer coordinates required');
  const candidates = stalls.map((s, stall) => ({ x: s.x + 1.5, z: s.z + 1.6, stall }));
  const clear = candidates.filter((s) => !pursuer?.active || distance(s, pursuer) > 25);
  return (clear.length ? clear.sort((a, b) => distance(a, player) - distance(b, player))[0] : candidates[0]);
}

// caught is host-authoritative contact; callers need not drain all 3 breaths.
// Do not change alive/escaped or drop carried quest items as on old-story death.
// The caller parks the bicycle, clears controls/hiding and broadcasts the wake.
export function night1FaintOutcome({ actor, caught = false, breaths, jumpscaresLeft = 0, mode = NIGHT1_DEFAULT_MODE, stalls = NIGHT1_STALLS, pursuer = null }) {
  if (!activeActor(actor) || (!caught && breaths !== 0) || (caught && inNight1SafeZone(actor, stalls))) return null;
  if (!Number.isInteger(jumpscaresLeft) || jumpscaresLeft < 0) throw new RangeError('Invalid jumpscare budget');
  const remainingBudget = Math.min(jumpscaresLeft, night1Mode(mode).jumpscares);
  const lunge = caught && remainingBudget > 0;
  return {
    ...night1WakePoint(actor, { stalls, pursuer }),
    breaths: NIGHT1_BREATHS,
    lunge,
    jumpscaresLeft: remainingBudget - (lunge ? 1 : 0),
    wakeAfter: lunge ? 1.6 : 0.9,
  };
}
