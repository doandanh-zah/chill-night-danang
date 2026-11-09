// Isolated Night 1 rule checks; runtime coverage is in the s02-* checks.
import assert from 'node:assert/strict';
import {
  NIGHT1_MODES, NIGHT1_DEFAULT_MODE, NIGHT1_STALLS, night1Mode,
  night1PursuerActive, night1TimedOut, inNight1SafeZone,
  lookingAtNight1Ghost, advanceNight1Stare, canAcceptNight1Stare,
  loseNight1Breath, night1WakePoint, night1FaintOutcome,
} from '../src/night1-rules.js';

assert.equal(NIGHT1_DEFAULT_MODE, 'casual');
assert.deepEqual(night1Mode(), { jumpscares: 0, stareSeconds: 3, stareRange: 15, pursuerSpeedScale: 0.8, graceSeconds: 45, nightSeconds: 1800 });
assert.deepEqual(night1Mode('horror'), { jumpscares: 2, stareSeconds: 2, stareRange: 22, pursuerSpeedScale: 1, graceSeconds: 30, nightSeconds: 1320 });
assert.throws(() => night1Mode('unknown'), RangeError);

for (const mode of Object.keys(NIGHT1_MODES)) {
  const config = night1Mode(mode), dreamAt = 100;
  const ctx = { stage: 'dark', elapsed: dreamAt + config.graceSeconds, dreamAt, mode };
  assert.equal(night1PursuerActive({ ...ctx, elapsed: ctx.elapsed - 0.01 }), false, 'Grace measured from dark event');
  assert.equal(night1PursuerActive(ctx), true);
  assert.equal(night1PursuerActive({ ...ctx, stage: 'prologue' }), false);
  assert.equal(night1PursuerActive({ ...ctx, stage: 'dawn' }), false);
  assert.equal(night1PursuerActive({ ...ctx, stage: 'call', elapsed: dreamAt }), true, 'Final call overrides grace');
  assert.equal(night1PursuerActive({ ...ctx, dreamAt: null }), false);
  assert.equal(night1TimedOut({ ...ctx, elapsed: dreamAt + config.nightSeconds }), false);
  assert.equal(night1TimedOut({ ...ctx, elapsed: dreamAt + config.nightSeconds + 0.01 }), true);
  assert.equal(night1TimedOut({ ...ctx, stage: 'dawn', elapsed: 9999 }), false);

  const player = { x: 0, z: 0 }, camera = { x: 0, y: 1.62, z: 0 }, forward = { x: 0, y: 0, z: -1 };
  const ghost = { x: 0, y: 1.62, z: -10 }, los = () => true;
  const gaze = { player, camera, forward, ghost, mode, los };
  assert.equal(lookingAtNight1Ghost(gaze), true);
  assert.equal(lookingAtNight1Ghost({ ...gaze, forward: { x: 0, y: 0, z: 1 } }), false, 'Behind camera');
  assert.equal(lookingAtNight1Ghost({ ...gaze, ghost: { ...ghost, x: Math.tan(14 * Math.PI / 180) * 10 } }), false, 'Outside 13 degree cone');
  assert.equal(lookingAtNight1Ghost({ ...gaze, ghost: { ...ghost, x: Math.tan(12 * Math.PI / 180) * 10 } }), true);
  assert.equal(lookingAtNight1Ghost({ ...gaze, ghost: { ...ghost, y: 10 } }), false, 'Vertical camera angle counts');
  assert.equal(lookingAtNight1Ghost({ ...gaze, los: () => false }), false, 'Wall blocks gaze');
  assert.equal(lookingAtNight1Ghost({ ...gaze, ghost: { ...ghost, z: -config.stareRange } }), false, 'Local gaze range is strict');
  assert.equal(lookingAtNight1Ghost({ ...gaze, forward: { x: 0, y: 0, z: 0 } }), false);

  let s = advanceNight1Stare(null, config.stareSeconds - 0.25, { looking: true, mode });
  assert.equal(s.trigger, false);
  assert(s.progress > 0, 'Visual warning builds before damage');
  s = advanceNight1Stare(s, 0.25, { looking: true, mode });
  assert.equal(s.trigger, true, 'Exactly one request when hold completes');
  assert.equal(s.cooldown, 3);
  s = advanceNight1Stare(s, 2.9, { looking: true, mode });
  assert.equal(s.trigger, false, 'Looking cannot cause repeated loss during cooldown');
  s = advanceNight1Stare(s, 0.2, { looking: true, mode });
  assert.equal(s.trigger, false);
  s = advanceNight1Stare(s, config.stareSeconds, { looking: true, mode });
  assert.equal(s.trigger, true);
  const paused = advanceNight1Stare(s, 1, { looking: true, controlled: false, mode });
  assert.equal(paused.cooldown, 3, 'Cutscene cannot remove loss cooldown');
  assert.equal(advanceNight1Stare({ seconds: 1, cooldown: 0 }, 0.25, { looking: false, mode }).seconds, 0.5, 'Look-away decays warning at twice speed');
  assert.equal(advanceNight1Stare(s, 10, { dark: false, mode }).cooldown, 0, 'New daylight clears gaze state');
  assert.throws(() => advanceNight1Stare(s, Infinity), RangeError);

  const actor = { id: 'A', x: 0, z: 0, alive: true, hidden: null };
  const host = { actor, ghost: { x: config.stareRange + 4, z: 0 }, breaths: 3, stage: 'seek', now: 10, los, mode };
  assert.equal(canAcceptNight1Stare(host), true, 'Host permits 4 metre timing allowance');
  assert.equal(canAcceptNight1Stare({ ...host, ghost: { x: config.stareRange + 4.01, z: 0 } }), false);
  assert.equal(canAcceptNight1Stare({ ...host, los: () => false }), false);
  assert.equal(canAcceptNight1Stare({ ...host, breaths: 0 }), false);
  assert.equal(canAcceptNight1Stare({ ...host, nextAllowedAt: 10.01 }), false);
  assert.equal(canAcceptNight1Stare({ ...host, actor: { ...actor, hidden: 0 } }), false);
  assert.equal(canAcceptNight1Stare({ ...host, actor: { ...actor, escaped: true } }), false);
  assert.equal(canAcceptNight1Stare({ ...host, stage: 'dawn' }), false);
}

