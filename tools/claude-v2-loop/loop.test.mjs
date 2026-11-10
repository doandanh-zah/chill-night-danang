// C5 loop acceptance. Every "win" below is a CPU reducer simulation through the
// real GameAuthority, reducers, map and navigation. It is not a browser win.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameAuthority } from '../../src/miquang/gameplay/authority.js';
import { LIMITS } from '../../src/miquang/economy/catalog.js';
import { createEconomy, recoverPlayerEconomy, FIXTURE_ANCHORS } from '../../src/miquang/economy/index.js';
import { touristValuation } from '../../src/miquang/economy/catalog.js';
import { CLAUDE_CATALOG, TEAM_SHOPPING_LIST } from '../../src/miquang/claude/catalog/index.js';
import { ITEM_IDS, ACTION_KINDS } from '../../src/miquang/contract.js';
import * as THREE from 'three';
import { createEconomyView, ECONOMY_VIEW_LIMITS } from '../../src/miquang/city/economy-view.js';
import { Bot, DT, act, altarSpot, cashSpot, createRound, dist, droppedCount, heldCount, itemsAnywhere, kitchenSpot, route, runBots, shop, shopSpot, syncLedger, validateSnapshot, walletTotal, droppedCash } from './harness.mjs';
import { ALTAR, FUEL_ROUTES, GARNISH, KIT, STOCK, WEST, buildPartyPlan, recoverPile, soloChain } from './scripts.mjs';
import { fuzzRound, missingRequirements, remainingRequirements } from './fuzz.mjs';

// Same DOM-free shim as tools/s02-capture-game.test.mjs: only the host handler runs.
globalThis.matchMedia = () => ({ matches: false }); globalThis.window = {};
const { Game } = await import('../../src/game.js');

const assertWon = (round, label) => {
  assert.equal(round.g.run.phase, 'won', `${label}: phase`);
  assert.equal(round.g.endCount, 1, `${label}: exactly one end`);
  assert.equal(round.g.run.ritual.final.requested, true);
  assert.equal(round.g.run.teamLives, 3, `${label}: lives`);
  assert.equal(validateSnapshot(round).accepted, true, `${label}: final snapshot`);
};
const tickFor = (g, ms) => { const end = g.now + ms; while (g.now < end) g.tick(DT); };
const teleport = (round, id, p) => round.g.setPose(id, { x: p.x, z: p.z, holding: false });
// Fixture grant, used only where the rule under test is not how the money was earned.
const grant = (round, id, amount) => { round.g.run.economy.wallets[id] = (round.g.run.economy.wallets[id] || 0) + amount; };
const doAct = (round, id, action) => { const r = act(round, id, action); if (!r.accepted && r.reason === 'cooldown') { tickFor(round.g, 300); return act(round, id, action); } return r; };
const buyAt = (round, id, shopId, itemId, qty = 1) => { teleport(round, id, shopSpot(round, shopId)); const r = doAct(round, id, { kind: 'shop_buy', shopId, itemId, qty }); tickFor(round.g, 300); return r; };
const ritualAt = (round, id, spot, action) => { teleport(round, id, spot); const r = doAct(round, id, action); tickFor(round.g, 300); return r; };
// Fixture-funded fast kitchen and altar, so recovery tests can reach a late state.
function fastPrepare(round, id, { fuel = 'firewood', site = 'kitchen-0', upTo = 'served' } = {}) {
  grant(round, id, 500000);
  const k = kitchenSpot(round, site), a = altarSpot(round);
  const must = r => assert.equal(r.accepted, true, r.reason);
  // Altar first: later the lighter and meal would leave too few of the six slots.
  if (upTo === 'altar') {
    for (const item of ALTAR) must(buyAt(round, id, WEST.altar, item));
    for (const item of ALTAR) must(ritualAt(round, id, a, { kind: 'place_altar', itemId: item }));
  }
  for (const item of ['stove_frame', 'pot', 'lighter', fuel, 'bowl_set']) must(buyAt(round, id, WEST.kitchen, item));
  must(ritualAt(round, id, k, { kind: 'place_stove', siteId: site }));
  must(ritualAt(round, id, k, { kind: 'place_pot' }));
  must(ritualAt(round, id, k, { kind: 'add_fuel', itemId: fuel }));
  must(ritualAt(round, id, k, { kind: 'light_stove' }));
  must(buyAt(round, id, WEST.water, 'bottled_water'));
  for (const item of STOCK) must(buyAt(round, id, WEST.ingredients, item));
  for (const item of ['bottled_water', ...STOCK]) must(ritualAt(round, id, k, { kind: 'add_ingredient', itemId: item }));
  must(ritualAt(round, id, k, { kind: 'cook_start' }));
  // Holding the bowl plus garnish fits; lighter already placed in a slot too.
  tickFor(round.g, 46000);
  assert.equal(round.g.run.ritual.kitchen.stage, 'assembly');
  must(ritualAt(round, id, k, { kind: 'cook_start' }).reason === 'missing_ingredients' ? { accepted: true } : { accepted: false, reason: 'expected missing_ingredients' });
  for (const item of GARNISH) must(buyAt(round, id, WEST.ingredients, item));
  for (const item of GARNISH) must(ritualAt(round, id, k, { kind: 'add_ingredient', itemId: item }));
  must(ritualAt(round, id, k, { kind: 'cook_start' }));
  tickFor(round.g, 9000);
  assert.equal(round.g.run.ritual.kitchen.stage, 'ready');
  if (upTo === 'ready') return;
  must(ritualAt(round, id, k, { kind: 'serve' }));
  assert.equal(heldCount(round.g, 'mi_quang'), 1);
}
const forkRound = round => {
  const { g } = round;
  const fork = Object.create(GameAuthority.prototype);
  Object.assign(fork, g, { run: structuredClone(g.run), actions: new Map(), penalties: new Map(g.penalties), notifications: [] });
  return { ...round, g: fork };
};

// 1. Complete task chain -------------------------------------------------------
for (const fuelRoute of Object.keys(FUEL_ROUTES)) test(`chain, solo, fuel route ${fuelRoute}: one CPU reducer win on real map`, () => {
  const round = createRound({ players: 1 }), bot = new Bot(round, 'p0');
  const result = runBots(round, [soloChain(bot, { fuelRoute })]);
  assertWon(round, fuelRoute);
  const { item, buy } = FUEL_ROUTES[fuelRoute];
  assert.equal(round.g.run.ritual.kitchen.fuel, item);
  assert.equal(round.ledger.bought[item] || 0, buy ? 1 : 0);
  assert.equal(droppedCount(round.g, item), fuelRoute.startsWith('world') ? 3 : 4, 'world piles consumed only by the gathered unit');
  assert.ok(result.seconds > 0);
});

