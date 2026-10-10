import * as balance from '../src/config.js';
// Node-only checks for B's quest/inventory/vehicle logic. No browser, no network.
// Covers seeded placement, the host reducer (duplicates, ownership, death drops,
// snapshot repair), ghost speed against cyclists and bike physics on real data.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { generateLevel, BUILDING, WATER } from '../src/level.js';
import { QuestState, PRICE, THREAT, STAGES, GAMEPLAY_VERSION } from '../src/quest.js';
import { SITE_SIZE, BIKE_SLOTS } from '../src/quest-sites.js';
import { navigationClear } from '../src/object-placement.js';
import { BIKE, stepBike, dismountSpot, parkedColliders } from '../src/bike.js';
import { MonsterAI } from '../src/monsterAI.js';
import { MONSTER, PLAYER, DIRECTOR, partySpawnOffset } from '../src/config.js';
import { mulberry32 } from '../src/rng.js';

const report = { version: GAMEPLAY_VERSION, seeds: {}, reducer: {}, bike: {}, ghost: {} };
const hash = (o) => createHash('sha256').update(JSON.stringify(o)).digest('hex').slice(0, 16);
const metres = (L, routes, p) => routes[L.cellAt(p.x, p.z)] * 4;

for (const seed of [42, 20261008, 987654, 1, 7]) {
  const L = generateLevel(seed),
    copy = generateLevel(seed);
  assert.equal(
    hash({ q: L.quest, d: L.drops, f: L.fuses, p: L.props }),
    hash({ q: copy.quest, d: copy.drops, f: copy.fuses, p: copy.props }),
    'Quest placement is deterministic',
  );
  const q = L.quest,
    routes = L.bfs(L.spawnCell);
  const r = {
    bag: metres(L, routes, q.bag),
    machine: metres(L, routes, q.machine),
    station: metres(L, routes, q.station),
    ferry: metres(L, routes, q.ferry),
    shrine: metres(L, routes, q.shrine),
  };
  for (const [k, v] of Object.entries(r)) assert(v < 1e8, `${k} reachable from spawn (seed ${seed})`);
  assert(r.bag >= 40 && r.bag <= 260 && r.machine >= 130 && r.station >= 150, 'Discoveries and amenities are spread away from the house');
  assert.equal(q.machines.length, 3);
  assert.equal(q.stations.length, 3);
  assert(!L.drops.some((d) => d.type === 'cash'), 'Cash is brought in wallets, not scattered on streets');
  assert(metres(L, routes, q.home) <= 40, 'Spawn belongs to a house frontage');
  const [sx, sz] = L.center(L.spawnCell);
  const spawns = Array.from({ length: 8 }, (_, i) => {
    const offset = partySpawnOffset(i), p = { x: sx + offset.x, z: sz + offset.z };
    L.collide(p, PLAYER.radius);
    return p;
  });
  for (let i = 0; i < spawns.length; i++) for (let j = i + 1; j < spawns.length; j++)
    assert(Math.hypot(spawns[i].x - spawns[j].x, spawns[i].z - spawns[j].z) >= 0.6, 'Eight players have distinct clear spawn positions');
  assert(r.ferry >= 600, 'Far objective is a real ride away');
  assert(q.ferry.x > L.frame.deckX1 - 50, 'Ferry landing is on the east bank');
  assert(q.shrine.x < q.ferry.x, 'Shrine is back on the west bank');
  // Footprints: out of buildings/water, with the model's full size.
  assert(navigationClear(L, q.machine.x, q.machine.z, SITE_SIZE.machine.w, SITE_SIZE.machine.d, q.machine.rot), 'Machine footprint clear');
  assert(navigationClear(L, q.station.x, q.station.z, SITE_SIZE.station.w, SITE_SIZE.station.d, q.station.rot), 'Rack footprint clear');
  assert(navigationClear(L, q.ferry.x, q.ferry.z, SITE_SIZE.hut.w, SITE_SIZE.hut.d, q.ferry.rot), 'Shelter footprint clear');
  for (const c of q.ferry.containers) assert(navigationClear(L, c.x, c.z, SITE_SIZE.container.w, SITE_SIZE.container.d, c.rot), 'Container footprint clear');
  assert.deepEqual([...q.ferry.containers.map((c) => c.holds)].sort(), ['cash', 'key', 'ledger'], 'Each container holds one thing');
  // Release points are at the water's edge and reachable from the shrine.
  const fromShrine = L.bfs(L.cellAt(q.shrine.x, q.shrine.z));
  assert(q.release.length >= 1, 'At least one release point');
  for (const p of q.release) {
    const c = L.cellAt(p.x, p.z);
    assert(fromShrine[c] * 4 <= 240, 'Release point within a short run of the shrine');
    assert(L.kindAt((c % L.W) - p.nx, Math.floor(c / L.W) - p.nz) === WATER, 'Release point faces the river');
  }
  const cash = new QuestState(L, 8).wallet;
  assert.equal(cash, 8 * PRICE.bike, 'Every teammate brought enough cash for a rental');
  // Bike slots: parked bikes clear of walls; each has a dismount spot.
  const quest = new QuestState(L);
  for (const b of quest.bikes) {
    for (const s of [-1, 1]) {
      const p = { x: b.x - Math.sin(b.yaw) * BIKE.half * s, z: b.z - Math.cos(b.yaw) * BIKE.half * s };
      const before = { ...p };
      L.collide(p, BIKE.radius);
      assert(Math.hypot(p.x - before.x, p.z - before.z) < 0.01, 'Docked bike wheels are clear');
    }
  }
  L.dynamic = parkedColliders(quest.bikes);
  assert(
    quest.bikes.every((b) => dismountSpot(L, b)),
    'Every docked bike has a place to stand',
  );
  L.dynamic = [];
  for (const c of [q.machine, q.station, q.shrine, ...q.ferry.containers])
    assert(L.isOpen(L.cellAt(c.x, c.z)) || L.kind[L.cellAt(c.x, c.z)] === BUILDING, 'site cell sane');
  report.seeds[seed] = { routeMetres: r, release: q.release.length, cash, holds: q.ferry.containers.map((c) => c.holds).join(',') };
}