assert.deepEqual(loseNight1Breath(3), { breaths: 2, faint: false });
assert.deepEqual(loseNight1Breath(2), { breaths: 1, faint: false });
assert.deepEqual(loseNight1Breath(1), { breaths: 0, faint: true });
assert.throws(() => loseNight1Breath(0), RangeError, 'No extra damage while faint pending');

const [stall] = NIGHT1_STALLS;
assert.equal(inNight1SafeZone({ x: stall.x + 6, z: stall.z }), true);
assert.equal(inNight1SafeZone({ x: stall.x + 6.01, z: stall.z }), false);
const actor = { id: 'A', x: 450, z: 530, alive: true, escaped: false, riding: 2 };
assert.equal(night1WakePoint(actor).stall, 0);
assert.equal(night1WakePoint(actor, { pursuer: { active: true, ...stall } }).stall, 1, 'Avoid nearest stall when pursuer is within 25 metres');
const blocked = [{ x: 0, z: 0 }, { x: 2, z: 2 }];
assert.equal(night1WakePoint({ x: 2, z: 2 }, { stalls: blocked, pursuer: { x: 0, z: 0, active: true } }).stall, 0, 'Reference fallback when every stall is occupied');

const faint = night1FaintOutcome({ actor, breaths: 0 });
assert.equal(faint.breaths, 3);
assert.equal(faint.lunge, false);
assert.equal(faint.wakeAfter, 0.9);
assert.equal(actor.alive, true, 'Faint does not eliminate actor');
assert.equal(actor.riding, 2, 'Caller owns dismount/parking effects');
assert.equal(night1FaintOutcome({ actor, breaths: 1 }), null);
assert.equal(night1FaintOutcome({ actor: { ...actor, ...stall }, caught: true, breaths: 3 }), null, 'Pursuer cannot catch inside safe zone');
const caught = night1FaintOutcome({ actor, caught: true, breaths: 3, jumpscaresLeft: 2, mode: 'horror' });
assert.equal(caught.lunge, true);
assert.equal(caught.jumpscaresLeft, 1);
assert.equal(caught.wakeAfter, 1.6);
assert.equal(night1FaintOutcome({ actor, caught: true, jumpscaresLeft: 2 }).lunge, false, 'Default mode has no jumpscares');
assert.equal(night1FaintOutcome({ actor, caught: true, jumpscaresLeft: 0, mode: 'horror' }).lunge, false, 'Horror budget can be exhausted');
assert.equal(night1FaintOutcome({ actor: { ...actor, alive: false }, caught: true }), null);

console.log('Night 1 rules passed: modes, grace, deadline, 3D gaze/LOS, cooldown, host range checks, 3 breaths, safe stalls, faint recovery and jumpscare budget. Pure rules only; runtime evidence is recorded separately.');