for (const seed of [7, 48271, 2965222949]) test(`chain, solo seed ${seed} (valuation/stock variation): one CPU reducer win`, () => {
  const round = createRound({ players: 1, seed: seed >>> 0, roundId: `c5-seed-${seed}` }), bot = new Bot(round, 'p0');
  runBots(round, [soloChain(bot)]);
  assertWon(round, `seed ${seed}`);
});

// 4. Division of labour --------------------------------------------------------
for (const n of [2, 4, 8]) test(`chain, party of ${n}: one CPU reducer win with parallel roles`, () => {
  const round = createRound({ players: n }), bots = round.playerIds.map(id => new Bot(round, id));
  const plan = buildPartyPlan(round, bots);
  const result = runBots(round, plan.scripts);
  assertWon(round, `party ${n}`);
  assert.ok(result.seconds < 1800);
});

// 2. Money and stock -----------------------------------------------------------
test('money: fixed team recipe costs 112000 plus fuel route, independent of party size', () => {
  const items = CLAUDE_CATALOG.items;
  const fixed = TEAM_SHOPPING_LIST.filter(r => r.itemId).reduce((a, r) => a + items[r.itemId].price * r.qty, 0);
  assert.equal(fixed, 112000);
  assert.equal(fixed + items.firewood.price, 115000);
  assert.equal(fixed + items.charcoal.price, 116000);
});

test('money: selling never loses money at any seeded valuation', () => {
  for (let seed = 0; seed < 512; seed++) for (const t of ['tourist-0', 'tourist-3']) for (let w = 0; w < 8; w++) {
    const v = touristValuation(seed, t, w);
    assert.ok(v >= 9000 && v <= 15000 && v > CLAUDE_CATALOG.items.bottled_water.price, `${seed} ${t} ${w} ${v}`);
  }
});

test('money: cash piles always respawn within 45s and cannot be exhausted', () => {
  const round = createRound({ players: 2 }), { g } = round;
  for (const site of round.anchors.cashSites) { teleport(round, 'p0', site); assert.equal(doAct(round, 'p0', { kind: 'cash_pickup', cashSiteId: site.id }).accepted, true); tickFor(g, 300); }
  assert.equal(walletTotal(g), 30000);
  assert.ok(Object.values(g.run.economy.cashSites).every(s => s.available === false || g.now - 45000 > 0));
  tickFor(g, 45500);
  assert.ok(Object.values(g.run.economy.cashSites).every(s => s.available));
});

test('stock: 512 seeds keep every required item purchasable from every matching shop', () => {
  const { anchors } = createRound({ players: 1 });
  for (let seed = 0; seed < 512; seed++) {
    const shops = createEconomy({ seed, playerIds: ['p0'], catalog: CLAUDE_CATALOG, anchors, roundId: 'c5-stock-check' }).shops;
    for (const req of [...KIT, ...STOCK, ...GARNISH, ...ALTAR, 'bottled_water', 'firewood', 'charcoal', 'banh_bao']) {
      const sellers = Object.values(shops).filter(s => (s.capacity[req] || 0) > 0);
      assert.ok(sellers.length >= 1, `${seed} ${req}`);
    }
  }
});

test('stock: selling out then the 45s restock restores capacity exactly once, no over-sale', () => {
  const round = createRound({ players: 1 }), { g } = round;
  grant(round, 'p0', 300000);
  const e = () => g.run.economy.shops[WEST.water];
  const cap = e().capacity.bottled_water;
  teleport(round, 'p0', shopSpot(round, WEST.water));
  let bought = 0;
  while (e().stock.bottled_water > 0) { const r = doAct(round, 'p0', { kind: 'shop_buy', shopId: WEST.water, itemId: 'bottled_water', qty: 1 }); assert.equal(r.accepted, true, r.reason); bought++; tickFor(g, 300); }
  assert.equal(bought, cap);
  const out = doAct(round, 'p0', { kind: 'shop_buy', shopId: WEST.water, itemId: 'bottled_water', qty: 1 });
  assert.equal(out.reason, 'out_of_stock');
  const at = e().nextRestockAt;
  tickFor(g, Math.max(0, at - g.now) + 200);
  assert.equal(e().stock.bottled_water, cap);
  assert.equal(e().nextRestockAt > at, true);
});

test('invariants: fuzz counts attempted and applied losses separately, from the accepted loss', () => {
  // A constant stream repeats the injected loss with no tick between requests.
  const r = fuzzRound({ seed: 1, players: 1, steps: 5, rng: () => .97 });
  assert.deepEqual(r.failures, []);
  assert.equal(r.counts.deathsAttempted, 5);
  assert.equal(r.counts.deathsApplied, 1);
  assert.deepEqual(r.counts.deathsRefused, { damage_grace: 4 });
  assert.equal(r.penaltiesAccepted, 1, 'authority ledger agrees with the fuzz counter');
});

test('invariants: fuzzed reducers conserve cash and goods and keep everything obtainable', () => {
  for (const [seed, players] of [[1, 1], [2, 2], [3, 4], [4, 8]]) {
    const r = fuzzRound({ seed, players, steps: 1500 });
    assert.deepEqual(r.failures, [], `seed ${seed} players ${players}`);
    assert.ok(r.counts.accepted > 50, `coverage seed ${seed}: ${JSON.stringify(r.counts)}`);
  }
});

// 3. Inventory capacity --------------------------------------------------------
test('capacity: seventh distinct item rejected atomically, cash and stock unchanged', () => {
  const round = createRound({ players: 1 }), { g } = round; grant(round, 'p0', 500000);
  for (const item of ['rice_noodles', 'pork', 'shrimp', 'seasoning', 'herbs', 'peanuts']) assert.equal(buyAt(round, 'p0', WEST.ingredients, item).accepted, true);
  const wallet = g.run.economy.wallets.p0, stock = g.run.economy.shops[WEST.ingredients].stock.sesame_cracker;
  assert.equal(buyAt(round, 'p0', WEST.ingredients, 'sesame_cracker').reason, 'inventory_full');
  assert.equal(g.run.economy.wallets.p0, wallet);
  assert.equal(g.run.economy.shops[WEST.ingredients].stock.sesame_cracker, stock);
});

test('capacity: 20-stack bound holds for repeated purchases and restocks', () => {
  const round = createRound({ players: 1 }), { g } = round; grant(round, 'p0', 500000);
  teleport(round, 'p0', shopSpot(round, WEST.water));
  for (let i = 0; i < 40 && (g.run.economy.inventories.p0.bottled_water || 0) < 20; i++) {
    const r = doAct(round, 'p0', { kind: 'shop_buy', shopId: WEST.water, itemId: 'bottled_water', qty: 1 });
    if (r.reason === 'out_of_stock') { tickFor(g, 46000); teleport(round, 'p0', shopSpot(round, WEST.water)); }
    else tickFor(g, 300);
  }
  assert.equal(g.run.economy.inventories.p0.bottled_water, 20);
  tickFor(g, 46000);
  teleport(round, 'p0', shopSpot(round, WEST.water));
  assert.equal(doAct(round, 'p0', { kind: 'shop_buy', shopId: WEST.water, itemId: 'bottled_water', qty: 1 }).reason, 'stack_full');
});