// ---------- reducer: host validation + event application on every peer ----------
{
  const L = generateLevel(42);
  const host = new QuestState(L),
    client = new QuestState(L);
  const s = host.sites;
  const actor = (id, p, extra = {}) => ({ id, x: p.x, z: p.z, alive: true, hidden: null, riding: host.bikeOf(id)?.id ?? null, ...extra });
  const log = [];
  const run = (req, a) => {
    const ev = host.validate(req, a);
    if (!ev) return null;
    host.apply(ev);
    log.push(ev);
    client.apply(ev);
    return ev;
  };
  assert.equal(run({ k: 'bag' }, actor('A', { x: s.bag.x + 20, z: s.bag.z })), null, 'Distant bag request rejected');
  assert(run({ k: 'bag' }, actor('A', s.bag)), 'Bag opens');
  assert.equal(run({ k: 'bag' }, actor('B', s.bag)), null, 'Bag cannot be opened twice');
  assert.equal(host.holderOf('hairpin'), 'A');
  assert.equal(host.stage, 'home');
  assert.equal(host.ferryReached([{ id: 'A', ...s.ferry, alive: true }]), null, 'Cannot skip the locked house');
  assert(run({ k: 'home' }, actor('A', host.homeFront())));
  assert.equal(run({ k: 'home' }, actor('A', host.homeFront())), null, 'House interaction is idempotent');
  assert(run({ k: 'machine' }, actor('B', host.machineFront())));
  assert.equal(run({ k: 'machine' }, actor('A', host.machineFront())), null, 'Water is dispensed once per machine');
  assert.equal(host.wallet, PRICE.bike - PRICE.machine, 'Water costs money');
  assert.equal(run({ k: 'rent' }, actor('A', host.stationFront())), null, 'Not enough cash after buying water');
  for (const q of [host, client]) q.apply({ a: 'money', value: PRICE.machine, by: 'A' });
  // Two riders race for the last 10.000đ: exactly one rental.
  const r1 = run({ k: 'rent' }, actor('A', host.stationFront()));
  const r2 = run({ k: 'rent' }, actor('B', host.stationFront()));
  assert(r1 && !r2 && host.wallet === 0, 'Single payment for one 10.000đ');
  const bike = host.bikeOf('A');
  assert(bike && !bike.locked);
  assert.equal(run({ k: 'mount', bike: bike.id }, actor('B', bike)), null, 'Cannot mount a ridden bike');
  // A rides off, parks somewhere legal; then B may take it.
  const [px, pz] = L.center(L.spawnCell);
  assert.equal(run({ k: 'park', x: -50, z: -50, yaw: 0 }, actor('A', bike)), null, 'Parking off-map rejected');
  bike.x = px;
  bike.z = pz;
  assert(run({ k: 'park', x: px, z: pz, yaw: 1 }, actor('A', { x: px, z: pz })), 'Park');
  assert(run({ k: 'mount', bike: bike.id }, actor('B', { x: px + 1, z: pz })), 'Anyone can remount an unlocked bike');
  // Ferry reached by B → search stage. Searching requires being on foot.
  assert(host.ferryReached([{ id: 'B', x: s.ferry.x, z: s.ferry.z, alive: true, escaped: false }]));
  run({ k: 'search', id: 0 }, actor('B', s.ferry.containers[0]));
  assert(!host.searched.length, 'Cannot search while riding');
  const ev = host.ferryReached([{ id: 'B', x: s.ferry.x, z: s.ferry.z, alive: true, escaped: false }]);
  host.apply(ev);
  client.apply(ev);
  const parked = { x: s.ferry.containers[0].x + 1, z: s.ferry.containers[0].z };
  assert(run({ k: 'park', x: parked.x, z: parked.z, yaw: 0 }, actor('B', parked)));
  for (const c of s.ferry.containers) run({ k: 'search', id: c.id }, actor('B', c));
  assert.equal(run({ k: 'search', id: 0 }, actor('B', s.ferry.containers[0])), null, 'Containers searched once');
  assert.equal(host.stage, 'interiors');
  assert(host.key && !host.holderOf('lantern'));
  for (const h of L.interiors) {
    assert.equal(run({ k: 'roomSearch', id: h.id, slot: 0 }, actor('B', h.searches[0])), null, 'Locked house cannot be searched');
    assert.equal(run({ k: 'unlock', id: h.id }, actor('A', h.door.outside)), null, 'Pre-positioned teammate cannot use someone else’s key remotely');
    if (h.id === 0) {
      for (const d of host.dropsFor('B', h.door.outside.x, h.door.outside.z)) {
        host.apply(d);
        client.apply(d);
      }
      assert(host.items.key.ground, 'Brass key drops when carrier leaves');
      assert(run({ k: 'take', item: 'key' }, actor('B', host.items.key)), 'Key can be recovered');
    }
    assert(run({ k: 'unlock', id: h.id }, actor('B', h.door.outside)));
    assert.equal(run({ k: 'unlock', id: h.id }, actor('B', h.door.outside)), null, 'Unlock idempotent');
    const routes = L.bfs(L.spawnCell);
    for (const r of h.rooms) assert(routes[r.cell] < 1e8, 'Room reachable through door');
    for (const slot of host.requiredSearches()) {
      assert(run({ k: 'roomSearch', id: h.id, slot }, actor('B', h.searches[slot])));
      assert.equal(run({ k: 'roomSearch', id: h.id, slot }, actor('B', h.searches[slot])), null, 'Evidence collected once');
    }
  }
  assert.equal(host.stage, 'assemble');
  assert(run({ k: 'assemble', order: 'sink,depart,bell' }, actor('B', L.interiors.at(-1).desk)));
  assert.equal(host.stage, 'assemble', 'Wrong ordering cannot skip the puzzle');
  assert(run({ k: 'assemble', order: 'bell,depart,sink' }, actor('B', L.interiors.at(-1).desk)));
  assert.equal(host.holderOf('lantern'), 'B');
  const pad = L.interiors.at(-1).pads[0],
    p = actor('B', pad);
  for (let i = 0; i < 250 && host.stage === 'vigil'; i++) {
    host.pulse(p, 0);
    const ev = host.tick(0.05, [p]);
    if (ev) {
      host.apply(ev);
      client.apply(ev);
    }
  }
  assert.equal(host.stage, 'shrine');
  assert.equal(host.wallet, PRICE.ferryCash);
  // A (hairpin) dies: the hairpin falls where A was; B picks it up.
  const deathAt = { x: s.shrine.x + s.shrine.nx * 3, z: s.shrine.z + s.shrine.nz * 3 };
  for (const d of host.dropsFor('A', deathAt.x, deathAt.z)) {
    host.apply(d);
    client.apply(d);
  }
  assert(host.items.hairpin.ground && host.holderOf('hairpin') === null, 'Hairpin dropped on death');
  assert.equal(run({ k: 'place' }, actor('B', s.shrine)), null, 'Cannot place without the hairpin');
  assert(run({ k: 'take', item: 'hairpin' }, actor('B', host.items.hairpin)), 'Dropped hairpin can be picked up');
  assert(run({ k: 'place' }, actor('B', s.shrine)));
  assert(run({ k: 'call' }, actor('B', s.shrine)));
  assert(host.hunting && host.items.lantern.lit && host.threat === THREAT.release);
  // B "disconnects" carrying the lit lantern; C recovers it and releases.
  const lostAt = { x: s.release[0].x + s.release[0].nx * 2, z: s.release[0].z + s.release[0].nz * 2 };
  for (const d of host.dropsFor('B', lostAt.x, lostAt.z)) {
    host.apply(d);
    client.apply(d);
  }
  assert(host.items.lantern.ground && host.items.lantern.lit, 'Lit lantern dropped on disconnect stays lit');
  assert(run({ k: 'take', item: 'lantern' }, actor('C', host.items.lantern)));
  assert.equal(run({ k: 'release', spot: 0 }, actor('C', { x: s.release[0].x + 30, z: s.release[0].z })), null, 'Release needs the water edge');
  assert(run({ k: 'release', spot: 0 }, actor('C', s.release[0])));
  assert.equal(host.stage, 'dawn');
  assert.deepEqual(client.snapshot(), host.snapshot(), 'Event replay gives identical client state');
  // Snapshot repair: a client that missed everything converges.
  const late = new QuestState(L);
  late.restore(host.snapshot());
  assert.deepEqual(late.snapshot(), host.snapshot(), 'Snapshot restore converges');
  assert.deepEqual(STAGES, ['arrive', 'home', 'bike', 'search', 'interiors', 'assemble', 'vigil', 'shrine', 'call', 'release', 'dawn']);
  report.reducer = { events: log.length, finalStage: host.stage, journal: host.journal, wallet: host.wallet };
}

