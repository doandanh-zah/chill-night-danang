// S05 behaviour on S01's real generated routes and collision, with labelled world callbacks.
import { Suite, load, assert, eq, blocked, realCity, playerSpeeds, clone, deepFreeze, fixtureAnchors, FIXTURE_LABEL } from './miquang-claude-qa-lib.mjs';

export const suite = new Suite('street');
const REAL = 'S01 real anchors/collision (moving WIP); LOS callback uses S01 level.los; escapeFor is a QA nearest-clear search';
const opts = { requires: ['street', 'city'], fixture: REAL, evidence: 'cpu-real-map-data' };
const ROUND = 'round-qa-street';
const DT = 0.05;

function worldFor(city) {
  const { level, inCarriageway } = city;
  const free = (x, z) => level.isOpen(level.openCellAt(x, z)) && !level.solidAt(x, z);
  const canMove = (a, b) => { for (let t = 0; t <= 1; t += .25) if (!free(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false; return true; };
  const segmentDist = (p, a, b) => { const x = b.x - a.x, z = b.z - a.z, l = x * x + z * z, t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.z - a.z) * z) / l)) : 0; return Math.hypot(p.x - a.x - t * x, p.z - a.z - t * z); };
  const escapeFor = (actor, route) => {
    let best = null, bestD = Infinity;
    for (let r = 1; r <= 8; r += .5) for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2, x = actor.x + Math.cos(a) * r, z = actor.z + Math.sin(a) * r;
      if (!free(x, z) || inCarriageway(x, z, .3) || !canMove(actor, { x, z })) continue;
      if (route.slice(1).some((p, i) => segmentDist({ x, z }, route[i], p) <= 2.6)) continue;
      const d = Math.hypot(x - actor.x, z - actor.z); if (d < bestD) { bestD = d; best = { x, z, reachable: true }; }
    }
    return best;
  };
  return { canMove, lineOfSight: (a, b) => level.los(a.x, a.z, b.x, b.z), escapeFor };
}

async function sim(city, { seed = 48271, routes } = {}) {
  const m = await load('street');
  const anchors = city.anchors;
  const state = m.createStreetSimulation({ seed, routes: routes ?? { vendor: anchors.vendorRoute, convoys: anchors.convoyRoutes }, anchors });
  const world = worldFor(city);
  const h = { m, world, state, now: 0, events: [],
    ctx(actors, extra = {}) { return { isHost: true, roundId: ROUND, now: h.now, phase: 'explore', teamLives: 3, actors, world, ...extra }; },
    step(actors, dt = DT, extra) {
      h.now = dt === 0 ? h.now : h.now + dt;
      const r = m.stepStreet(h.state, dt, h.ctx(actors, extra));
      assert(r.accepted, 'stepStreet accepted', r.reason);
      h.state = r.state; h.events.push(...r.events); return r;
    },
  };
  h.step([], 0);
  return h;
}
const vendorPos = h => { const s = h.m.streetSnapshot(h.state).vendor; return s; };
const actor = (id, p, more = {}) => ({ id, x: p.x, z: p.z, alive: true, ...more });

suite.case('S01', 'Deterministic: same seed and inputs give the same street trace', { ...opts, severity: 'high' }, async () => {
  const city = await realCity(), a = await sim(city), b = await sim(city);
  for (let i = 0; i < 1200; i++) { a.step([]); b.step([]); }
  eq(a.m.streetSnapshot(a.state), b.m.streetSnapshot(b.state), 'identical snapshots');
});

suite.case('S02', 'Bánh bao rider is fast between crossings on the real route, and slows for crossings', { ...opts, severity: 'high' }, async () => {
  const city = await realCity(), { sprint } = await playerSpeeds(), h = await sim(city);
  let max = 0, sum = 0, n = 0, crossingTime = 0;
  for (let i = 0; i < 3600; i++) { h.step([]); const v = vendorPos(h); max = Math.max(max, v.speed); sum += v.speed; n++; if (v.crossing) crossingTime++; }
  const metrics = { maxSpeed: +max.toFixed(2), avgSpeed: +(sum / n).toFixed(2), playerSprint: sprint, crossingFraction: +(crossingTime / n).toFixed(3), routePoints: city.anchors.vendorRoute.length };
  const e = new Error(`rider never exceeds sprint on the generated route: every 4 m nav vertex counts as a "crossing", so cruise never engages | actual: ${JSON.stringify(metrics)}`);
  if (!(max > sprint * 1.5)) { e.qaAssert = true; e.metrics = metrics; throw e; }
  return { detail: JSON.stringify(metrics), metrics };
});