test('capacity: full bag can still serve the meal (bowl swaps for the meal in one slot)', () => {
  const round = createRound({ players: 2 }), { g } = round;
  fastPrepare(round, 'p0', { upTo: 'ready' });
  assert.ok(g.run.economy.inventories.p0.bowl_set >= 1);
  grant(round, 'p0', 500000);
  for (const item of ['rice_noodles', 'pork', 'shrimp', 'seasoning', 'herbs']) buyAt(round, 'p0', WEST.ingredients, item);
  const before = Object.keys(g.run.economy.inventories.p0).length;
  assert.ok(before <= 6);
  assert.equal(ritualAt(round, 'p0', kitchenSpot(round), { kind: 'serve' }).accepted, true);
  assert.equal(g.run.economy.inventories.p0.mi_quang, 1);
  assert.equal(g.run.economy.inventories.p0.bowl_set, undefined);
});

test('capacity: extra bowl with a full bag fails serve atomically and retries after a drop', () => {
  const round = createRound({ players: 2 }), { g } = round;
  fastPrepare(round, 'p0', { upTo: 'ready' });
  grant(round, 'p0', 500000);
  assert.equal(buyAt(round, 'p0', WEST.fuelShop, 'bowl_set').accepted, true); // the second kitchen-kind stall also sells cookware
  for (const item of ['rice_noodles', 'pork', 'shrimp', 'seasoning', 'herbs']) buyAt(round, 'p0', WEST.ingredients, item);
  while (Object.keys(g.run.economy.inventories.p0).length < 6) buyAt(round, 'p0', WEST.ingredients, 'peanuts');
  const ritualBefore = JSON.stringify(g.run.ritual.kitchen);
  const r = ritualAt(round, 'p0', kitchenSpot(round), { kind: 'serve' });
  assert.equal(r.reason, 'inventory_full');
  assert.equal(JSON.stringify(g.run.ritual.kitchen), ritualBefore);
  teleport(round, 'p0', cashSpot(round, 'cash-0-0'));
  const spare = Object.keys(g.run.economy.inventories.p0).find(i => !['bowl_set', 'lighter'].includes(i));
  const dropped = doAct(round, 'p0', { kind: 'drop_item', itemId: spare, qty: g.run.economy.inventories.p0[spare] });
  assert.equal(dropped.accepted, true, dropped.reason);
  tickFor(g, 300);
  assert.equal(ritualAt(round, 'p0', kitchenSpot(round), { kind: 'serve' }).accepted, true);
  assert.equal(g.run.economy.inventories.p0.mi_quang, 1);
});

test('capacity: goods can only be set down at cash sites, handed over from there', () => {
  const round = createRound({ players: 2 }), { g } = round; grant(round, 'p0', 100000);
  assert.equal(buyAt(round, 'p0', WEST.ingredients, 'pork').accepted, true);
  teleport(round, 'p0', kitchenSpot(round));
  assert.equal(doAct(round, 'p0', { kind: 'drop_item', itemId: 'pork', qty: 1 }).reason, 'unsafe_drop_site');
  teleport(round, 'p0', cashSpot(round, 'cash-0-0'));
  assert.equal(doAct(round, 'p0', { kind: 'drop_item', itemId: 'pork', qty: 1 }).accepted, true);
  const drop = Object.values(g.run.economy.drops).find(d => d.itemId === 'pork');
  teleport(round, 'p1', cashSpot(round, 'cash-0-0'));
  assert.equal(doAct(round, 'p1', { kind: 'take_item', dropId: drop.id, qty: 1 }).accepted, true);
  assert.equal(g.run.economy.inventories.p1.pork, 1);
});

test('capacity: cash transfer is remote and exact', () => {
  const round = createRound({ players: 2 }), { g } = round; grant(round, 'p0', 9000);
  teleport(round, 'p0', kitchenSpot(round)); teleport(round, 'p1', altarSpot(round));
  assert.equal(doAct(round, 'p0', { kind: 'transfer_cash', recipientId: 'p1', amount: 4000 }).accepted, true);
  assert.deepEqual([g.run.economy.wallets.p0, g.run.economy.wallets.p1], [5000, 4000]);
});

// 4. Contention ----------------------------------------------------------------
test('contention: same SKU from one observed revision commits once, then refreshes succeed until stock ends', () => {
  const round = createRound({ players: 8 }), { g } = round;
  for (const id of round.playerIds) { grant(round, id, 100000); teleport(round, id, shopSpot(round, WEST.kitchen)); }
  const expectedRevision = g.run.economy.revision;
  const results = round.playerIds.map(id => act(round, id, { kind: 'shop_buy', shopId: WEST.kitchen, itemId: 'pot', qty: 1, expectedRevision }));
  assert.equal(results.filter(r => r.accepted).length, 1);
  assert.equal(results.filter(r => r.reason === 'stale_revision').length, 7);
  const cap = g.run.economy.shops[WEST.kitchen].capacity.pot;
  let more = 0;
  for (const id of round.playerIds.slice(1)) { tickFor(g, 300); teleport(round, id, shopSpot(round, WEST.kitchen)); if (doAct(round, id, { kind: 'shop_buy', shopId: WEST.kitchen, itemId: 'pot', qty: 1 }).accepted) more++; }
  assert.equal(1 + more, cap);
});

test('contention: eight players at eight different shops/SKUs commute from one revision', () => {
  const round = createRound({ players: 8 }), { g } = round;
  const spots = [[WEST.water, 'bottled_water'], [WEST.ingredients, 'pork'], [WEST.ingredients, 'shrimp'], [WEST.kitchen, 'pot'], [WEST.kitchen, 'lighter'], [WEST.altar, 'incense'], [WEST.altar, 'candles'], [WEST.fuelShop, 'charcoal']];
  round.playerIds.forEach((id, i) => { grant(round, id, 100000); teleport(round, id, shopSpot(round, spots[i][0])); });
  const expectedRevision = g.run.economy.revision;
  const accepted = round.playerIds.map((id, i) => act(round, id, { kind: 'shop_buy', shopId: spots[i][0], itemId: spots[i][1], qty: 1, expectedRevision }).accepted);
  assert.deepEqual(accepted, Array(8).fill(true));
});