// ---------- distributed amenities: stock, strict IDs and cross-rack returns ----------
{
  const L = generateLevel(7), q = new QuestState(L, 8);
  const actor = (id, point) => ({ id, ...point, alive: true, hidden: null, riding: q.bikeOf(id)?.id ?? null });
  for (let id = 0; id < 3; id++) {
    const p = actor('A', q.machineFront(id));
    assert.equal(q.validate({ k: 'machine', id: String(id) }, p), null);
    const ev = q.validate({ k: 'machine', id }, p);
    assert(ev, 'Each vending machine has its own working stock');
    q.apply(ev);
    assert.equal(q.validate({ k: 'machine', id }, p), null, 'Stock cannot be purchased twice');
  }
  assert.equal(q.wallet, 80000 - 3 * PRICE.machine);
  const rent = (id, station) => {
    const ev = q.validate({ k: 'rent', station }, actor(id, q.stationFront(station)));
    assert(ev); q.apply(ev); return ev;
  };
  rent('A', 1);
  assert.equal(q.validate({ k: 'rent', station: 2 }, actor('B', q.stationFront(0))), null, 'Cannot rent from a remote rack');
  rent('B', 0);
  const dock = q.validate({ k: 'dock' }, actor('A', q.stationFront(0)));
  assert(dock, 'Unlocked bicycles can be returned to another rack with a free slot');
  q.apply(dock);
  assert.equal(q.slots[q.bikes[dock.bike].slot].station, 0);
  const repaired = new QuestState(L, 1);
  repaired.restore(q.snapshot());
  assert.deepEqual(repaired.snapshot(), q.snapshot());
  report.amenities = { machines: 3, stations: 3, bikes: 12, crossRackReturn: true, snapshotRepair: true };
}

