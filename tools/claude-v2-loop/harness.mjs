// C5 economy/cooking/altar loop harness. CPU reducer simulation only.
//
// Everything that decides an outcome is the real owner source: GameAuthority
// (host action/tick/life authority), S07 economy, S08 ritual, S05 street, S01
// level/anchors/queries/fuel, the C1 catalog and the S03 snapshot validators.
// This file only supplies what a player would: poses along real navigation, and
// action envelopes. It renders nothing and opens no browser or GPU context, so a
// run here is NEVER a browser win.
import { fileURLToPath } from 'node:url';
import { generateMiquangLevel } from '../../src/level.js';
import { PLAYER, partySpawnOffset } from '../../src/config.js';
import { MIQUANG_VERSION } from '../../src/miquang/contract.js';
import { GameAuthority } from '../../src/miquang/gameplay/authority.js';
import { economyAnchors, selectCatalogTrial } from '../../src/miquang/gameplay/adapters.js';
import { createSectionValidators } from '../../src/miquang/gameplay/validation.js';
import * as worldFuel from '../../src/miquang/gameplay/world-fuel.js';
import { buildMiquangAnchors } from '../../src/miquang/city/anchors.js';
import { createMiquangWorldQueries } from '../../src/miquang/city/queries.js';
import { buildMiquangFuelAnchors } from '../../src/miquang/city/fuel.js';
import { ECONOMY_VIEW_LIMITS } from '../../src/miquang/city/economy-view.js';
import * as economy from '../../src/miquang/economy/index.js';
import * as ritual from '../../src/miquang/ritual/index.js';
import * as street from '../../src/miquang/street/index.js';
import * as network from '../../src/miquang/network/index.js';
import * as catalogModule from '../../src/miquang/claude/catalog/index.js';
import { segmentDistance } from '../../src/miquang/street/routes.js';
import { createNavigator } from '../s02-coop-v2/tactics.mjs';

export const LABEL = 'CPU reducer simulation (no browser, no GPU, integrated Game pending)';
export const WALK = PLAYER.walk;
export const SPRINT = PLAYER.sprint;
export const DT = 0.1;
export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const modules = { economy, ritual, street, worldFuel, network, catalog: catalogModule };

const levels = new Map();
// One real level per seed. Game pushes the shop stand colliders into level.dynamic
// (src/game.js:50-52); doing the same keeps navigation honest about the stalls.
export function realLevel(seed) {
  if (levels.has(seed)) return levels.get(seed);
  const level = generateMiquangLevel(seed);
  const rawAnchors = buildMiquangAnchors(level);
  level.dynamic.push(...rawAnchors.shops.map(s => ({ x: s.x, z: s.z, r: ECONOMY_VIEW_LIMITS.shopRadius })));
  const world = createMiquangWorldQueries(level);
  const navigator = createNavigator(level, world, { maxExpanded: 200000 });
  const entry = { level, rawAnchors, world, navigator, routes: new Map() };
  levels.set(seed, entry);
  return entry;
}

// Greedy string-pull over the collision-checked grid path using only world.canMove.
export function smoothPath(from, points, world, radius = PLAYER.radius) {
  const nodes = [{ x: from.x, z: from.z }, ...points];
  const out = [nodes[0]];
  let i = 0;
  while (i < nodes.length - 1) {
    let j = Math.min(nodes.length - 1, i + 96);
    while (j > i + 1 && !world.canMove(nodes[i], nodes[j], { radius })) j--;
    out.push(nodes[j]);
    i = j;
  }
  return out;
}
export const pathLength = pts => pts.slice(1).reduce((sum, p, i) => sum + dist(pts[i], p), 0);

// Real collision-checked route between two world points.
export function route(entry, from, to) {
  const key = `${from.x.toFixed(2)},${from.z.toFixed(2)}>${to.x.toFixed(2)},${to.z.toFixed(2)}`;
  if (entry.routes.has(key)) return entry.routes.get(key);
  const raw = entry.navigator.path(from, to, { cap: 200000 });
  const result = raw ? { grid: raw.cost, points: smoothPath(from, raw.points, entry.world) } : null;
  if (result) result.length = pathLength(result.points);
  entry.routes.set(key, result);
  return result;
}

// Sustained speed from the real stamina rules in src/player.js:109-121, using the
// best repeating cycle (drain fully, recover through exhaustion, refill).
export function sprintCycleSpeed({ walk = PLAYER.walk, sprint = PLAYER.sprint, drain = PLAYER.staminaSeconds, regen = PLAYER.staminaRegenSeconds } = {}) {
  const exhaustedSeconds = 0.35 * regen, refillSeconds = 0.65 * regen;
  const metres = sprint * drain + walk * 0.8 * exhaustedSeconds + walk * refillSeconds;
  return metres / (drain + exhaustedSeconds + refillSeconds);
}

