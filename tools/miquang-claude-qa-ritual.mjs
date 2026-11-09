// Black-box behavioural cases for S08 (CONTRACT.md §S08), composed with S07's real
// inventory primitive through a labelled host-commit fixture.
import { Suite, load, assert, eq, clone, deepFreeze, blocked, fixtureAnchors } from './miquang-claude-qa-lib.mjs';

export const suite = new Suite('ritual');
const ROUND = 'round-qa-ritual';
const LABEL = 'QA host-commit fixture applying CONTRACT §S08 ordering with real S07 inventory; not S02 code';
const opts = { requires: ['ritual', 'economy'], fixture: LABEL };

async function world(players = ['p1', 'p2']) {
  const R = await load('ritual'), E = await load('economy'), anchors = fixtureAnchors();
  let now = 1000, n = 0;
  const w = {
    R, E, anchors, ritual: R.createRitual({ seed: 7, anchors }), economy: E.createEconomy({ seed: 7, playerIds: players, anchors, roundId: ROUND }),
    alive: [...players], get now() { return now; }, tick(ms = 100) { now += ms; return now; },
    pos(p) { return p === 'altar' ? anchors.altar.approach : anchors.kitchenSites[0].approach; },
    ctx(actor, at, extra = {}) {
      return { now, roundId: ROUND, phase: 'explore', alivePlayers: w.alive, playerPos: at, getItemCount: (o, i) => w.economy.inventories[o]?.[i] ?? 0, ...extra };
    },
    action(kind, payload = {}) { return { roundId: ROUND, actionId: `r${++n}`, kind, ...payload }; },
    // Game's rule: commit ritual ONLY when inventory transaction succeeds.
    submit(actor, action, at) {
      const r = R.reduceRitual(w.ritual, actor, action, w.ctx(actor, at));
      if (!r.accepted) return r;
      const tx = E.applyInventoryTransaction(w.economy, { take: r.consume, give: r.grant });
      if (!tx.accepted) return { accepted: false, reason: tx.reason, txFailed: true, plan: r };
      w.ritual = r.state; w.economy = tx.state; return r;
    },
    do(actor, kind, payload, where = 'kitchen') { w.tick(); return w.submit(actor, w.action(kind, payload), w.pos(where)); },
    give(owner, item, qty = 1) { const r = E.applyInventoryTransaction(w.economy, { give: [{ ownerId: owner, itemId: item, qty }] }); assert(r.accepted, `give ${item}`, r.reason); w.economy = r.state; },
    need(actor, kind, payload, where) { const r = w.do(actor, kind, payload, where); assert(r.accepted, `${kind} ${JSON.stringify(payload ?? {})}`, r.reason); return r; },
    hostTick(actorIds, positions = {}, extra = {}) {
      w.tick(extra.delta ?? 100); const action = w.action('tick');
      const r = R.reduceRitual(w.ritual, null, action, { ...w.ctx(null, undefined, { hostTick: true, interactingActorIds: actorIds, playerPositions: positions }), alivePlayers: extra.alive ?? w.alive });
      if (r.accepted) w.ritual = r.state; return r;
    },
    cookStage() { w.tick(w.ritual.recipe.stockMs + 5); return w.hostTick([]); },
  };
  return w;
}
const place = (w, a, item, kind, payload, where) => { w.give(a, item); return w.need(a, kind, payload ?? { itemId: item }, where); };
function buildKitchen(w, actor = 'p1', fuel = 'firewood') {
  place(w, actor, 'stove_frame', 'place_stove', { siteId: 'kitchen_a' });
  place(w, actor, 'pot', 'place_pot', {});
  place(w, actor, fuel, 'add_fuel');
  w.give(actor, 'lighter'); w.need(actor, 'light_stove', {});
}
function cook(w, actor = 'p1', { fuel } = {}) {
  buildKitchen(w, actor, fuel);
  for (const item of ['bottled_water', 'pork', 'shrimp', 'seasoning']) place(w, actor, item, 'add_ingredient');
  w.need(actor, 'cook_start', {});
  eq(w.ritual.kitchen.stage, 'cooking', 'cooking');
  w.tick(w.ritual.recipe.stockMs + 5); w.hostTick([]);
  eq(w.ritual.kitchen.stage, 'assembly', 'assembly reached');
  for (const item of ['rice_noodles', 'herbs', 'peanuts', 'sesame_cracker']) place(w, actor, item, 'add_ingredient');
  w.need(actor, 'cook_start', {});
  w.tick(w.ritual.recipe.assemblyMs + 5); w.hostTick([]);
  eq(w.ritual.kitchen.stage, 'ready', 'ready');
  w.give(actor, 'bowl_set'); w.need(actor, 'serve', {});
}
function altar(w, actor = 'p2') {
  for (const item of ['altar_table', 'incense', 'candles', 'flowers', 'offering_plate']) place(w, actor, item, 'place_altar', { itemId: item }, 'altar');
}
function offer(w, actor = 'p1') {
  w.give(actor, 'banh_bao');
  w.need(actor, 'place_offering', { itemId: 'banh_bao' }, 'altar');
  w.need(actor, 'place_offering', { itemId: 'mi_quang' }, 'altar');
}
const full = (w, p = 'p1') => { cook(w, p); altar(w, 'p2'); offer(w, p); };
const hold = (w, actor, ms, positions) => {
  w.tick(); const start = w.submit(actor, w.action('ritual_start'), w.pos('altar')); assert(start.accepted, 'ritual_start', start.reason);
  const out = []; for (let e = 0; e < ms; e += 100) { const r = w.hostTick([actor], positions ?? { [actor]: w.pos('altar') }); out.push(r); }
  return out;
};