test('contention: duplicate kitchen contributions are refused and leave the extra item held', () => {
  const round = createRound({ players: 2 }), { g } = round; grant(round, 'p0', 500000); grant(round, 'p1', 500000);
  const k = kitchenSpot(round);
  fastPrepareKitchenOnly(round, 'p0');
  for (const id of ['p0', 'p1']) assert.equal(buyAt(round, id, WEST.ingredients, 'pork').accepted, true);
  assert.equal(ritualAt(round, 'p0', k, { kind: 'add_ingredient', itemId: 'pork' }).accepted, true);
  assert.equal(ritualAt(round, 'p1', k, { kind: 'add_ingredient', itemId: 'pork' }).reason, 'already_added');
  assert.equal(g.run.economy.inventories.p1.pork, 1);
});
function fastPrepareKitchenOnly(round, id, site = 'kitchen-0') {
  const k = kitchenSpot(round, site);
  for (const item of ['stove_frame', 'pot', 'lighter', 'firewood']) assert.equal(buyAt(round, id, WEST.kitchen, item).accepted, true);
  assert.equal(ritualAt(round, id, k, { kind: 'place_stove', siteId: site }).accepted, true);
  assert.equal(ritualAt(round, id, k, { kind: 'place_pot' }).accepted, true);
  assert.equal(ritualAt(round, id, k, { kind: 'add_fuel', itemId: 'firewood' }).accepted, true);
  assert.equal(ritualAt(round, id, k, { kind: 'light_stove' }).accepted, true);
}

test('contention: one stove, one pot, one final holder', () => {
  const round = createRound({ players: 2 }), { g } = round; grant(round, 'p0', 500000); grant(round, 'p1', 500000);
  fastPrepareKitchenOnly(round, 'p0');
  assert.equal(buyAt(round, 'p1', WEST.fuelShop, 'stove_frame').accepted, true);
  assert.equal(ritualAt(round, 'p1', kitchenSpot(round), { kind: 'place_stove', siteId: 'kitchen-0' }).reason, 'already_placed');
  assert.equal(g.run.economy.inventories.p1.stove_frame, 1);
});

// 5. Recovery ------------------------------------------------------------------
test('recovery: every chain state survives an injected life loss and a disconnect with nothing unobtainable', () => {
  const round = createRound({ players: 4 }), bots = round.playerIds.map(id => new Bot(round, id));
  const plan = buildPartyPlan(round, bots);
  let lastRevision = -1, samples = 0;
  runBots(round, plan.scripts, { after: () => {
    if (round.g.run.economy.revision === lastRevision || round.g.terminal) return;
    lastRevision = round.g.run.economy.revision;
    for (const victim of round.playerIds) {
      const fork = forkRound(round);
      if (fork.g.run.players[victim].recoverUntil > fork.g.now || fork.g.run.players[victim].protectedUntil > fork.g.now) continue;
      fork.g.loseTeamLife({ eventId: `inject:${victim}:${samples}`, reason: 'ghost_capture', actorId: victim, at: fork.g.now });
      assert.deepEqual(missingRequirements(fork.g), [], `capture ${victim} rev ${lastRevision}`);
      assert.equal(validateSnapshot(fork).accepted, true);
      const leave = forkRound(round);
      leave.g.playerUnavailable(victim);
      assert.deepEqual(missingRequirements(leave.g), [], `leave ${victim} rev ${lastRevision}`);
      assert.equal(validateSnapshot(leave).accepted, true);
      samples++;
    }
  } });
  assertWon(round, 'recovery sweep');
  assert.ok(samples > 40, `samples ${samples}`);
});

test('recovery: carrier loses life with goods and cash; pile conserves all and is retrievable by anyone', () => {
  const round = createRound({ players: 2 }), { g } = round; grant(round, 'p0', 50000);
  for (const item of ['pork', 'shrimp', 'seasoning', 'herbs', 'peanuts', 'rice_noodles']) buyAt(round, 'p0', WEST.ingredients, item);
  const heldBefore = Object.entries(g.run.economy.inventories.p0), cashBefore = g.run.economy.wallets.p0;
  g.loseTeamLife({ eventId: 'test:carrier', reason: 'ghost_capture', actorId: 'p0', at: g.now });
  assert.equal(g.run.teamLives, 2);
  assert.deepEqual(g.run.economy.inventories.p0, {});
  assert.equal(g.run.economy.wallets.p0, 0);
  for (const [item, n] of heldBefore) assert.equal(droppedCount(g, item), n);
  assert.equal(droppedCash(g), cashBefore);
  tickFor(g, 300);
  teleport(round, 'p1', cashSpot(round, Object.values(g.run.economy.drops).find(d => d.itemId === 'pork').siteId));
  for (const drop of Object.values(g.run.economy.drops).filter(d => d.itemId === 'pork')) assert.equal(doAct(round, 'p1', { kind: 'take_item', dropId: drop.id, qty: 1 }).accepted, true);
  const cashDrop = Object.values(g.run.economy.drops).find(d => d.itemId === null);
  tickFor(g, 300);
  assert.equal(doAct(round, 'p1', { kind: 'cash_pickup', dropId: cashDrop.id }).accepted, true);
  assert.equal(g.run.economy.wallets.p1, cashBefore);
});

test('recovery: cooked meal carrier captured; meal exists once and is offered after pickup', () => {
  const round = createRound({ players: 2 }), { g } = round;
  fastPrepare(round, 'p0', { upTo: 'altar' });
  assert.equal(heldCount(g, 'mi_quang'), 1);
  g.loseTeamLife({ eventId: 'test:meal', reason: 'ghost_capture', actorId: 'p0', at: g.now });
  assert.equal(droppedCount(g, 'mi_quang'), 1);
  assert.equal(heldCount(g, 'mi_quang'), 0);
  assert.equal(itemsAnywhere(g, 'mi_quang'), 1);
  const drop = Object.values(g.run.economy.drops).find(d => d.itemId === 'mi_quang');
  teleport(round, 'p1', cashSpot(round, drop.siteId));
  assert.equal(doAct(round, 'p1', { kind: 'take_item', dropId: drop.id, qty: 1 }).accepted, true);
  tickFor(g, 300);
  assert.equal(ritualAt(round, 'p1', altarSpot(round), { kind: 'place_offering', itemId: 'mi_quang' }).accepted, true);
  assert.deepEqual(g.run.ritual.altar.offerings, ['mi_quang']);
});

