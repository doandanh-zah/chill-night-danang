import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { createRitual, reduceRitual, ritualSnapshot, getObjectives, ALTAR_ITEMS } from '../src/miquang/ritual/state.js';

// Fixture anchors are NOT real city reachability evidence. S01 owns that check.
const anchors = { kitchenSites: [{ id: 'kitchen-test', x: 0, z: 0, approach: { x: 0, z: 1 } }], altar: { x: 20, z: 20, heading: .4, approach: { x: 20, z: 21 } } };
// Standalone fixture follows S07 six-slot transaction contract. Set env to run real S07.
const applyTx = process.env.S08_ECONOMY_MODULE ? (await import(pathToFileURL(process.env.S08_ECONOMY_MODULE))).applyInventoryTransaction : (economy, { take, give }) => {
  const next = structuredClone(economy);
  for (const { ownerId, itemId, qty } of take) { if ((next.inventories[ownerId]?.[itemId] ?? 0) < qty) return { accepted: false, state: economy }; next.inventories[ownerId][itemId] -= qty; if (!next.inventories[ownerId][itemId]) delete next.inventories[ownerId][itemId]; }
  for (const { ownerId, itemId, qty } of give) next.inventories[ownerId][itemId] = (next.inventories[ownerId][itemId] ?? 0) + qty;
  if (Object.values(next.inventories).some(i => Object.keys(i).length > 6)) return { accepted: false, state: economy };
  next.revision++; return { accepted: true, state: next };
};
const freeze = o => { if (o && typeof o === 'object') { Object.freeze(o); for (const v of Object.values(o)) freeze(v); } return o; };
function harness(count = 1) {
  const ids = Array.from({ length: count }, (_, i) => `p${i}`);
  let ritual = createRitual({ seed: 7, anchors }), economy = { revision: 0, inventories: Object.fromEntries(ids.map(id => [id, {}])) }, now = 0, serial = 0, phase = 'explore';
  const alive = [...ids], pos = Object.fromEntries(ids.map(id => [id, { x: 0, z: 1 }]));
  const held = [];
  function issue(kind, payload = {}, actor = ids[0], overrides = {}) {
    const action = { roundId: 'round-A', actionId: `action-${++serial}`, kind, ...payload };
    const context = { now, roundId: 'round-A', phase, alivePlayers: alive, playerPos: pos[actor], playerPositions: pos, interactingActorIds: held, hostTick: kind === 'tick' || kind === 'abort', getItemCount: (id, item) => economy.inventories[id]?.[item] ?? 0, ...overrides };
    const before = JSON.stringify(ritual); freeze(ritual);
    const plan = reduceRitual(ritual, actor, action, context);
    assert.equal(JSON.stringify(ritual), before, 'reducer mutated input');
    if (plan.accepted) {
      const tx = applyTx(economy, { take: plan.consume, give: plan.grant });
      if (!tx.accepted) return { ...plan, accepted: false, reason: 'inventory_transaction_rejected' };
      ritual = plan.state; economy = tx.state;
    }
    return { ...plan, action, context };
  }
  return { ids, alive, pos, held, issue, get ritual() { return ritual; }, get economy() { return economy; }, set phase(p) { phase = p; }, advance(ms) { now += ms; }, supply(item, actor = ids[0], qty = 1) { economy.inventories[actor][item] = qty; assert(Object.keys(economy.inventories[actor]).length <= 6); }, atAltar(actor = ids[0]) { pos[actor] = { ...anchors.altar.approach }; }, atKitchen(actor = ids[0]) { pos[actor] = { ...anchors.kitchenSites[0].approach }; } };
}
const ok = result => assert.equal(result.accepted, true, result.reason);
function cook(h, fuel = 'firewood', onCook = () => {}, serveMeal = true) {
  let turn = 0;
  const doItem = (kind, itemId, payload = {}) => { const actor = h.ids[turn++ % h.ids.length]; h.atKitchen(actor); h.supply(itemId, actor); ok(h.issue(kind, { itemId, ...payload }, actor)); };
  doItem('place_stove', 'stove_frame', { siteId: 'kitchen-test' }); doItem('place_pot', 'pot'); doItem('add_fuel', fuel);
  doItem('light_stove', 'lighter');
  for (const item of h.ritual.recipe.stock) doItem('add_ingredient', item);
  h.atKitchen(); ok(h.issue('cook_start')); onCook(); h.advance(45000); ok(h.issue('tick'));
  assert.equal(h.ritual.kitchen.stage, 'assembly');
  for (const item of h.ritual.recipe.garnish) doItem('add_ingredient', item);
  h.atKitchen(); ok(h.issue('cook_start')); h.advance(8000); ok(h.issue('tick')); if (serveMeal) doItem('serve', 'bowl_set');
}
function altar(h) {
  for (let i = 0; i < ALTAR_ITEMS.length; i++) { const actor = h.ids[i % h.ids.length]; h.atAltar(actor); h.supply(ALTAR_ITEMS[i], actor); ok(h.issue('place_altar', { itemId: ALTAR_ITEMS[i] }, actor)); }
}
function offerings(h, mealActor) {
  h.atAltar(mealActor); ok(h.issue('place_offering', { itemId: 'mi_quang' }, mealActor));
  h.atAltar(); h.supply('banh_bao'); ok(h.issue('place_offering', { itemId: 'banh_bao' }));
}
function fullReady(h) {
  cook(h, 'firewood', () => altar(h));
  const mealActor = h.ids.find(id => h.economy.inventories[id].mi_quang);
  offerings(h, mealActor);
}
function hold(h) {
  h.atAltar(); ok(h.issue('ritual_start')); h.held.push(h.ids[0]);
  let wins = [];
  for (let i = 0; i < 24; i++) { h.advance(250); const r = h.issue('tick'); ok(r); wins.push(...r.events.filter(e => e.kind === 'won_requested')); }
  return wins;
}