suite.case('R01', 'Full solo path with firewood reaches one win request', { ...opts, severity: 'critical' }, async () => {
  const w = await world(['p1']); cook(w); altar(w, 'p1'); offer(w, 'p1');
  const wins = hold(w, 'p1', 6100).flatMap(r => r.events ?? []).filter(e => e.kind === 'won_requested');
  eq(wins.length, 1, 'exactly one won request');
});
suite.case('R02', 'Charcoal substitutes firewood end to end', { ...opts, severity: 'critical' }, async () => {
  const w = await world(['p1']); cook(w, 'p1', { fuel: 'charcoal' }); altar(w, 'p1'); offer(w, 'p1');
  const wins = hold(w, 'p1', 6100).flatMap(r => r.events ?? []).filter(e => e.kind === 'won_requested');
  eq(wins.length, 1, 'win reachable on charcoal without firewood');
});
suite.case('R03', 'Each placement happens once; repeated placements cost nothing', { ...opts, severity: 'critical' }, async () => {
  const w = await world(); w.give('p1', 'stove_frame', 3);
  w.need('p1', 'place_stove', { siteId: 'kitchen_a' });
  const r = w.do('p1', 'place_stove', { siteId: 'kitchen_b' });
  eq(r.reason, 'already_placed', 'second stove refused'); eq(w.economy.inventories.p1.stove_frame, 2, 'second stove not consumed');
  w.give('p2', 'pot'); w.give('p1', 'pot');
  w.need('p1', 'place_pot', {});
  eq(w.do('p2', 'place_pot', {}).reason, 'already_placed', 'teammate pot refused'); eq(w.economy.inventories.p2.pot, 1, 'teammate keeps pot');
});
suite.case('R04', 'Replayed actionId cannot double-consume', { ...opts, severity: 'critical' }, async () => {
  const w = await world(); w.give('p1', 'altar_table', 2);
  const a = w.action('place_altar', { itemId: 'altar_table' }); w.tick();
  assert(w.submit('p1', a, w.pos('altar')).accepted, 'first');
  w.tick(); const r = w.submit('p1', a, w.pos('altar')); eq(r.reason, 'duplicate_action', 'replay refused');
  eq(w.economy.inventories.p1.altar_table, 1, 'consumed once');
});
suite.case('R05', 'Failed inventory transaction leaves ritual untouched and is retryable', { ...opts, severity: 'critical' }, async () => {
  const v = await world(['p1']); // stops short of serve, so serve can be made to fail
  buildKitchen(v);
  for (const item of ['bottled_water', 'pork', 'shrimp', 'seasoning']) place(v, 'p1', item, 'add_ingredient');
  v.need('p1', 'cook_start', {}); v.tick(v.ritual.recipe.stockMs + 5); v.hostTick([]);
  for (const item of ['rice_noodles', 'herbs', 'peanuts', 'sesame_cracker']) place(v, 'p1', item, 'add_ingredient');
  v.need('p1', 'cook_start', {}); v.tick(v.ritual.recipe.assemblyMs + 5); v.hostTick([]);
  // Two bowls keep the bowl stack after one is taken, so the meal needs a 7th slot.
  v.give('p1', 'bowl_set', 2);
  for (const item of ['incense', 'candles', 'flowers', 'firewood']) v.give('p1', item); // lighter + bowl_set + these 4 = 6 slots
  const before = clone(v.ritual), inv = clone(v.economy);
  const action = v.action('serve'); v.tick();
  const r = v.submit('p1', action, v.pos('kitchen'));
  assert(!r.accepted && r.txFailed, 'full inventory rejects the combined plan', r);
  eq(v.ritual, before, 'ritual not advanced'); eq(v.economy.inventories, inv.inventories, 'nothing consumed');
  v.economy = v.E.applyInventoryTransaction(v.economy, { take: [{ ownerId: 'p1', itemId: 'incense', qty: 1 }] }).state;
  v.tick(); const ok = v.submit('p1', action, v.pos('kitchen'));
  assert(ok.accepted, 'same actionId retry after failed commit', ok.reason);
  eq(v.economy.inventories.p1.mi_quang, 1, 'exactly one meal'); eq(v.economy.inventories.p1.bowl_set, 1, 'one bowl consumed');
});
suite.case('R06', 'Kitchen and altar progress independently and timers run unattended', { ...opts, severity: 'high' }, async () => {
  const w = await world();
  buildKitchen(w, 'p1');
  for (const item of ['bottled_water', 'pork', 'shrimp', 'seasoning']) place(w, 'p1', item, 'add_ingredient');
  w.need('p1', 'cook_start', {});
  altar(w, 'p2');
  assert(w.ritual.altar.items.length === 5, 'altar completed during cooking');
  w.tick(w.ritual.recipe.stockMs + 5); w.hostTick([]);
  eq(w.ritual.kitchen.stage, 'assembly', 'cooking finished with nobody at the pot');
});
suite.case('R07', 'Interleaved two-player placements stay consistent', { ...opts, severity: 'high' }, async () => {
  const w = await world();
  w.give('p1', 'stove_frame'); w.need('p1', 'place_stove', { siteId: 'kitchen_a' });
  for (const [actor, item, kind, payload, where] of [['p2', 'altar_table', 'place_altar', { itemId: 'altar_table' }, 'altar'], ['p1', 'pot', 'place_pot', {}, 'kitchen'], ['p2', 'incense', 'place_altar', { itemId: 'incense' }, 'altar'], ['p1', 'firewood', 'add_fuel', { itemId: 'firewood' }, 'kitchen']]) { place(w, actor, item, kind, payload, where); }
  eq(w.ritual.altar.items, ['altar_table', 'incense'], 'altar'); eq(w.ritual.kitchen.fuel, 'firewood', 'fuel');
});
suite.case('R08', 'Only one fuel is needed or accepted', { ...opts, severity: 'high' }, async () => {
  const w = await world(['p1']); w.give('p1', 'stove_frame'); w.need('p1', 'place_stove', { siteId: 'kitchen_a' });
  place(w, 'p1', 'firewood', 'add_fuel'); w.give('p1', 'charcoal');
  eq(w.do('p1', 'add_fuel', { itemId: 'charcoal' }).reason, 'already_fueled', 'second fuel refused');
  eq(w.economy.inventories.p1.charcoal, 1, 'second fuel retained');
});
suite.case('R09', 'Carrier leaves mid final hold: cancels, nobody wins, teammates can redo', { ...opts, severity: 'critical' }, async () => {
  const w = await world(); full(w);
  hold(w, 'p1', 3000);
  w.alive = ['p2'];
  const r = w.hostTick(['p1'], { p1: w.pos('altar') }, { alive: ['p2'] });
  assert(r.accepted && r.events.some(e => e.kind === 'ritual_interrupted'), 'hold interrupted when holder leaves', r);
  eq(w.ritual.final.actorId, null, 'hold cleared'); assert(!w.ritual.final.requested, 'no win');
  const wins = hold(w, 'p2', 6100, { p2: w.pos('altar') }).flatMap(x => x.events ?? []).filter(e => e.kind === 'won_requested');
  eq(wins.length, 1, 'remaining teammate completes');
});
suite.case('R10', 'Giant elapsed jump finishes cooking but cannot complete final hold', { ...opts, severity: 'high' }, async () => {
  const w = await world(); full(w);
  w.tick(); assert(w.submit('p1', w.action('ritual_start'), w.pos('altar')).accepted, 'start');
  const r = w.hostTick(['p1'], { p1: w.pos('altar') }, { delta: 3_600_000 });
  assert(r.accepted && !r.events.some(e => e.kind === 'won_requested'), 'hour-long stall does not award hold', r.events);
  assert(!w.ritual.final.requested, 'no win requested');
});
suite.case('R11', 'Hold needs host-observed input and presence; clients cannot run host ticks', { ...opts, severity: 'critical' }, async () => {
  const w = await world(); full(w);
  w.tick(); assert(w.submit('p1', w.action('ritual_start'), w.pos('altar')).accepted, 'start');
  let r = w.hostTick([], { p1: w.pos('altar') }); assert(r.events.some(e => e.kind === 'ritual_interrupted'), 'released input cancels', r.events);
  w.tick(); assert(w.submit('p1', w.action('ritual_start'), w.pos('altar')).accepted, 'restart');
  r = w.hostTick(['p1'], { p1: { x: 500, z: 500 } }); assert(r.events.some(e => e.kind === 'ritual_interrupted'), 'walking away cancels', r.events);
  w.tick();
  const client = w.R.reduceRitual(w.ritual, 'p1', w.action('tick'), w.ctx('p1', w.pos('altar')));
  eq(client.reason, 'missing_authority', 'client tick refused');
});
suite.case('R12', 'Win latches: no second request and no further actions', { ...opts, severity: 'critical' }, async () => {
  const w = await world(); full(w); hold(w, 'p1', 6100);
  assert(w.ritual.final.requested, 'requested');
  const r = w.hostTick(['p1'], { p1: w.pos('altar') });
  assert(!r.accepted, 'subsequent tick refused', r); assert(!(r.events ?? []).length, 'no repeated event');
  const late = w.do('p2', 'place_altar', { itemId: 'incense' }, 'altar'); assert(!late.accepted, 'late action refused', late);
});
suite.case('R13', 'Snapshot is JSON-safe data without host secrets', { ...opts, severity: 'medium' }, async () => {
  const w = await world(); cook(w);
  const snap = w.R.ritualSnapshot(w.ritual), text = JSON.stringify(snap);
  eq(JSON.parse(text), snap, 'round-trips as JSON');
  assert(!('seed' in snap) && !('recentActions' in snap), 'no seed/dedupe cache in snapshot', Object.keys(snap));
});
suite.case('R14', 'Bad setup fails closed: no guessed anchors, no recipe-swapped IDs', { ...opts, severity: 'high' }, async () => {
  const R = await load('ritual'), anchors = fixtureAnchors();
  const throws = fn => { try { fn(); return false; } catch { return true; } };
  assert(throws(() => R.createRitual({ seed: 1, anchors: { ...anchors, kitchenSites: [] } })), 'needs kitchen anchors');
  assert(throws(() => R.createRitual({ seed: 1, anchors: { ...anchors, altar: null } })), 'needs altar');
  assert(throws(() => R.createRitual({ seed: 1, anchors, recipe: { stock: ['pork'] } })), 'recipe items frozen');
  assert(throws(() => R.createRitual({ seed: 1, anchors, recipe: { stockMs: 0 } })), 'durations bounded');
});
suite.case('R15', 'Cooked meal survives carrier loss and reaches the altar', { ...opts, severity: 'critical' }, async () => {
  const w = await world(['p1', 'p2']); cook(w, 'p1'); altar(w, 'p2');
  eq(w.economy.inventories.p1.mi_quang, 1, 'p1 carries meal'); w.tick();
  const lost = w.E.recoverPlayerEconomy(w.economy, 'p1', { now: w.now, roundId: ROUND }, { disconnect: true });
  assert(lost.accepted, 'recover', lost.reason); w.economy = lost.state; w.alive = ['p2'];
  const drop = Object.values(w.economy.drops).find(d => d.itemId === 'mi_quang'); assert(drop, 'meal dropped', w.economy.drops);
  w.tick();
  const take = w.E.reduceEconomy(w.economy, 'p2', { kind: 'take_item', roundId: ROUND, actionId: 'take-meal', expectedRevision: w.economy.revision, dropId: drop.id, qty: 1 }, { now: w.now, roundId: ROUND, alivePlayers: ['p2'], playerPos: { x: 0, z: 0 }, nearDropIds: [drop.id] });
  assert(take.accepted, 'teammate takes meal', take.reason); w.economy = take.state;
  offer(w, 'p2');
  eq(w.R.getObjectives(w.ritual).final.ready, true, 'final ready after recovery');
});
suite.case('R16', 'Reducer does not mutate frozen input', { ...opts, severity: 'high' }, async () => {
  const w = await world(); const frozen = deepFreeze(clone(w.ritual)); w.give('p1', 'stove_frame'); w.tick();
  const r = w.R.reduceRitual(frozen, 'p1', w.action('place_stove', { siteId: 'kitchen_a' }), w.ctx('p1', w.pos('kitchen')));
  assert(r.accepted, 'accepted on frozen input', r.reason);
});
suite.case('R17', 'Offering guards: plate first; meal must be cooked by this kitchen', { ...opts, severity: 'high' }, async () => {
  const w = await world(); w.give('p1', 'mi_quang'); w.give('p1', 'altar_table'); w.need('p1', 'place_altar', { itemId: 'altar_table' }, 'altar');
  eq(w.do('p1', 'place_offering', { itemId: 'mi_quang' }, 'altar').reason, 'plate_required', 'plate required');
  w.give('p1', 'offering_plate'); w.need('p1', 'place_altar', { itemId: 'offering_plate' }, 'altar');
  eq(w.do('p1', 'place_offering', { itemId: 'mi_quang' }, 'altar').reason, 'meal_not_cooked', 'uncooked meal refused');
  eq(w.economy.inventories.p1.mi_quang, 1, 'not consumed');
});
suite.case('R18', 'Non-monotonic host time and foreign rounds refused', { ...opts, severity: 'high' }, async () => {
  const w = await world(); w.give('p1', 'stove_frame'); w.need('p1', 'place_stove', { siteId: 'kitchen_a' });
  const old = w.R.reduceRitual(w.ritual, 'p1', w.action('place_pot'), { ...w.ctx('p1', w.pos('kitchen')), now: 1 });
  eq(old.reason, 'invalid_time', 'clock moved backward');
  const foreign = w.R.reduceRitual(w.ritual, 'p1', { ...w.action('place_pot'), roundId: 'round-other' }, w.ctx('p1', w.pos('kitchen')));
  eq(foreign.reason, 'stale_round', 'other round');
});