// ---------- ghost speed against a cyclist ----------
{
  const L = generateLevel(42);
  const speedFor = (riding) => {
    const ai = new MonsterAI(L, mulberry32(5));
    const [x, z] = L.center(L.spawnCell);
    ai.x = x;
    ai.z = z;
    ai.setState('chase');
    ai.targetId = 'p';
    ai.lastSeenT = 0;
    ai.time = 0;
    const far = L.quest.station;
    const players = [{ id: 'p', x: far.x, z: far.z, alive: true, escaped: false, hidden: null, crouch: false, flash: true, riding }];
    let moved = 0;
    for (let i = 0; i < 20; i++) {
      const ox = ai.x,
        oz = ai.z;
      ai.update(0.05, players, { fuses: 1, power: false, playerCount: 1, elapsed: 100 });
      moved += Math.hypot(ai.x - ox, ai.z - oz);
    }
    return moved;
  };
  const walker = speedFor(false),
    cyclist = speedFor(true);
  assert(cyclist > walker * 1.25, `She closes on cyclists faster (${cyclist.toFixed(2)} vs ${walker.toFixed(2)} m/s)`);
  assert(MONSTER.chaseBike < BIKE.sprint && MONSTER.chaseBike > BIKE.cruise - 0.3, 'Bike only escapes by pedalling hard');
  report.ghost = { walkerChase: +walker.toFixed(2), cyclistChase: +cyclist.toFixed(2), bikeCruise: BIKE.cruise, bikeSprint: BIKE.sprint };
}