test('recovery: meal carrier disconnects; meal recovered, teammate finishes, rejoin gets a fresh empty bag', () => {
  const round = createRound({ players: 2 }), { g } = round;
  fastPrepare(round, 'p0', { upTo: 'altar' });
  g.playerUnavailable('p0');
  assert.equal(g.run.players.p0.connected, false);
  assert.equal(droppedCount(g, 'mi_quang'), 1);
  assert.equal(g.run.economy.wallets.p0, undefined);
  const drop = Object.values(g.run.economy.drops).find(d => d.itemId === 'mi_quang');
  tickFor(g, 500);
  teleport(round, 'p1', cashSpot(round, drop.siteId));
  assert.equal(doAct(round, 'p1', { kind: 'take_item', dropId: drop.id, qty: 1 }).accepted, true);
  tickFor(g, 300);
  const ledger = () => ({ cash: walletTotal(g) + droppedCash(g), items: Object.fromEntries(ITEM_IDS.map(item => [item, itemsAnywhere(g, item)])), drops: structuredClone(g.run.economy.drops) });
  const beforeRejoin = ledger();
  // The actual host handler commits the returned state and restores membership.
  Object.assign(g, { publish() {} });
  Game.prototype.reconnect.call(g, 'p0');
  assert.equal(g.run.players.p0.connected, true);
  assert.equal(g.run.players.p0.holding, false);
  assert.ok(g.context('p1').alivePlayers.includes('p0'), 'rejoiner is a live party member');
  assert.equal(g.run.economy.wallets.p0, 0, 'rejoin wallet is empty, not undefined');
  assert.deepEqual(g.run.economy.inventories.p0, {}, 'rejoin bag is empty');
  assert.deepEqual(ledger(), beforeRejoin, 'rejoin creates no cash, items or recovery drops');
  assert.equal(itemsAnywhere(g, 'mi_quang'), 1, 'the single meal is still only with the teammate');
  assert.equal(heldCount(g, 'mi_quang'), 1);
  assert.equal(droppedCount(g, 'mi_quang'), 0);
  assert.equal(validateSnapshot(round).accepted, true);
  // A repeated resume must not re-register or re-grant anything.
  Game.prototype.reconnect.call(g, 'p0');
  assert.equal(g.modules.economy.registerEconomyPlayer(g.run.economy, 'p0', g.context('p0')).reason, 'invalid_join');
  assert.deepEqual(ledger(), beforeRejoin);
  // The rejoined player can act again, proving the membership is real.
  teleport(round, 'p0', cashSpot(round, 'cash-0-0'));
  assert.equal(doAct(round, 'p0', { kind: 'cash_pickup', cashSiteId: 'cash-0-1' }).accepted, true);
  assert.equal(g.run.economy.wallets.p0, LIMITS.cashAmount);
});

test('recovery: final holder captured mid-hold cancels progress with no win', () => {
  const round = createRound({ players: 2 }), { g } = round;
  fastPrepare(round, 'p0', { upTo: 'altar' });
  assert.equal(ritualAt(round, 'p0', altarSpot(round), { kind: 'place_offering', itemId: 'mi_quang' }).accepted, true);
  grant(round, 'p0', 50000);
  // Bánh bao by direct fixture purchase is not available; give it through the real transaction path.
  const give = g.modules.economy.applyInventoryTransaction(g.run.economy, { give: [{ ownerId: 'p0', itemId: 'banh_bao', qty: 1 }] });
  assert.equal(give.accepted, true); g.run.economy = give.state;
  assert.equal(ritualAt(round, 'p0', altarSpot(round), { kind: 'place_offering', itemId: 'banh_bao' }).accepted, true);
  teleport(round, 'p0', altarSpot(round));
  assert.equal(doAct(round, 'p0', { kind: 'ritual_start' }).accepted, true);
  g.setPose('p0', { ...altarSpot(round), holding: true });
  g.tick(.1); g.setPose('p0', { ...altarSpot(round), holding: true }); g.tick(.1);
  assert.ok(g.run.ritual.final.elapsed > 0);
  g.loseTeamLife({ eventId: 'test:hold', reason: 'ghost_capture', actorId: 'p0', at: g.now });
  g.tick(.1);
  assert.equal(g.run.ritual.final.actorId, null);
  assert.equal(g.run.phase === 'won', false);
});

test('recovery: solo player captured right after serving recovers the meal by walking and still reaches one CPU reducer win', () => {
  const round = createRound({ players: 1 }), bot = new Bot(round, 'p0');
  const hooks = { *afterServe(b) {
    b.g.loseTeamLife({ eventId: 'test:solo-meal', reason: 'ghost_capture', actorId: 'p0', at: b.g.now });
    assert.equal(droppedCount(b.g, 'mi_quang'), 1);
    assert.equal(b.g.run.teamLives, 2);
    yield* recoverPile(b);
    assert.equal(b.inv.mi_quang, 1);
  } };
  runBots(round, [soloChain(bot, { hooks })]);
  assert.equal(round.g.run.phase, 'won');
  assert.equal(round.g.endCount, 1);
  assert.equal(round.g.run.teamLives, 2);
});

test('recovery: three lost lives end the round once, no win afterwards', () => {
  const round = createRound({ players: 2 }), { g } = round;
  for (const [i, id] of ['p0', 'p1', 'p0'].entries()) { g.run.players[id].protectedUntil = 0; g.run.players[id].recoverUntil = 0; g.loseTeamLife({ eventId: `test:end:${i}`, reason: 'convoy_hit', actorId: id, at: g.now }); }
  assert.equal(g.run.phase, 'lost');
  assert.equal(g.endCount, 1);
  assert.equal(g.finish('won'), false);
});

// 5b. Recovery site selection on the real city -------------------------------
const WEST_SITES = ['cash-0-0', 'cash-0-1', 'cash-0-2'], EAST_SITES = ['cash-1-0', 'cash-1-1', 'cash-1-2'];
const totals = g => ({ cash: walletTotal(g) + droppedCash(g), items: Object.fromEntries(ITEM_IDS.map(item => [item, itemsAnywhere(g, item)])) });
const recoverySites = g => [...new Set(Object.values(g.run.economy.drops).filter(d => !g.run.economy.fuelSites[d.siteId]).map(d => d.siteId))];
const spotOf = (round, id) => { const a = [...round.anchors.shops, ...round.anchors.kitchenSites].find(s => s.id === id); return a.approach ?? a; };
// A carrier with real purchased goods and cash, ready to be moved to a test pose.
function carrierRound(players = 2) {
  const round = createRound({ players });
  grant(round, 'p0', 60000);
  assert.equal(buyAt(round, 'p0', WEST.ingredients, 'pork').accepted, true);
  assert.equal(buyAt(round, 'p0', WEST.ingredients, 'shrimp').accepted, true);
  return round;
}
// Teammate actually retrieves everything at the chosen site through real actions.
function retrieveAll(round, id, siteId) {
  const { g } = round;
  tickFor(g, 300);
  teleport(round, id, cashSpot(round, siteId));
  for (const drop of Object.values(g.run.economy.drops).filter(d => d.siteId === siteId)) {
    const r = drop.itemId === null ? doAct(round, id, { kind: 'cash_pickup', dropId: drop.id }) : doAct(round, id, { kind: 'take_item', dropId: drop.id, qty: drop.qty });
    assert.equal(r.accepted, true, r.reason);
    tickFor(g, 300);
  }
}