// Same construction as src/game.js:26-31 minus the renderer/network objects.
export function createRound({ seed = 31415, players = 1, useCatalog = true, roundId = `c5-${seed}-${players}` } = {}) {
  const entry = realLevel(seed);
  const { level, rawAnchors, world } = entry;
  const anchors = economyAnchors(rawAnchors, street);
  const fuelSites = buildMiquangFuelAnchors(level, rawAnchors);
  const trial = useCatalog ? selectCatalogTrial(catalogModule) : {};
  const playerIds = Array.from({ length: players }, (_, i) => `p${i}`);
  const g = new GameAuthority({ seed, roundId, playerIds, anchors, catalog: trial.catalog, recipe: trial.recipe, modules: { economy, ritual, street, worldFuel }, world });
  g.isHost = true;
  const seeded = worldFuel.seedWorldFuelOnce(g.run.economy, { sites: fuelSites, context: { roundId, now: g.now, approvedFuelSiteIds: fuelSites.map(s => s.id) }, seedWorldFuelDrops: economy.seedWorldFuelDrops });
  if (!seeded.accepted) throw new Error(`world fuel refused: ${seeded.reason}`);
  g.run.economy = seeded.state;
  playerIds.forEach((id, i) => {
    const o = partySpawnOffset(i), pose = { x: level.spawn.x + o.x, z: level.spawn.z + o.z };
    level.collide(pose, PLAYER.radius);
    Object.assign(g.run.players[id], pose, { yaw: 0, pitch: 0, flash: true, speed: 0, poseSeq: 0 });
  });
  g.tick(0);
  const validators = createSectionValidators({ anchors, playerIds, streetVersion: street.STREET_VERSION, fuelSites, networkValidators: network });
  return { g, entry, anchors, rawAnchors, fuelSites, playerIds, validators, ledger: createLedger(), rejections: {} };
}

export function validateSnapshot(round) {
  return network.validateSnapshotEnvelope(network.makeSnapshotEnvelope(round.g.snapshot()), { sectionValidators: round.validators });
}

// Cash ledger built from the module's own receipts, so conservation is checked
// against what the reducers said happened rather than what the script intended.
function createLedger() { return { seen: new Set(), in: 0, out: 0, sold: 0, bought: {} }; }
export function syncLedger(round) {
  const { g, ledger } = round;
  for (const r of g.run.economy.receipts) {
    if (ledger.seen.has(r.id)) continue;
    ledger.seen.add(r.id);
    if (r.kind === 'cash_pickup') ledger.in += 0;
    if (r.kind === 'shop_buy' || r.kind === 'vendor_buy') { ledger.out += r.amount; ledger.bought[r.itemId] = (ledger.bought[r.itemId] || 0) + r.qty; }
    if (r.kind === 'water_sale') ledger.sold += r.amount;
  }
}
export const walletTotal = g => Object.values(g.run.economy.wallets).reduce((a, b) => a + b, 0);
export const droppedCash = g => Object.values(g.run.economy.drops).reduce((a, d) => a + (d.itemId === null ? d.qty : 0), 0);
export const heldCount = (g, itemId) => Object.values(g.run.economy.inventories).reduce((a, inv) => a + (inv[itemId] || 0), 0);
export const droppedCount = (g, itemId) => Object.values(g.run.economy.drops).reduce((a, d) => a + (d.itemId === itemId ? d.qty : 0), 0);
export const itemsAnywhere = (g, itemId) => heldCount(g, itemId) + droppedCount(g, itemId);

let serial = 0;
export function act(round, actorId, action, extra = {}) {
  const { g } = round;
  const economic = ['cash_pickup', 'shop_buy', 'vendor_buy', 'offer_water', 'trade_reply', 'drop_item', 'take_item', 'transfer_cash'].includes(action.kind);
  return g.action(actorId, { version: MIQUANG_VERSION, roundId: g.run.roundId, actionId: `h${++serial}`, ...(economic ? { expectedRevision: g.run.economy.revision } : {}), ...action, ...extra });
}