test('solo entire loop with independent altar during cook and exactly one win', () => {
  const h = harness(); fullReady(h);
  assert.equal(h.ritual.kitchen.served, true); assert.equal(h.ritual.altar.offerings.length, 2);
  assert.equal(getObjectives(h.ritual).final.ready, true);
  const wins = hold(h); assert.equal(wins.length, 1); assert.equal(wins[0].eventId, 'ritual:round-A');
  h.advance(250); assert.equal(h.issue('tick').reason, 'already_complete');
  assert(!('teamLives' in h.ritual));
  assert.equal(h.economy.inventories.p0.mi_quang, undefined);
});

test('eight players can contribute in serialized concurrent host order without double consume', () => {
  const h = harness(8); cook(h, 'charcoal', () => altar(h));
  const mealActor = h.ids.find(id => h.economy.inventories[id].mi_quang); offerings(h, mealActor);
  for (const id of h.ids) { h.atAltar(id); h.supply('flowers', id); assert.equal(h.issue('place_altar', { itemId: 'flowers' }, id).reason, 'already_placed'); assert.equal(h.economy.inventories[id].flowers, 1); }
  assert.equal(hold(h).length, 1);
});

test('round/action/pose/time/health/phase validation is fail-closed', () => {
  const h = harness(); h.supply('stove_frame');
  assert.equal(h.issue('place_stove', { siteId: 'kitchen-test' }, 'p0', { playerPos: undefined }).reason, 'missing_authority');
  assert.equal(h.issue('place_stove', { siteId: 'kitchen-test' }, 'p0', { playerPos: { x: 99, z: 99 } }).reason, 'out_of_range');
  assert.equal(h.issue('place_stove', { siteId: 'kitchen-test' }, 'p0', { alivePlayers: [] }).reason, 'missing_authority');
  assert.equal(h.issue('place_stove', { siteId: 'kitchen-test' }, 'p0', { roundId: 'old' }).reason, 'stale_round');
  assert.equal(h.issue('place_stove', { siteId: 'kitchen-test' }, 'p0', { phase: 'lost' }).reason, 'round_inactive');
  const accepted = h.issue('place_stove', { siteId: 'kitchen-test' }); ok(accepted);
  assert.equal(reduceRitual(h.ritual, 'p0', accepted.action, accepted.context).reason, 'duplicate_action');
  assert.equal(h.issue('tick', {}, null, { hostTick: false }).reason, 'missing_authority');
  assert.equal(h.issue('tick', {}, null, { now: NaN }).reason, 'invalid_time');
  h.advance(50); ok(h.issue('tick')); assert.equal(h.issue('tick', {}, null, { now: 49 }).reason, 'invalid_time');
  assert.equal(h.issue('place_pot', {}, 'p0', { getItemCount: undefined }).reason, 'missing_item');
});

test('no timing shortcut, no incomplete altar win, abort/release/disconnect/restart safely', () => {
  const h = harness(); assert.equal(h.issue('ritual_start').reason, 'out_of_range');
  h.atAltar(); assert.equal(h.issue('ritual_start').reason, 'not_ready');
  fullReady(h); h.atAltar(); ok(h.issue('ritual_start')); h.held.push('p0');
  h.advance(60000); ok(h.issue('tick')); assert.equal(h.ritual.final.actorId, null);
  ok(h.issue('ritual_start')); h.advance(250); h.held.length = 0; ok(h.issue('tick')); assert.equal(h.ritual.final.elapsed, 0);
  ok(h.issue('ritual_start')); h.held.push('p0'); h.advance(250); h.pos.p0 = { x: 0, z: 0 }; ok(h.issue('tick')); assert.equal(h.ritual.final.actorId, null);
  h.atAltar(); ok(h.issue('ritual_start')); h.alive.length = 0; h.advance(250); ok(h.issue('tick')); assert.equal(h.ritual.final.actorId, null);
  h.alive.push('p0'); ok(h.issue('ritual_start')); ok(h.issue('abort')); assert.equal(h.ritual.final.actorId, null);
  h.held.length = 0; assert.equal(hold(h).length, 1);
});