for (const [bank, sites, others, spots] of [
  ['west', WEST_SITES, EAST_SITES, ['water-bach-dang', 'ingredients-tran-phu', 'cookware-west', 'fuel-west', 'altar-supplies-west', 'kitchen-0']],
  ['east', EAST_SITES, WEST_SITES, ['water-east', 'ingredients-east', 'cookware-east', 'fuel-east', 'altar-supplies-east', 'kitchen-1']],
]) test(`recovery site: disconnect on the ${bank} bank of the real city recovers on that bank`, () => {
  for (const spot of spots) {
    const round = carrierRound(), { g, entry } = round, pose = spotOf(round, spot), before = totals(g);
    teleport(round, 'p0', pose);
    g.playerUnavailable('p0');
    const [siteId, ...extra] = recoverySites(g);
    assert.deepEqual(extra, [], `${spot}: one pile`);
    assert.ok(sites.includes(siteId), `${spot}: ${siteId}`);
    // Real navigation confirms the fixture: the chosen pile really is the shorter walk.
    assert.ok(route(entry, pose, cashSpot(round, siteId)).length < route(entry, pose, cashSpot(round, others[0])).length, spot);
    assert.deepEqual(totals(g), before, `${spot}: nothing created or lost`);
    assert.equal(validateSnapshot(round).accepted, true, spot);
    retrieveAll(round, 'p1', siteId);
    assert.equal(g.run.economy.inventories.p1.pork, 1);
    assert.equal(g.run.economy.inventories.p1.shrimp, 1);
    assert.deepEqual(totals(g), before, `${spot}: conserved after retrieval`);
    assert.deepEqual(recoverySites(g), []);
  }
});

test('recovery site: every safe respawn in the real city recovers captures on its own bank', () => {
  for (const [respawnId, sites] of [['respawn-0', WEST_SITES], ['respawn-1', WEST_SITES], ['respawn-2', WEST_SITES], ['respawn-3', EAST_SITES], ['respawn-4', EAST_SITES]]) {
    const round = carrierRound(), { g, rawAnchors } = round, respawn = rawAnchors.safeRespawns.find(s => s.id === respawnId), before = totals(g);
    teleport(round, 'p0', { x: respawn.x + .5, z: respawn.z });
    assert.equal(g.loseTeamLife({ eventId: `respawn:${respawnId}`, reason: 'ghost_capture', actorId: 'p0', at: g.now }).accepted, true);
    assert.deepEqual([g.run.players.p0.x, g.run.players.p0.z], [respawn.x, respawn.z], respawnId);
    const [siteId] = recoverySites(g);
    assert.ok(sites.includes(siteId), `${respawnId}: ${siteId}`);
    assert.deepEqual(totals(g), before, respawnId);
    assert.equal(validateSnapshot(round).accepted, true, respawnId);
  }
});

test('recovery site: capture uses the pose after the safe respawn, disconnect the last accepted pose', () => {
  const at = cashRound => cashSpot(cashRound, 'cash-0-1');
  const capture = carrierRound(), left = carrierRound();
  teleport(capture, 'p0', at(capture));
  teleport(left, 'p0', at(left));
  capture.g.loseTeamLife({ eventId: 'source:capture', reason: 'ghost_capture', actorId: 'p0', at: capture.g.now });
  left.g.playerUnavailable('p0');
  const respawn = capture.rawAnchors.safeRespawns.find(s => s.id === 'respawn-0');
  assert.deepEqual([capture.g.run.players.p0.x, capture.g.run.players.p0.z], [respawn.x, respawn.z], 'loseTeamLife moved the pose first');
  assert.deepEqual(recoverySites(capture.g), ['cash-0-2'], 'nearest to the respawn, not to where the capture happened');
  assert.deepEqual(recoverySites(left.g), ['cash-0-1'], 'nearest to the last accepted pose');
  // Far east, capture and disconnect at the same pose both stay on the east bank.
  const far = carrierRound(), east = spotOf(far, 'cookware-east');
  teleport(far, 'p0', east);
  far.g.loseTeamLife({ eventId: 'source:east', reason: 'ghost_capture', actorId: 'p0', at: far.g.now });
  assert.ok(EAST_SITES.includes(recoverySites(far.g)[0]));
  assert.notEqual(recoverySites(far.g)[0], 'cash-0-0');
});

test('recovery site: with no safe respawn anchors, a capture stays at the capture pose', () => {
  const base = createRound({ players: 2 }), anchors = { ...base.anchors, safeRespawns: [] };
  const g = new GameAuthority({ seed: 31415, roundId: 'c5-no-respawn', playerIds: ['p0', 'p1'], anchors, modules: base.g.modules, world: base.g.worldAuthority });
  g.isHost = true;
  g.run.economy.wallets.p0 = 7000;
  const east = cashSpot(base, 'cash-1-2');
  g.setPose('p0', { x: east.x, z: east.z, holding: false });
  assert.equal(g.loseTeamLife({ eventId: 'no-respawn', reason: 'ghost_capture', actorId: 'p0', at: g.now }).accepted, true);
  assert.deepEqual([g.run.players.p0.x, g.run.players.p0.z], [east.x, east.z]);
  assert.deepEqual(Object.values(g.run.economy.drops).filter(d => d.itemId === null).map(d => [d.siteId, d.qty]), [['cash-1-2', 7000]]);
});

test('recovery site: rejoin reads no position and never moves or adds to the pile', () => {
  const round = carrierRound(), { g } = round;
  teleport(round, 'p0', spotOf(round, 'water-east'));
  g.playerUnavailable('p0');
  const drops = structuredClone(g.run.economy.drops), before = totals(g);
  assert.ok(EAST_SITES.includes(recoverySites(g)[0]));
  Object.assign(g, { publish() {} });
  // The stale pose is on the east bank; a rejoin must not relocate anything from it.
  Game.prototype.reconnect.call(g, 'p0');
  assert.equal(g.run.players.p0.connected, true);
  assert.deepEqual(g.run.economy.drops, drops);
  assert.deepEqual(totals(g), before);
  assert.equal(g.run.economy.wallets.p0, 0);
  assert.deepEqual(g.run.economy.inventories.p0, {});
});