suite.case('S03', 'Standing in the lane stops the rider; the sale window is usable', { ...opts, severity: 'critical' }, async () => {
  const city = await realCity(), m = await load('street'), h = await sim(city), route = city.anchors.vendorRoute;
  const stand = route[Math.floor(route.length * .5)], p = actor('p1', stand);
  let stopped = null;
  for (let i = 0; i < 20 * 60 * 20 && !stopped; i++) { const r = h.step([p]); stopped = r.events.find(e => e.kind === 'vendor_stopped'); }
  assert(stopped, 'rider stopped for a player in its lane within 20 min of game time');
  const arrival = +h.now.toFixed(1);
  assert(!h.events.some(e => e.kind === 'life_loss_requested'), 'vendor contact never costs a life');
  const v = vendorPos(h), buy = m.reduceStreet(h.state, 'p1', { roundId: ROUND, actionId: 'buy-1', kind: 'vendor_buy', itemId: 'banh_bao', qty: 1 }, h.ctx([{ ...p, x: v.x + 1, z: v.z }]));
  assert(buy.accepted, 'buy while stopped and adjacent', buy.reason);
  assert(buy.events.some(e => e.kind === 'vendor_sale_requested'), 'requests S07 sale, never sets money', buy.events);
  return { detail: `stopped at t=${arrival}s for player at route midpoint`, metrics: { arrival } };
});

suite.case('S04', 'Interception reachable from each shop on foot before the rider is gone', { ...opts, severity: 'high' }, async () => {
  const city = await realCity(), { walk, sprint } = await playerSpeeds(), route = city.anchors.vendorRoute, rows = [];
  for (const shop of city.anchors.shops) {
    let best = Infinity; for (const p of route) best = Math.min(best, Math.hypot(p.x - shop.x, p.z - shop.z));
    rows.push({ id: shop.id, m: Math.round(best), walkS: Math.round(best / walk), sprintS: Math.round(best / sprint) });
  }
  const worst = rows.reduce((a, b) => b.m > a.m ? b : a);
  const near = rows.filter(r => r.m < 150).length;
  return { status: 'NOTE', detail: `Straight-line distance shop→nearest vendor-route vertex. Route is one open road path of ${route.length} vertices, ${Math.round(route.slice(1).reduce((n, p, i) => n + Math.hypot(p.x - route[i].x, p.z - route[i].z), 0))} m, spanning x ${Math.round(Math.min(...route.map(p => p.x)))} to ${Math.round(Math.max(...route.map(p => p.x)))}. Shops within 150 m: ${near}/${rows.length}; worst ${worst.id} ${worst.m} m (${worst.sprintS}s sprint, no stamina). Straight-line lower bound; needs a walked route for real timing.`, metrics: { rows } };
});

suite.case('S05', 'vendor_stop action demands a real in-front intercept', { ...opts, severity: 'high' }, async () => {
  const city = await realCity(), m = await load('street'), h = await sim(city);
  for (let i = 0; i < 300; i++) h.step([]);
  const v = vendorPos(h), far = actor('p1', { x: v.x + 50, z: v.z + 50 });
  const action = id => ({ roundId: ROUND, actionId: id, kind: 'vendor_stop' });
  assert(!m.reduceStreet(h.state, 'p1', action('s1'), h.ctx([far])).accepted, 'distant stop refused');
  const buy = m.reduceStreet(h.state, 'p1', { roundId: ROUND, actionId: 'b1', kind: 'vendor_buy' }, h.ctx([{ ...actor('p1', v) }]));
  assert(!buy.accepted, 'cannot buy from a moving rider', buy);
  const forged = m.reduceStreet(h.state, 'p1', { ...action('s2'), x: v.x, z: v.z, now: 0 }, h.ctx([far]));
  eq(forged.reason, 'bad-action', 'client coordinates refused');
  const nohost = m.reduceStreet(h.state, 'p1', action('s3'), { ...h.ctx([far]), isHost: false });
  eq(nohost.reason, 'authority-context', 'non-host context refused');
});

async function convoyRun(behaviour, { routeIndex = 0, atFraction = .5, maxSeconds = 240 } = {}) {
  const city = await realCity(), { sprint } = await playerSpeeds(), h = await sim(city), route = city.anchors.convoyRoutes[routeIndex];
  let p = actor('p1', route[Math.floor(route.length * atFraction)]);
  const stand = { ...p }; let cue = null, target = null, firstHitT = null, passed = false;
  const lifeEvents = [];
  for (let i = 0; i < maxSeconds / DT && !passed; i++) {
    const r = h.step([p]);
    for (const e of r.events) {
      if (e.kind === 'convoy_approach') { cue = { at: h.now, ...e }; if (behaviour === 'escape') target = h.world.escapeFor(p, route); }
      if (e.kind === 'life_loss_requested') { lifeEvents.push(e); firstHitT ??= h.now; }
      if (e.kind === 'convoy_passed' || e.kind === 'convoy_cancelled') passed = true;
    }
    if (target) { const dx = target.x - p.x, dz = target.z - p.z, d = Math.hypot(dx, dz), m = Math.min(d, sprint * DT); if (d > .001) p = { ...p, x: p.x + dx / d * m, z: p.z + dz / d * m }; }
    if (behaviour === 'sit-until-hit' && lifeEvents.length) break;
  }
  return { city, h, cue, lifeEvents, firstHitT, target, passed, stand, sprint };
}

