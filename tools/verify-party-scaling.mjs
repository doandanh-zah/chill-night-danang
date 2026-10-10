// Run with Node. Compare solo against origin/main's original brain and tuning,
// then exercise perception/director/cyclist scaling and E's spawn contract.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFile, mkdir } from 'node:fs/promises';
import { MAX_PLAYERS, PLAYER_COLORS, PLAYER_OUTFITS, MONSTER, PLAYER, DIRECTOR, difficultyFactor, partySpawnOffset } from '../src/config.js';
import { MonsterAI } from '../src/monsterAI.js';
import { generateLevel, LIGHT_ON, LIGHT_OFF } from '../src/level.js';
import { mulberry32 } from '../src/rng.js';
const dataURL = (s) => `data:text/javascript;base64,${Buffer.from(s).toString('base64')}`;
// Fixed pre-change checkpoint; do not compare against a moving origin/main.
const base = '3a77510';
const oldConfig = dataURL(execFileSync('git', ['show', `${base}:src/config.js`], { encoding: 'utf8' }));
const oldSource = execFileSync('git', ['show', `${base}:src/monsterAI.js`], { encoding: 'utf8' })
  .replace("'./config.js'", JSON.stringify(oldConfig))
  .replace("'./level.js'", JSON.stringify(new URL('../src/level.js', import.meta.url).href));