test('recovery site: selection is deterministic, validated and has a fixture fallback', () => {
  const anchors = { shops: createRound({ players: 1 }).anchors.shops, tourists: [{ id: 't0' }], cashSites: [{ id: 'site_b', x: 10, z: 0 }, { id: 'site_a', x: -10, z: 0 }, { id: 'site_c', x: 500, z: 500 }] };
  const make = cashSites => createEconomy({ seed: 1, playerIds: ['p0'], catalog: CLAUDE_CATALOG, anchors: { ...anchors, cashSites }, roundId: 'c5-select' });
  const recover = (state, playerPos, a = { ...anchors, cashSites: Object.keys(state.cashSites).map(id => anchors.cashSites.find(s => s.id === id) ?? { id }) }) => {
    state.wallets.p0 = 1000;
    const r = recoverPlayerEconomy(state, 'p0', { roundId: 'c5-select', now: 0, playerPos, anchors: a });
    assert.equal(r.accepted, true);
    return r.events[0].siteId;
  };
  // Exact tie breaks on the lower ID whichever way the anchors are ordered.
  assert.equal(recover(make(anchors.cashSites), { x: 0, z: 0 }), 'site_a');
  assert.equal(recover(make([...anchors.cashSites].reverse()), { x: 0, z: 0 }), 'site_a');
  assert.equal(recover(make(anchors.cashSites), { x: 490, z: 490 }), 'site_c');
  // An unknown or malformed site never wins, however close it claims to be.
  const state = make(anchors.cashSites);
  assert.equal(recover(state, { x: 0, z: 0 }, { cashSites: [{ id: 'not_a_site', x: 0, z: 0 }, { id: 'site_c', x: 500, z: 500 }, { id: 'site_b', x: NaN, z: 0 }, null, 'bad'] }), 'site_c');
  // No usable coordinates or pose: the first cash site, exactly as before.
  const first = make(anchors.cashSites).recoverySiteId;
  assert.equal(first, 'site_b');
  assert.equal(recover(make(anchors.cashSites), { x: 0, z: 0 }, {}), first);
  assert.equal(recover(make(anchors.cashSites), { x: 0, z: 0 }, { cashSites: [{ id: 'site_a' }] }), first);
  assert.equal(recover(make(anchors.cashSites), { x: NaN, z: 0 }), first);
  assert.equal(recover(make(anchors.cashSites), { x: 1e9, z: 0 }), first);
  const fixture = createEconomy({ seed: 1, playerIds: ['p0'], roundId: 'c5-select' });
  fixture.wallets.p0 = 1;
  assert.equal(recoverPlayerEconomy(fixture, 'p0', { roundId: 'c5-select', now: 0, playerPos: { x: 1, z: 1 }, anchors: FIXTURE_ANCHORS }).events[0].siteId, 'fixture_cash_1');
});

test('recovery site: a client cannot supply a coordinate or site through the real action path', () => {
  const round = carrierRound(), { g } = round;
  teleport(round, 'p0', cashSpot(round, 'cash-1-0'));
  tickFor(g, 300);
  assert.equal(act(round, 'p0', { kind: 'drop_item', itemId: 'pork', qty: 1, x: 447, z: 475 }).reason, 'client_authority_field');
  assert.equal(act(round, 'p0', { kind: 'drop_item', itemId: 'pork', qty: 1, siteId: 'cash-0-0' }).reason, 'invalid_action');
  assert.equal(act(round, 'p0', { kind: 'drop_item', itemId: 'pork', qty: 1, playerPos: { x: 447, z: 475 } }).reason, 'invalid_action');
  assert.equal(droppedCount(g, 'pork'), 0);
  assert.equal(g.run.economy.inventories.p0.pork, 1);
  assert.equal(g.modules.economy.recoverPlayerEconomy.length, 3, 'host hook, not an action kind');
  assert.equal(ACTION_KINDS.includes('recover'), false);
});

test('recovery site: replayed capture, repeated disconnect and repeated rejoin never duplicate holdings', () => {
  const round = carrierRound(3), { g } = round;
  teleport(round, 'p0', spotOf(round, 'water-east'));
  const event = { eventId: 'replay:capture', reason: 'ghost_capture', actorId: 'p0', at: g.now };
  assert.equal(g.loseTeamLife(event).accepted, true);
  const afterCapture = totals(g), drops = structuredClone(g.run.economy.drops), lives = g.run.teamLives;
  assert.equal(g.loseTeamLife(event).reason, 'event_replayed');
  assert.equal(g.run.teamLives, lives);
  assert.deepEqual(g.run.economy.drops, drops);
  assert.deepEqual(totals(g), afterCapture);
  // A carrier who leaves twice recovers once; only the first call does anything.
  grant(round, 'p1', 9000);
  assert.equal(buyAt(round, 'p1', 'ingredients-east', 'herbs').accepted, true);
  const beforeLeave = totals(g);
  assert.equal(g.playerUnavailable('p1'), true);
  assert.equal(g.playerUnavailable('p1'), false);
  assert.deepEqual(totals(g), beforeLeave);
  assert.equal(droppedCount(g, 'herbs'), 1);
  Object.assign(g, { publish() {} });
  Game.prototype.reconnect.call(g, 'p1');
  Game.prototype.reconnect.call(g, 'p1');
  assert.equal(g.modules.economy.registerEconomyPlayer(g.run.economy, 'p1', g.context('p1')).reason, 'invalid_join');
  assert.deepEqual(totals(g), beforeLeave);
  assert.equal(g.run.economy.wallets.p1, 0);
});

test('recovery site: scoped concurrency, a pile on one bank does not stale a take on the other', () => {
  const setup = () => {
    const round = createRound({ players: 4 });
    for (const id of ['p2', 'p3']) grant(round, id, 40000);
    assert.equal(buyAt(round, 'p2', WEST.ingredients, 'pork').accepted, true);
    teleport(round, 'p2', cashSpot(round, 'cash-0-0'));
    assert.equal(doAct(round, 'p2', { kind: 'drop_item', itemId: 'pork', qty: 1 }).accepted, true);
    tickFor(round.g, 300);
    teleport(round, 'p1', cashSpot(round, 'cash-0-0'));
    return { round, g: round.g, pile: Object.values(round.g.run.economy.drops).find(d => d.itemId === 'pork' && d.siteId === 'cash-0-0') };
  };
  // A disconnect on the east bank lands east and leaves the west pile's revision alone.
  const east = setup();
  assert.equal(buyAt(east.round, 'p3', 'ingredients-east', 'shrimp').accepted, true);
  teleport(east.round, 'p3', cashSpot(east.round, 'cash-1-0'));
  const observed = east.g.run.economy.revision;
  east.g.playerUnavailable('p3');
  assert.ok(east.g.run.economy.revision > observed);
  assert.ok(EAST_SITES.includes(Object.values(east.g.run.economy.drops).find(d => d.itemId === 'shrimp').siteId));
  tickFor(east.g, 300);
  const taken = act(east.round, 'p1', { kind: 'take_item', dropId: east.pile.id, qty: 1 }, { expectedRevision: observed });
  assert.equal(taken.accepted, true, taken.reason);
  // A recovery merging into a watched pile does stale a take from before the merge.
  const west = setup();
  assert.equal(buyAt(west.round, 'p3', WEST.ingredients, 'pork').accepted, true);
  teleport(west.round, 'p3', cashSpot(west.round, 'cash-0-0'));
  const stale = west.g.run.economy.revision;
  west.g.playerUnavailable('p3');
  assert.equal(west.g.run.economy.drops[west.pile.id].qty, 2, 'recovery merged into the same pile');
  tickFor(west.g, 300);
  assert.equal(act(west.round, 'p1', { kind: 'take_item', dropId: west.pile.id, qty: 1 }, { expectedRevision: stale }).reason, 'stale_revision');
});