// A cooperative player. Scripts are generators; each yield is one host tick.
export class Bot {
  constructor(round, id, { speed = WALK } = {}) { Object.assign(this, { round, id, speed, holding: false, path: null, log: [], walked: 0 }); }
  get g() { return this.round.g; }
  get me() { return this.g.run.players[this.id]; }
  get x() { return this.me.x; }
  get z() { return this.me.z; }
  get inv() { return this.g.run.economy.inventories[this.id] || {}; }
  get wallet() { return this.g.run.economy.wallets[this.id] || 0; }
  get recovering() { return this.me.recoverUntil > this.g.now; }
  note(event, data = {}) { this.log.push({ at: +(this.g.now / 1000).toFixed(2), actor: this.id, event, ...data }); }
  syncPose() { if (!this.recovering) this.g.setPose(this.id, { x: this.x, z: this.z, holding: this.holding }); }
  // The real convoy telegraph: while it is approaching or passing, anyone close
  // to its lane steps to the host's own escape query and waits it out. A human
  // does this from the audible warning; without it the script just gets run over.
  convoyLaneDistance() {
    const street = this.g.run.street, c = street.convoy;
    if (!['approaching', 'passing'].includes(c.state)) return Infinity;
    const pts = street.routes.convoys[c.route].points;
    return Math.min(...pts.slice(1).map((p, i) => segmentDistance(this.me, pts[i], p)));
  }
  *dodgeConvoy() {
    if (this.convoyLaneDistance() > 6) return false;
    const street = this.g.run.street, c = street.convoy, route = street.routes.convoys[c.route];
    const spot = this.round.entry.world.escapeFor(this.me, route);
    this.note('convoy_dodge', { from: { x: this.x, z: this.z }, spot });
    if (spot) {
      while (dist(this.me, spot) > 0.05 && !this.recovering) {
        const d = dist(this.me, spot), step = Math.min(this.speed * DT, d);
        this.g.setPose(this.id, { x: this.x + (spot.x - this.x) / d * step, z: this.z + (spot.z - this.z) / d * step, holding: false });
        yield;
      }
    }
    while (['approaching', 'passing'].includes(this.g.run.street.convoy.state)) { this.syncPose(); yield; }
    return true;
  }
  *waitMs(ms) { const end = this.g.now + ms; while (this.g.now < end) { this.syncPose(); yield; } }
  *until(check, timeoutMs = 600000) { const end = this.g.now + timeoutMs; while (!check()) { if (this.g.now >= end) throw new Error(`${this.id} timed out waiting: ${check}`); this.syncPose(); yield; } this.syncPose(); }
  // Walks the real route at the real speed, one host tick at a time.
  *walkTo(target, tolerance = 0.25) {
    for (let attempt = 0; attempt < 64; attempt++) {
      while (this.recovering) yield;
      if (dist(this.me, target) <= tolerance) return;
      const found = route(this.round.entry, { x: this.x, z: this.z }, target);
      if (!found) throw new Error(`${this.id}: no route ${this.x},${this.z} -> ${target.x},${target.z}`);
      let interrupted = false;
      for (const point of found.points.slice(1)) {
        while (dist(this.me, point) > 1e-3) {
          if (this.recovering) { interrupted = true; break; }
          if (yield* this.dodgeConvoy()) { interrupted = true; break; }
          const step = Math.min(this.speed * DT, dist(this.me, point));
          const d = dist(this.me, point), nx = this.x + (point.x - this.x) / d * step, nz = this.z + (point.z - this.z) / d * step;
          this.walked += step;
          this.g.setPose(this.id, { x: nx, z: nz, holding: this.holding });
          yield;
        }
        if (interrupted) break;
      }
      if (!interrupted) return;
    }
    throw new Error(`${this.id}: walk interrupted too often`);
  }
  // Issues an intent with the live revision and retries only the real
  // transient rejections, always as a brand-new action like a UI re-click.
  *do(action, { retry = ['cooldown', 'stale_revision'], tries = 40 } = {}) {
    let last;
    for (let i = 0; i < tries; i++) {
      this.syncPose();
      last = act(this.round, this.id, action);
      if (!last.accepted) (this.round.rejections[last.reason] = (this.round.rejections[last.reason] || 0) + 1);
      if (last.accepted || !retry.includes(last.reason)) break;
      this.syncPose();
      yield;
    }
    this.note(action.kind, { ...action, accepted: last.accepted, reason: last.reason });
    return last;
  }
  *must(action, options) {
    const r = yield* this.do(action, options);
    if (!r.accepted) throw new Error(`${this.id} ${JSON.stringify(action)} rejected: ${r.reason} @${this.g.now}`);
    return r;
  }
}

// One tick: every bot script advances once, then the real host tick runs.
export function runBots(round, scripts, { maxMs = 3_600_000, after } = {}) {
  const { g } = round;
  const live = scripts.map(s => ({ s, done: false }));
  while (g.now < maxMs && !g.terminal && live.some(x => !x.done)) {
    for (const entry of live) {
      if (entry.done) continue;
      const step = entry.s.next();
      if (step.done) entry.done = true;
    }
    if (!g.tick(DT)) throw new Error('tick refused');
    syncLedger(round);
    after?.();
  }
  syncLedger(round);
  return { finishedAll: live.every(x => x.done), terminal: g.terminal, phase: g.run.phase, seconds: g.now / 1000 };
}

// Shared anchor lookups.
export const shop = (round, id) => round.anchors.shops.find(s => s.id === id);
export const shopSpot = (round, id) => shop(round, id).approach;
export const cashSpot = (round, id) => { const c = round.anchors.cashSites.find(s => s.id === id); return { x: c.x, z: c.z }; };
export const kitchenSpot = (round, id = 'kitchen-0') => { const k = round.anchors.kitchenSites.find(s => s.id === id); return { x: k.x, z: k.z }; };
export const altarSpot = round => round.anchors.altar.approach;