// ---------- encounter director: she re-forms near survivors who outrun her ----------
{
  const L = generateLevel(42);
  const firstWarp = (threat, still = false) => {
    const ai = new MonsterAI(L, mulberry32(9 + threat));
    // Start her in the far east; the survivor rides west along the river at bike speed.
    const [sx, sz] = L.center(L.cellAt(L.quest.ferry.x, L.quest.ferry.z));
    ai.x = sx;
    ai.z = sz;
    ai.setState('wander');
    const [px0, pz0] = L.center(L.spawnCell);
    const p = { id: 'p', x: px0, z: pz0, alive: true, escaped: false, hidden: null, crouch: false, flash: true, riding: true };
    for (let t = 0; t < 90; t += 0.05) {
      // Survivor moves north-west through open cells (a crude ride), so heading exists.
      const nx = p.x - 2.5 * 0.05,
        nz = p.z - 2.5 * 0.05;
      if (!still && L.isOpen(L.cellAt(nx, nz))) {
        p.x = nx;
        p.z = nz;
      }
      ai.update(0.05, [p], { fuses: threat, power: false, playerCount: 1, elapsed: 100 });
      if (ai.warps) {
        const d = Math.hypot(ai.x - p.x, ai.z - p.z);
        const behind = (ai.x - p.x) * -1 + (ai.z - p.z) * -1 < 0; // heading is (-1, -1)
        return { t: +t.toFixed(1), d: +d.toFixed(1), hidden: !L.los(p.x, p.z, ai.x, ai.z), behind, state: ai.state, open: L.isOpen(L.cellAt(ai.x, ai.z)) };
      }
    }
    return null;
  };
  const calm = firstWarp(0),
    late = firstWarp(5),
    idle = firstWarp(2, true);
  // Standing still in the open spawn park (no cover, no heading) must still bring her.
  assert(idle && idle.open && idle.d >= DIRECTOR.near - 4 && idle.d <= DIRECTOR.far + 4, 'Re-forms near a survivor standing in the open');
  for (const w of [calm, late]) {
    assert(w, 'A distant ghost re-forms near the survivor');
    assert(w.d >= DIRECTOR.near - 4 && w.d <= DIRECTOR.far + 4, `Re-forms at encounter range (${w.d} m)`);
    assert(w.open, 'Re-forms on open ground');
    assert(w.hidden || w.behind, 'Re-forms out of sight, or behind a survivor in open ground');
    assert.equal(w.state, 'investigate', 'Then comes looking');
  }
  assert(late.t < calm.t, `Later stages bring her back sooner (${late.t}s vs ${calm.t}s)`);
  report.director = { calm, late, idle, gaps: DIRECTOR.gap, huntGap: DIRECTOR.huntGap };
}