suite.case('S06', 'Convoy telegraphs before arrival and a player sprinting aside is not hit', { ...opts, severity: 'critical' }, async () => {
  const r = await convoyRun('escape');
  assert(r.cue, 'convoy ever approached on the real route with a player near mid-route');
  assert(r.target, 'a real sidewalk escape existed within 8 m', r.stand);
  eq(r.lifeEvents.length, 0, 'moving aside avoids the hit');
  const d = Math.hypot(r.target.x - r.stand.x, r.target.z - r.stand.z), need = d / r.sprint;
  assert(r.cue.leadSeconds > need, 'lead exceeds sprint-to-sidewalk time', { lead: r.cue.leadSeconds, need });
  return { detail: `lead=${r.cue.leadSeconds}s, sprint-to-escape=${need.toFixed(2)}s over ${d.toFixed(1)} m`, metrics: { lead: r.cue.leadSeconds, need } };
});

suite.case('S07', 'Staying in the road: one stable hit per wave and no chain damage', { ...opts, severity: 'critical' }, async () => {
  const r = await convoyRun('stand');
  assert(r.cue, 'convoy happened');
  eq(r.lifeEvents.length, 1, 'a wave requests at most one life');
  eq(r.lifeEvents[0].reason, 'convoy_hit', 'contract reason');
  assert(/^[A-Za-z0-9_.:-]+$/.test(r.lifeEvents[0].eventId), 'stable dedupe id', r.lifeEvents[0].eventId);
  assert(r.firstHitT - r.cue.at >= r.cue.leadSeconds, 'hit comes after the warning lead', { hit: r.firstHitT, cue: r.cue.at });
});

suite.case('S08', 'Convoy route sidewalk clearance on real map', { ...opts, severity: 'high' }, async () => {
  const city = await realCity(), world = worldFor(city), rows = [];
  for (const [i, route] of city.anchors.convoyRoutes.entries()) {
    let ok = 0, n = 0;
    for (let k = 0; k < route.length; k += 3) { n++; if (world.escapeFor(route[k], route)) ok++; }
    rows.push({ route: i, samples: n, clear: ok, fraction: +(ok / n).toFixed(3) });
  }
  const bad = rows.filter(r => r.fraction < .9);
  assert(!bad.length, 'at least 90% of the lane has an off-road escape within 8 m', rows);
  return { detail: JSON.stringify(rows), metrics: { rows } };
});

suite.case('S09', 'Convoy recurs "occasionally" (not once, not constantly) with a party on foot', { ...opts, severity: 'medium' }, async () => {
  const city = await realCity(), h = await sim(city), route = city.anchors.convoyRoutes[0];
  const p = actor('p1', route[Math.floor(route.length * .5)], { invulnerableUntil: 1e9 });
  const cues = [];
  for (let i = 0; i < 900 / DT; i++) { const r = h.step([p]); for (const e of r.events) if (e.kind === 'convoy_approach') cues.push(+h.now.toFixed(1)); }
  assert(cues.length >= 2, 'at least two waves in 15 min', cues);
  const gaps = cues.slice(1).map((t, i) => t - cues[i]);
  assert(gaps.every(g => g >= 60), 'never constant', gaps);
  return { detail: `waves at ${cues.join(', ')} s`, metrics: { cues } };
});

suite.case('S10', 'Snapshot stays within advertised bound with full party', { ...opts, severity: 'medium' }, async () => {
  const city = await realCity(), h = await sim(city), players = Array.from({ length: 8 }, (_, i) => actor(`p${i}`, city.anchors.tourists[i % city.anchors.tourists.length]));
  let maxBytes = 0;
  for (let i = 0; i < 2400; i++) { h.step(players); if (i % 40 === 0) maxBytes = Math.max(maxBytes, JSON.stringify(h.m.streetSnapshot(h.state)).length); }
  const limit = h.m.STREET_LIMITS.maxSnapshotBytes;
  assert(maxBytes <= limit, 'snapshot under maxSnapshotBytes', { maxBytes, limit });
  return { detail: `max ${maxBytes} of ${limit}`, metrics: { maxBytes, limit } };
});

suite.case('S11', 'Street reducers do not mutate frozen input', { ...opts, severity: 'medium' }, async () => {
  const city = await realCity(), h = await sim(city); for (let i = 0; i < 40; i++) h.step([]);
  const frozen = deepFreeze(structuredClone(h.state));
  h.now += DT;
  const r = h.m.stepStreet(frozen, DT, h.ctx([]));
  assert(r.accepted, 'accepted on frozen input', r.reason);
});
