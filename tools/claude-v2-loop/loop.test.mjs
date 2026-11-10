// C5 loop acceptance. Every "win" below is a CPU reducer simulation through the
// real GameAuthority, reducers, map and navigation. It is not a browser win.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameAuthority } from '../../src/miquang/gameplay/authority.js';
import { LIMITS } from '../../src/miquang/economy/catalog.js';
import { createEconomy } from '../../src/miquang/economy/index.js';
import { touristValuation } from '../../src/miquang/economy/catalog.js';
import { CLAUDE_CATALOG, TEAM_SHOPPING_LIST } from '../../src/miquang/claude/catalog/index.js';
import { ITEM_IDS } from '../../src/miquang/contract.js';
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
  teleport(round, 'p1', cashSpot(round, g.run.economy.recoverySiteId));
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