test('recovery site limit: straight-line choice on the bridge deck can be the longer walk', () => {
  // Documents a known limit rather than a goal: the selector has no route data.
  const round = carrierRound(), { g, entry } = round, deck = { x: 900, z: 580 };
  assert.equal(entry.level.isOpen(entry.level.openCellAt(deck.x, deck.z)), true);
  teleport(round, 'p0', deck);
  g.playerUnavailable('p0');
  const [siteId] = recoverySites(g);
  assert.ok(EAST_SITES.includes(siteId), 'straight-line nearest is east');
  assert.ok(route(entry, deck, cashSpot(round, 'cash-0-1')).length < route(entry, deck, cashSpot(round, siteId)).length, 'real navigation says west is the shorter walk from here');
});

// 5c. Recovery drop view ------------------------------------------------------
test('drop view: more than eight types at one site still draws the meal, within the same budget', () => {
  // Real capture then disconnects at one site. Finished prop factories are CPU stand-ins.
  const round = createRound({ players: 4 }), { g, entry } = round;
  const give = (id, items) => { for (const itemId of items) { const r = g.modules.economy.applyInventoryTransaction(g.run.economy, { give: [{ ownerId: id, itemId, qty: 1 }] }); assert.equal(r.accepted, true, r.reason); g.run.economy = r.state; } };
  give('p0', ['mi_quang', 'pork', 'shrimp', 'herbs', 'peanuts']);
  give('p1', ['pot', 'bowl_set', 'firewood', 'stove_frame', 'lighter', 'incense']);
  give('p2', ['candles', 'flowers', 'seasoning']);
  g.run.economy.wallets.p0 = 5000;
  teleport(round, 'p0', cashSpot(round, 'cash-0-0'));
  assert.equal(g.loseTeamLife({ eventId: 'view:carrier', reason: 'ghost_capture', actorId: 'p0', at: g.now }).accepted, true);
  const siteId = Object.values(g.run.economy.drops).find(d => d.itemId === 'mi_quang').siteId;
  for (const id of ['p1', 'p2']) { teleport(round, id, cashSpot(round, siteId)); g.playerUnavailable(id); }
  assert.equal(Object.values(g.run.economy.drops).filter(d => d.siteId === siteId).length, 15);
  let created = 0;
  const scene = new THREE.Scene(), view = createEconomyView({
    scene, anchors: round.anchors, assets: {}, heightAt: (x, z) => entry.level.visualHeightAt(x, z),
    createItemVisual: ({ itemId }) => { created++; return { root: Object.assign(new THREE.Mesh(new THREE.BoxGeometry(.1, .1, .1), new THREE.MeshBasicMaterial()), { name: itemId }), dispose() {} }; },
    createCanvas: () => ({ getContext: () => ({ fillRect() {}, strokeRect() {}, fillText() {} }) }),
  });
  const camera = cashSpot(round, siteId), snapshot = g.snapshot();
  const drawn = () => { view.update(snapshot, 0, camera); const seen = []; view.root.traverse(o => { if (o.name.startsWith('economy-drop-slot') && o.visible) seen.push(o.userData.itemId); }); return seen; };
  const first = drawn();
  assert.ok(first.includes('mi_quang'), `meal drawn, got ${first}`);
  assert.equal(first.length, ECONOMY_VIEW_LIMITS.dropsPerSite);
  assert.equal(view.diagnostics().omittedDrops, 7);
  assert.equal(view.diagnostics().dropSlots, ECONOMY_VIEW_LIMITS.drops, 'pool was not enlarged');
  const instances = created;
  for (let i = 0; i < 40; i++) assert.deepEqual(drawn(), first, 'stable selection');
  assert.equal(created, instances, 'pooled instances reused');
  view.dispose();
});

// 6. Real map interaction points ----------------------------------------------
test('map: every interaction point works from its approach through the real authority and queries', () => {
  const round = createRound({ players: 1 }), { g, anchors, entry } = round;
  for (const s of anchors.shops.filter(a => a.kind !== 'vendor')) { teleport(round, 'p0', s.approach); assert.ok(g.context('p0').nearShopIds.includes(s.id), s.id); }
  for (const c of anchors.cashSites) { teleport(round, 'p0', c); assert.ok(g.context('p0').nearDropIds.includes(c.id), c.id); }
  for (const f of round.fuelSites) { teleport(round, 'p0', f.approach); const ids = g.context('p0').nearDropIds, drop = Object.values(g.run.economy.drops).find(d => d.siteId === f.id); assert.ok(ids.includes(drop.id), f.id); }
  for (const k of anchors.kitchenSites) assert.ok(route(entry, entry.level.spawn, k), k.id);
  assert.ok(route(entry, entry.level.spawn, anchors.altar.approach));
});

test('map: both banks carry every shop kind, and shop kinds stock the whole recipe', () => {
  const round = createRound({ players: 1 });
  const items = round.g.run.economy.catalog.items;
  const byShopKind = {};
  for (const s of Object.values(round.g.run.economy.shops)) for (const i of Object.keys(s.capacity)) (byShopKind[s.kind] ||= new Set()).add(i);
  for (const item of [...KIT, ...STOCK, ...GARNISH, ...ALTAR, 'bottled_water', 'firewood', 'charcoal', 'banh_bao'])
    assert.ok(byShopKind[items[item].shopKind]?.has(item), `${item} at ${items[item].shopKind}`);
  for (const pair of [WEST, { ...WEST, ...{} }]) assert.ok(pair.water);
  for (const side of ['water-bach-dang', 'water-east', 'ingredients-tran-phu', 'ingredients-east', 'cookware-west', 'cookware-east', 'fuel-west', 'fuel-east', 'altar-supplies-west', 'altar-supplies-east']) assert.ok(shop(round, side), side);
});

test('map: remainingRequirements lists one fuel alternative only', () => {
  const round = createRound({ players: 1 });
  assert.equal(remainingRequirements(round.g.run.ritual).filter(o => o.includes('firewood')).length, 1);
  assert.deepEqual(missingRequirements(round.g), []);
  assert.ok(LIMITS.restockMs === 45000 && dist({ x: 0, z: 0 }, { x: 3, z: 4 }) === 5);
});