// ---------- bike physics on real streets, a wall and the bridge ----------
{
  const L = generateLevel(42);
  const q = new QuestState(L);
  const b = { ...q.bikes[0], speed: 0 };
  let t = 0;
  while (b.speed < BIKE.cruise * 0.95 && t < 6) {
    stepBike(L, b, { throttle: 1, steer: 0 }, 1 / 60);
    t += 1 / 60;
  }
  assert(t < 4, `Reaches cruise speed quickly (${t.toFixed(1)} s)`);
  let stop = 0;
  while (b.speed > 0.01 && stop < 3) {
    stepBike(L, b, { throttle: -1, steer: 0 }, 1 / 60);
    stop += 1 / 60;
  }
  assert(stop < 1.2, 'Brakes stop the bike within a second');
  // Ride straight at buildings for 20 s: never enters a building cell.
  const c = { ...q.bikes[1], speed: 0 };
  let crashed = 0,
    inside = 0;
  for (let i = 0; i < 1200; i++) {
    const r = stepBike(L, c, { throttle: 1, steer: i % 400 < 200 ? 0.3 : -0.2, sprint: true }, 1 / 60);
    if (r.crashed) crashed++;
    for (const s of [-1, 1]) {
      const x = c.x - Math.sin(c.yaw) * BIKE.half * s,
        z = c.z - Math.cos(c.yaw) * BIKE.half * s;
      // Buildings collide with their real outlines now, not whole 4 m cells.
      if (L.solidAt(x, z) || L.kind[L.cellAt(x, z)] === WATER) inside++;
    }
  }
  assert.equal(inside, 0, 'Wheels never enter buildings or water');
  // Up the bridge deck vs down it: gravity matters, heightAt is followed.
  const f = L.frame;
  const mid = f.world(f.start + 60, 8),
    ahead = f.world(f.start + 61, 8);
  const yawUp = Math.atan2(-(ahead.x - mid.x), -(ahead.z - mid.z));
  const up = { x: mid.x, z: mid.z, yaw: yawUp, speed: 5 },
    down = { x: mid.x, z: mid.z, yaw: yawUp + Math.PI, speed: 5 };
  for (let i = 0; i < 120; i++) {
    stepBike(L, up, { throttle: 0, steer: 0 }, 1 / 60);
    stepBike(L, down, { throttle: 0, steer: 0 }, 1 / 60);
  }
  assert(down.speed > up.speed, `Coasting downhill keeps more speed (${down.speed.toFixed(2)} vs ${up.speed.toFixed(2)})`);
  report.bike = {
    secondsToCruise: +t.toFixed(2),
    brakeSeconds: +stop.toFixed(2),
    crashesInWallTest: crashed,
    wheelsInsideSolid: inside,
    coastUp: +up.speed.toFixed(2),
    coastDown: +down.speed.toFixed(2),
    deckHeightAtTest: +L.heightAt(up.x, up.z).toFixed(2),
  };
  assert(PLAYER.radius < BIKE.radius * 2, 'Bike footprint wider than a walker');
  void BIKE_SLOTS;
}

console.log(JSON.stringify(report, null, 1));
console.log('verify-quest-logic: OK');