test('inventory plans never commit on transaction failure or missing ingredients', () => {
  const h = harness(); h.supply('stove_frame');
  assert.equal(h.issue('place_stove', { siteId: 'kitchen-test' }, 'p0', { getItemCount: () => 0 }).reason, 'missing_item');
  assert.equal(h.ritual.kitchen.stove, false); assert.equal(h.economy.inventories.p0.stove_frame, 1);
  // Stale inventory observation yields a plan but S07 rejects it: neither state advances.
  delete h.economy.inventories.p0.stove_frame;
  assert.equal(h.issue('place_stove', { siteId: 'kitchen-test' }, 'p0', { getItemCount: () => 1 }).reason, 'inventory_transaction_rejected');
  assert.equal(h.ritual.revision, 0);
  h.supply('stove_frame'); ok(h.issue('place_stove', { siteId: 'kitchen-test' }));
  assert.equal(h.issue('cook_start').reason, 'not_ready');
  h.supply('pot'); ok(h.issue('place_pot')); h.supply('firewood'); ok(h.issue('add_fuel', { itemId: 'firewood' })); h.supply('lighter'); ok(h.issue('light_stove'));
  assert.equal(h.issue('cook_start').reason, 'missing_ingredients');
  assert.equal(h.issue('add_fuel', { itemId: 'charcoal' }).reason, 'already_fueled');
});

test('served carrier disconnect recovery preserves meal without a second grant', () => {
  const h = harness(2); cook(h); altar(h);
  const carrier = h.ids.find(id => h.economy.inventories[id].mi_quang), other = h.ids.find(id => id !== carrier);
  // Explicit S07-shaped reachable-drop fixture, not an actual network disconnect.
  const drop = { id: 'recoverable-test', itemId: 'mi_quang', qty: 1, x: 20, z: 21 };
  const remove = applyTx(h.economy, { take: [{ ownerId: carrier, itemId: 'mi_quang', qty: 1 }], give: [] }); assert(remove.accepted);
  Object.assign(h.economy, remove.state); h.alive.splice(h.alive.indexOf(carrier), 1);
  const recover = applyTx(h.economy, { take: [], give: [{ ownerId: other, itemId: drop.itemId, qty: drop.qty }] }); assert(recover.accepted); Object.assign(h.economy, recover.state);
  h.atAltar(other); ok(h.issue('place_offering', { itemId: 'mi_quang' }, other));
  h.atKitchen(other); assert.equal(h.issue('serve', {}, other).reason, 'not_ready');
  assert.equal(h.ritual.altar.offerings.filter(i => i === 'mi_quang').length, 1);
});

test('fresh round reset discards all progress and rejects previous round action', () => {
  const h = harness(); fullReady(h);
  const fresh = createRitual({ anchors }); assert.equal(fresh.kitchen.stove, false); assert.deepEqual(fresh.altar.offerings, []);
  const r = reduceRitual(fresh, 'p0', { kind: 'ritual_start', actionId: 'old', roundId: 'round-A' }, { roundId: 'round-B', now: 0, phase: 'explore' }); assert.equal(r.reason, 'stale_round');
  const snap = ritualSnapshot(h.ritual); snap.altar.items.length = 0; assert.equal(h.ritual.altar.items.length, 5); assert.doesNotThrow(() => JSON.stringify(snap));
  assert.throws(() => createRitual({ anchors: {} })); assert.throws(() => createRitual({ anchors, recipe: { stockMs: -1 } }));
});

test('bounded CPU ticking and receipts; no autonomous timers or catch-up loops', () => {
  const h = harness(); const begin = performance.now();
  for (let i = 0; i < 3000; i++) { h.advance(100); ok(h.issue('tick')); }
  assert.equal(h.ritual.recentActions.length, 256);
  assert(performance.now() - begin < 10000, '3000 ticks exceeded 10s safety budget');
});

test('independent players using same local action ID can contribute; same actor cannot replay', () => {
  const h = harness(2); h.atAltar('p0'); h.supply('altar_table', 'p0');
  ok(h.issue('place_altar', { itemId: 'altar_table', actionId: 'local-1' }, 'p0'));
  h.atAltar('p1'); h.supply('flowers', 'p1'); ok(h.issue('place_altar', { itemId: 'flowers', actionId: 'local-1' }, 'p1'));
  assert.equal(h.issue('place_altar', { itemId: 'flowers', actionId: 'local-1' }, 'p1').reason, 'duplicate_action');
});

test('full inventory rejects serving atomically, retry works after freeing one slot', () => {
  const h = harness(); cook(h, 'firewood', () => {}, false);
  for (const item of ['bowl_set', 'bottled_water', 'pork', 'shrimp', 'seasoning']) h.supply(item, 'p0', item === 'bowl_set' ? 2 : 1);
  const before = ritualSnapshot(h.ritual); assert.equal(h.issue('serve').reason, 'inventory_transaction_rejected');
  assert.deepEqual(ritualSnapshot(h.ritual), before); assert.equal(h.economy.inventories.p0.bowl_set, 2); assert.equal(h.economy.inventories.p0.mi_quang, undefined);
  delete h.economy.inventories.p0.bottled_water; ok(h.issue('serve')); assert.equal(h.economy.inventories.p0.bowl_set, 1); assert.equal(h.economy.inventories.p0.mi_quang, 1);
});