const { MonsterAI: OriginalAI } = await import(dataURL(oldSource));
const mockLevel = {
  W: 100, H: 100, light: new Uint8Array(10000).fill(LIGHT_ON),
  cellAt: (x, z) => Math.floor(z + 50) * 100 + Math.floor(x + 50),
  openCellAt: (x, z) => Math.floor(z + 50) * 100 + Math.floor(x + 50),
  center: (c) => [(c % 100) - 49.5, Math.floor(c / 100) - 49.5],
  isOpen: () => true, neighbours: () => [1], los: () => true,
};
const ctx = (n, fuses = 0, power = false) => ({ playerCount: n, fuses, power, elapsed: 35 });
const player = (z, riding = false) => ({ id: 'p', x: 0, z, alive: true, escaped: false, hidden: null, crouch: false, flash: false, riding });
const brain = (n = 1) => {
  const ai = new MonsterAI(mockLevel, mulberry32(42));
  ai.setState('wander');
  return ai;
};
assert.equal(MAX_PLAYERS, 8);
assert.equal(new Set(PLAYER_COLORS).size, 8);
assert.equal(new Set(PLAYER_OUTFITS.map((o) => o.shirt)).size, 8);
assert.deepEqual([0, 1, NaN, Infinity, -1, undefined].map(difficultyFactor), [1, 1, 1, 1, 1, 1]);
assert.equal(difficultyFactor(100), difficultyFactor(8));
assert.equal(difficultyFactor(2.9), difficultyFactor(2));
const current = brain(), old = new OriginalAI(mockLevel, mulberry32(42));
let soloComparisons = 0;
for (const state of ['wander', 'search', 'investigate', 'chase', 'grab', 'feed', 'dormant']) {
  current.state = old.state = state;
  for (const f of [0, 1, 2, 3, 4, 5, 6]) for (const power of [false, true]) {
    assert.equal(current.ctxSpeed(ctx(1, f, power)), old.ctxSpeed(ctx(1, f, power)), `Solo ${state}/${f}/${power}`);
    soloComparisons++;
  }
}
let soloBehaviorComparisons = 0;
for (const flash of [false, true]) for (const crouch of [false, true]) for (const light of [LIGHT_ON, LIGHT_OFF]) {
  mockLevel.light.fill(light);
  for (const distance of [8.9, 9.1, 11.6, 11.8, 17.9, 18.1, 27.9, 28.1]) {
    const pair = [new MonsterAI(mockLevel, mulberry32(42)), new OriginalAI(mockLevel, mulberry32(42))];
    for (const ai of pair) {
      ai.setState('wander'); ai.direct = () => {}; ai.move = () => {};
      ai.update(0.02, [{ ...player(distance), flash, crouch }], ctx(1));
    }
    assert.deepEqual(pair[0].snapshot(), pair[1].snapshot(), 'Solo perception matches original');
    assert.deepEqual(pair[0].takeEvents(), pair[1].takeEvents());
    soloBehaviorComparisons++;
  }
}
mockLevel.light.fill(LIGHT_ON);
for (const threat of [0, 3, 6]) for (const radius of [3.6, 5, 13]) for (const distance of [3, 8, 15, 23]) {
  const pair = [new MonsterAI(mockLevel, mulberry32(42)), new OriginalAI(mockLevel, mulberry32(42))];
  for (const ai of pair) { ai.setState('wander'); ai.hear(0, distance, radius, ctx(1, threat)); }
  assert.equal(pair[0].state, pair[1].state, 'Solo hearing matches original');
  assert.deepEqual(pair[0].noise, pair[1].noise);
  soloBehaviorComparisons++;
}
const balance = [];
for (let n = 1; n <= 8; n++) {
  const ai = brain();
  ai.state = 'chase';
  const factor = difficultyFactor(n);
  balance.push({ players: n, factor, chaseEarly: ai.ctxSpeed(ctx(n)), chaseThreat6: ai.ctxSpeed(ctx(n, 6)),
    huntChase: ai.ctxSpeed(ctx(n, 6, true)), bikeChase: MONSTER.chaseBike * ai.speedScale(ctx(n)),
    vision: MONSTER.vision * factor, flashVision: (MONSTER.vision + MONSTER.visionFlashBonus) * factor,
    sprintHearingThreat0: 13 * factor, gapEarly: ai.encounterGap(ctx(n)), gapThreat6: ai.encounterGap(ctx(n, 6)), huntGap: ai.encounterGap(ctx(n, 6, true)) });
  if (n > 1) assert(balance[n - 1].huntChase > balance[n - 2].huntChase && balance[n - 1].huntGap < balance[n - 2].huntGap);
  // Real perception boundary, including crouching/darkness handled by update.
  const v = brain(); v.direct = () => {}; v.move = () => {};
  v.update(0.02, [player(20)], ctx(n));
  assert.equal(v.state === 'chase', 20 <= MONSTER.vision * factor);
  const h = brain(); h.hear(0, 15, 13, ctx(n));
  assert.equal(h.state === 'investigate', 15 <= 13 * factor);
  // Actual chase update uses scaled bike floor, not just a formula.
  const bike = brain(); bike.direct = () => {}; let speed;
  bike.move = (_, s) => { speed = s; };
  bike.update(0.02, [player(10, true)], ctx(n));
  assert.equal(speed, MONSTER.chaseBike * bike.speedScale(ctx(n)));
  // Drive the real director clock with everyone well outside contactRange.
  const d = brain();
  for (let i = 0; i < 1000 && !d.warps; i++) { d.time += 0.1; d.direct(0.1, [player(100)], ctx(n)); }
  assert.equal(d.warps, 1);
  assert(Math.abs(d.time - ai.encounterGap(ctx(n))) < 0.11);
}
const spawns = [];
for (const seed of [1, 7, 42, 48271, 20261008]) {
  const L = generateLevel(seed), [x, z] = L.center(L.spawnCell);
  const positions = Array.from({ length: 8 }, (_, i) => {
    const o = partySpawnOffset(i), p = { x: x + o.x, z: z + o.z };
    const before = { ...p }; L.collide(p, PLAYER.radius);
    assert(Math.hypot(p.x - before.x, p.z - before.z) < 1e-6, `Spawn ${i} collided, seed ${seed}`);
    return p;
  });
  let minDistance = Infinity;
  for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) minDistance = Math.min(minDistance, Math.hypot(positions[a].x - positions[b].x, positions[a].z - positions[b].z));
  assert(minDistance > PLAYER.radius * 2);
  spawns.push({ seed, minDistance });
}
const report = { base, soloComparisons, soloBehaviorComparisons, soloGrace: 30, oneGhost: true, balance, spawns, spawnIntegration: 'helper geometry audited here; actual game.js/player.js wiring is asserted by verify-party-peerjs (six unique local positions)' };
await mkdir('raw/verification', { recursive: true });
await writeFile('raw/verification/party-balance.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
console.log('verify-party-scaling: OK');