// Interior/scaling contract: real footprints, seeded count, walls, quorum and recovery.
{
  const L = generateLevel(42);
  const { CITY } = await import('../src/geography.js');
  const { collideInteriors } = await import('../src/interiors.js');
  for (const h of L.interiors) {
    const source = CITY.buildings.find((b) => b.id === h.osmId);
    assert(source && !source.infill && source.kind !== 'infill', 'Quest houses use real OSM footprints, never procedural infill');
    assert.deepEqual(h.footprint, source.points);
    assert.equal(h.rooms.length, 3);
    const p = { x: h.door.x, z: h.door.z };
    collideInteriors(L, p, 0.32);
    assert(Math.hypot(p.x - h.door.x, p.z - h.door.z) > 0.3, 'Locked doorway collides');
  }
  const budgets = [];
  for (let n = 1; n <= 4; n++) {
    const q = new QuestState(L, { playerCount: n, difficultyFactor: (c) => 1 + (c - 1) * 0.08 });
    budgets.push(q.evidenceBudget);
    q.stage = 'vigil';
    q.unlocked = L.interiors.map((h) => h.id);
    q.syncInteriors();
    const pads = L.interiors.at(-1).pads;
    const players = Array.from({ length: n }, (_, i) => ({ id: `P${i}`, ...pads[i], alive: true, hidden: null, riding: null }));
    // Everybody on one cord cannot count as different jobs.
    for (let i = 0; i < 100; i++) {
      for (const p of players) q.pulse({ ...p, ...pads[0] }, 0);
      const ev = q.tick(
        0.05,
        players.map((p) => ({ ...p, ...pads[0] })),
      );
      if (ev) q.apply(ev);
    }
    if (n > 1) assert.equal(q.vigilProgress, 0);
    q.vigilProgress = 0;
    // A held lease expires, moving away cancels, dead/hidden/riding actors do not count.
    for (const p of players) q.pulse(p, +p.id.slice(1));
    for (let i = 0; i < 20; i++) {
      const ev = q.tick(0.05, players);
      if (ev) q.apply(ev);
    }
    assert.equal(q.vigilProgress, 0, 'Stale holds expire');
    for (let i = 0; i < 80; i++) {
      for (const p of players) q.pulse(p, +p.id.slice(1));
      const ev = q.tick(0.05, players);
      if (ev) q.apply(ev);
    }
    assert(q.vigilProgress > 3, 'Distinct simultaneous holds progress');
    q.pulse(players[0], 0, false);
    let ev = q.tick(0.05, players);
    if (ev) q.apply(ev);
    assert.equal(q.vigilProgress, 0, 'Releasing one cord resets');
    if (n > 1) players.at(-1).alive = false;
    for (let i = 0; i < 245 && q.stage === 'vigil'; i++) {
      for (const p of players) q.pulse(p, +p.id.slice(1));
      const ev = q.tick(0.05, players);
      if (ev) q.apply(ev);
    }
    assert.equal(q.stage, 'shrine', 'Survivor quorum prevents softlock');
    const repaired = new QuestState(L);
    repaired.restore(q.snapshot());
    assert.deepEqual(repaired.snapshot(), q.snapshot());
  }
  assert.deepEqual(budgets, [3, 4, 4, 5]);
  if (balance.MAX_PLAYERS === 8) {
    const rosterBudgets = Array.from({ length: 8 }, (_, i) => new QuestState(L, { playerCount: i + 1 }).evidenceBudget);
    assert.deepEqual(rosterBudgets, [3, 4, 4, 5, 5, 6, 6, 6], 'All eight budgets use the actual F export');
    const eight = new QuestState(L, { playerCount: 8 });
    eight.stage = 'vigil'; eight.unlocked = L.interiors.map((h) => h.id); eight.syncInteriors();
    const pads = L.interiors.at(-1).pads;
    const roster = Array.from({ length: 8 }, (_, i) => ({ id: `R${i}`, ...pads[i % 4], alive: true, hidden: null, riding: null }));
    assert.equal(eight.quorum(roster), 4);
    for (let i = 0; i < 245 && eight.stage === 'vigil'; i++) {
      roster.slice(0, 4).forEach((p, j) => eight.pulse(p, j));
      const ev = eight.tick(0.05, roster); if (ev) eight.apply(ev);
    }
    assert.equal(eight.stage, 'shrine', 'Four distinct cords can finish an eight-player party gate');
  }
  const injected = new QuestState(L, { playerCount: 4, difficultyFactor: () => 1 });
  assert.equal(injected.evidenceBudget, 3, 'F factor is injectable');
  console.log('Interior contracts passed: budgets', budgets);
}
