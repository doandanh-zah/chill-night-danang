import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEM_IDS, INVENTORY_SLOTS } from '../src/miquang/contract.js';
import { createEconomy, reduceEconomy, applyInventoryTransaction, economySnapshot, advanceEconomy,
  recoverPlayerEconomy, registerEconomyPlayer, seedWorldFuelDrops, DEFAULT_CATALOG, LIMITS } from '../src/miquang/economy/index.js';
import { createEconomyUI, parseOfferPrice, getEconomyViewModel } from '../src/miquang/economy/ui.js';

import { harness } from './miquang-economy-fixtures.mjs';

function rejectedWithoutMutation(h, action, reason, actorId = 'p0', context = {}) {
  const before = JSON.stringify(h.state);
  const result = h.run(action, actorId, context);
  assert.equal(result.accepted, false);
  if (reason) assert.equal(result.reason, reason);
  assert.equal(result.state, h.state);
  assert.deepEqual(result.events, []);
  assert.equal(JSON.stringify(h.state), before);
  return result;
}

test('catalog covers frozen item IDs and validates injected standalone catalog', () => {
  const h = harness();
  assert.deepEqual(Object.keys(h.state.catalog.items).sort(), [...ITEM_IDS].sort());
  const catalog = structuredClone(DEFAULT_CATALOG);
  catalog.items.herbs.label = 'Rau thơm';
  const custom = harness(1, { catalog });
  catalog.items.herbs.price = -1;
  assert.equal(custom.state.catalog.items.herbs.price, 5000);
  assert.throws(() => harness(1, { catalog }), /Invalid catalog/);
  assert.throws(() => harness(1, { playerIds: ['__proto__'] }), /Invalid economy/);
  assert.throws(() => harness(1, { seed: {} }), /Invalid economy/);
});

test('host anchors are injected and no world positions are guessed in snapshot', () => {
  const h = harness();
  const anchors = { shops: Object.values(h.state.shops).map(x => ({ id: `real_${x.kind}`, kind: x.kind, x: 123, z: 456 })),
    cashSites: [{ id: 'real_cash', x: 1, z: 2 }], tourists: [{ id: 'real_tourist', x: 3, z: 4 }] };
  const actual = harness(1, { anchors });
  assert.equal(actual.state.fixtureAnchors, false);
  assert.equal(actual.state.recoverySiteId, 'real_cash');
  assert.equal(economySnapshot(actual.state).cashSites.real_cash.x, undefined);
});

test('inventory transaction validates every leg, totals repeated takes and respects six distinct slots', () => {
  const h = harness();
  h.grant(ITEM_IDS.slice(0, 6).map(id => [id, 1]));
  const before = structuredClone(h.state);
  let result = applyInventoryTransaction(h.state, { give: [{ ownerId: 'p0', itemId: 'peanuts', qty: 1 }] });
  assert.equal(result.reason, 'inventory_full'); assert.deepEqual(h.state, before);
  result = applyInventoryTransaction(h.state, { take: [{ ownerId: 'p0', itemId: 'pork', qty: 1 }, { ownerId: 'p0', itemId: 'pork', qty: 1 }],
    give: [{ ownerId: 'p0', itemId: 'pork', qty: 1 }] });
  assert.equal(result.reason, 'missing_item');
  result = applyInventoryTransaction(h.state, { take: [{ ownerId: 'p0', itemId: 'pork', qty: 1 }], give: [{ ownerId: 'p0', itemId: 'peanuts', qty: 1 }] });
  assert.ok(result.accepted); assert.equal(Object.keys(result.state.inventories.p0).length, INVENTORY_SLOTS);
  assert.deepEqual(h.state, before);
  assert.equal(applyInventoryTransaction(h.state, { give: [{ ownerId: 'p0', itemId: 'bottled_water', qty: 20 }] }).reason, 'stack_full');
  for (const qty of [NaN, Infinity, -1, 0, 0.5, 21, '1']) {
    assert.equal(applyInventoryTransaction(h.state, { give: [{ ownerId: 'p0', itemId: 'pork', qty }] }).accepted, false);
  }
});

test('two concurrent cash pickups and stale actions commit exactly once', () => {
  const h = harness(2);
  const action = h.envelope({ kind: 'cash_pickup', cashSiteId: 'fixture_cash_1' });
  const ctx = h.context();
  const a = reduceEconomy(h.state, 'p0', action, ctx);
  assert.ok(a.accepted);
  const b = reduceEconomy(a.state, 'p1', { ...action, actionId: 'other' }, ctx);
  assert.equal(b.reason, 'stale_revision');
  const replay = reduceEconomy(a.state, 'p0', action, ctx);
  assert.equal(replay.reason, 'replay'); assert.deepEqual(replay.events, []);
  assert.equal(a.state.wallets.p0 + a.state.wallets.p1, 5000);
});

test('shop debit, goods, stock and receipt succeed together, or none change', () => {
  const h = harness(); h.cash();
  const initial = structuredClone(h.state);
  const bought = h.must({ kind: 'shop_buy', shopId: 'fixture_drinks', itemId: 'bottled_water', qty: 2 });
  assert.equal(h.state.wallets.p0, initial.wallets.p0 - 10000);
  assert.equal(h.state.inventories.p0.bottled_water, 2);
  assert.equal(h.state.shops.fixture_drinks.stock.bottled_water, initial.shops.fixture_drinks.stock.bottled_water - 2);
  assert.equal(bought.events[0].amount, 10000);
  rejectedWithoutMutation(h, { kind: 'shop_buy', shopId: 'fixture_ingredients', itemId: 'pork', qty: 1 }, 'insufficient_cash');
  rejectedWithoutMutation(h, { kind: 'shop_buy', shopId: 'fixture_altar', itemId: 'bottled_water', qty: 1 }, 'invalid_purchase');
  rejectedWithoutMutation(h, { kind: 'shop_buy', shopId: 'fixture_drinks', itemId: 'bottled_water', qty: 0 }, 'invalid_purchase');
});

test('counteroffers are seeded, owned by one actor, accepted once and expires', () => {
  const a = harness(2), b = harness(2);
  for (const h of [a, b]) { h.grant([['bottled_water', 2]]); h.must({ kind: 'offer_water', touristId: 'fixture_tourist_1', price: 50000 }); }
  const offer = a.state.tourists.fixture_tourist_1.offer;
  assert.deepEqual(offer, b.state.tourists.fixture_tourist_1.offer);
  assert.ok(offer.counterPrice >= 9000 && offer.counterPrice <= 15000);
  rejectedWithoutMutation(a, { kind: 'trade_reply', touristId: 'fixture_tourist_1', offerId: offer.id, reply: 'accept' }, 'offer_unavailable', 'p1');
  rejectedWithoutMutation(a, { kind: 'offer_water', touristId: 'fixture_tourist_1', price: 9000 }, 'tourist_busy');
  const result = a.must({ kind: 'trade_reply', touristId: 'fixture_tourist_1', offerId: offer.id, reply: 'accept' });
  assert.equal(a.state.wallets.p0, offer.counterPrice); assert.equal(a.state.inventories.p0.bottled_water, 1);
  assert.equal(result.events.filter(x => x.type === 'economy_receipt').length, 1);
  rejectedWithoutMutation(a, { kind: 'trade_reply', touristId: 'fixture_tourist_1', offerId: offer.id, reply: 'accept' }, 'offer_unavailable');
  b.wait(LIMITS.tradeMs);
  rejectedWithoutMutation(b, { kind: 'trade_reply', touristId: 'fixture_tourist_1', offerId: offer.id, reply: 'accept' }, 'offer_unavailable');
  assert.equal(b.state.wallets.p0, 0);
});

test('reject is free, missing goods cannot be sold after a counteroffer', () => {
  const h = harness(); h.grant([['bottled_water', 1]]);
  h.must({ kind: 'offer_water', touristId: 'fixture_tourist_1', price: 60000 });
  const first = h.state.tourists.fixture_tourist_1.offer;
  h.must({ kind: 'trade_reply', touristId: 'fixture_tourist_1', offerId: first.id, reply: 'reject' });
  assert.equal(h.state.wallets.p0, 0); assert.equal(h.state.inventories.p0.bottled_water, 1);
  h.must({ kind: 'offer_water', touristId: 'fixture_tourist_2', price: 60000 });
  const second = h.state.tourists.fixture_tourist_2.offer;
  h.must({ kind: 'drop_item', itemId: 'bottled_water', qty: 1 });
  rejectedWithoutMutation(h, { kind: 'trade_reply', touristId: 'fixture_tourist_2', offerId: second.id, reply: 'accept' }, 'missing_item');
});

test('outrageous price needs explicit confirmation and requests exactly one CENTRAL shared-life loss', () => {
  const h = harness(); h.grant([['bottled_water', 1]]);
  rejectedWithoutMutation(h, { kind: 'offer_water', touristId: 'fixture_tourist_1', price: 60001 }, 'risk_confirmation_required');
  const result = h.must({ kind: 'offer_water', touristId: 'fixture_tourist_1', price: 60001, confirmRisk: true });
  const events = result.events.filter(x => x.type === 'life_loss_requested');
  assert.equal(events.length, 1); assert.equal(events[0].reason, 'tourist_overprice');
  assert.equal(Object.hasOwn(h.state, 'teamLives'), false); assert.equal(h.state.inventories.p0.bottled_water, 1);
  const replay = reduceEconomy(h.state, 'p0', result.action, h.context());
  assert.equal(replay.accepted, false); assert.deepEqual(replay.events, []);
});

test('invalid prices, oversized fields, forged context fields and untrusted schema never mutate', () => {
  const h = harness(); h.grant([['bottled_water', 1]]);
  for (const price of [NaN, Infinity, -Infinity, -1, 0, 1.5, '9000', null, {}, [], LIMITS.price + 1, Number.MAX_SAFE_INTEGER]) {
    rejectedWithoutMutation(h, { kind: 'offer_water', touristId: 'fixture_tourist_1', price }, 'invalid_price');
  }
  for (const extra of [{ balance: 999999 }, { position: { x: 0, z: 0 } }, { teamLives: 3 }, { priceCeiling: Infinity }]) {
    rejectedWithoutMutation(h, { kind: 'offer_water', touristId: 'fixture_tourist_1', price: 9000, ...extra }, 'invalid_action');
  }
  rejectedWithoutMutation(h, { kind: 'offer_water', touristId: 'x'.repeat(3000), price: 9000 }, 'invalid_action');
  rejectedWithoutMutation(h, { kind: 'cash_pickup', cashSiteId: '__proto__' }, 'not_near_drop');
  rejectedWithoutMutation(h, { kind: 'offer_water', touristId: 'constructor', price: 9000 }, 'not_near_tourist');
  rejectedWithoutMutation(h, { kind: { toString: null, valueOf: null } }, 'invalid_action');
  rejectedWithoutMutation(h, { kind: 'shop_buy', shopId: 'fixture_drinks', itemId: { toString: null, valueOf: null }, qty: 1 }, 'invalid_purchase');
});

test('required host proximity, alive identity, monotonic clock, round, version and revision fail closed', () => {
  const h = harness(); h.grant([['bottled_water', 1]]);
  const payload = { kind: 'offer_water', touristId: 'fixture_tourist_1', price: 9000 };
  for (const context of [{ alivePlayers: [] }, { playerPos: undefined }, { playerPos: { x: NaN, z: 0 } }, { now: NaN }, { now: -1 }, { roundId: 'old' }]) {
    rejectedWithoutMutation(h, payload, 'invalid_host_context', 'p0', context);
  }
  rejectedWithoutMutation(h, payload, 'not_near_tourist', 'p0', { nearTouristIds: undefined });
  rejectedWithoutMutation(h, { ...payload, version: 'old' }, 'version_mismatch');
  rejectedWithoutMutation(h, { ...payload, expectedRevision: undefined }, 'stale_revision');
  rejectedWithoutMutation(h, { ...payload, roundId: 'old_round' }, 'invalid_host_context');
  rejectedWithoutMutation(h, payload, 'unknown_actor', 'not_authenticated');
  const result = h.must(payload);
  const newAction = h.envelope({ ...payload, touristId: 'fixture_tourist_2' });
  assert.equal(reduceEconomy(h.state, 'p0', newAction, h.context({ now: result.state.now })).reason, 'cooldown');
});

test('concurrent last-stock purchase, drop pickup and water sale cannot double-spend', () => {
  const h = harness(2); h.cash();
  h.state.wallets.p1 = 10000; // Host fixture only: enough funds for last-stock race.
  h.state.shops.fixture_drinks.stock.bottled_water = 1;
  const action = h.envelope({ kind: 'shop_buy', shopId: 'fixture_drinks', itemId: 'bottled_water', qty: 1 });
  const first = reduceEconomy(h.state, 'p0', action, h.context({ now: h.state.now + 250 })); assert.ok(first.accepted);
  const second = reduceEconomy(first.state, 'p1', { ...action, actionId: 'second' }, h.context({ now: first.state.now }));
  assert.equal(second.reason, 'stale_revision'); h.state = first.state; h.wait(250);
  rejectedWithoutMutation(h, { ...action, actionId: 'third', expectedRevision: h.state.revision }, 'out_of_stock', 'p1');
  h.must({ kind: 'drop_item', itemId: 'bottled_water', qty: 1 });
  const dropId = Object.keys(h.state.drops)[0];
  h.must({ kind: 'take_item', dropId, qty: 1 }, 'p1');
  rejectedWithoutMutation(h, { kind: 'take_item', dropId, qty: 1 }, 'drop_unavailable', 'p0', { nearDropIds: [dropId] });
  h.must({ kind: 'offer_water', touristId: 'fixture_tourist_1', price: 9000 }, 'p1');
  rejectedWithoutMutation(h, { kind: 'offer_water', touristId: 'fixture_tourist_2', price: 9000 }, 'missing_item', 'p1');
});

test('cash transfers conserve money and reject negative/overflow/fictitious recipients', () => {
  const h = harness(2); h.cash();
  h.must({ kind: 'transfer_cash', recipientId: 'p1', amount: 8000 });
  assert.equal(h.state.wallets.p0, 7000); assert.equal(h.state.wallets.p1, 8000);
  for (const amount of [-1, 0, NaN, 0.1, Infinity, 8001]) rejectedWithoutMutation(h, { kind: 'transfer_cash', recipientId: 'p1', amount });
  rejectedWithoutMutation(h, { kind: 'transfer_cash', recipientId: 'outsider', amount: 1 }, 'invalid_transfer');
  rejectedWithoutMutation(h, { kind: 'transfer_cash', recipientId: 'p0', amount: 1 }, 'invalid_transfer');
  h.state.wallets.p1 = LIMITS.wallet;
  rejectedWithoutMutation(h, { kind: 'transfer_cash', recipientId: 'p1', amount: 1 }, 'wallet_full');
});

test('replay remains stale after bounded caches evict the original action', () => {
  const h = harness(2); h.cash();
  const original = h.must({ kind: 'transfer_cash', recipientId: 'p1', amount: 1 });
  for (let i = 0; i < LIMITS.replayCount + 20; i++) {
    h.must({ kind: 'transfer_cash', recipientId: i % 2 ? 'p1' : 'p0', amount: 1 }, i % 2 ? 'p0' : 'p1');
  }
  assert.equal(h.state.processed.length, LIMITS.replayCount); assert.equal(h.state.receipts.length, LIMITS.receiptCount);
  assert.equal(h.state.processed.some(x => x.actionId === original.action.actionId), false);
  assert.equal(reduceEconomy(h.state, 'p0', original.action, h.context()).reason, 'stale_revision');
});

test('cash and finite shop stock recover on a bounded monotonic host clock', () => {
  const h = harness(); h.cash();
  h.must({ kind: 'shop_buy', shopId: 'fixture_drinks', itemId: 'bottled_water', qty: 3 });
  h.wait(44000);
  assert.equal(h.state.cashSites.fixture_cash_1.available, false);
  h.wait(2000);
  assert.equal(h.state.cashSites.fixture_cash_1.available, true);
  assert.equal(h.state.shops.fixture_drinks.stock.bottled_water, h.state.shops.fixture_drinks.capacity.bottled_water);
  h.cash(); assert.equal(h.state.wallets.p0, 15000);
});

test('solo capture, eight simultaneous disconnects, rejoin and recovery preserve all finite resources', () => {
  for (const count of [1, 8]) {
    const h = harness(count); h.cash();
    for (const id of h.ids) h.grant([['rice_noodles', 1], ['pot', 1]], id);
    const totalCash = Object.values(h.state.wallets).reduce((a, b) => a + b, 0);
    for (const id of h.ids) {
      const result = recoverPlayerEconomy(h.state, id, h.context(), { disconnect: count === 8 });
      assert.ok(result.accepted); h.state = result.state;
    }
    assert.equal(Object.values(h.state.drops).filter(x => x.itemId === null).reduce((a, b) => a + b.qty, 0), totalCash);
    assert.equal(Object.values(h.state.drops).filter(x => x.itemId === 'pot').reduce((a, b) => a + b.qty, 0), count);
    if (count === 8) { const joined = registerEconomyPlayer(h.state, 'p0', h.context()); assert.ok(joined.accepted); h.state = joined.state; }
    const repeated = recoverPlayerEconomy(h.state, 'p0', h.context()); assert.ok(repeated.accepted); h.state = repeated.state;
    for (const drop of Object.values(h.state.drops)) {
      h.must(drop.itemId === null ? { kind: 'cash_pickup', dropId: drop.id } : { kind: 'take_item', dropId: drop.id, qty: drop.qty });
    }
    assert.equal(h.state.wallets.p0, totalCash); assert.equal(h.state.inventories.p0.pot, count);
    assert.equal(Object.keys(h.state.drops).length, 0);
  }
});

test('vendor purchases require both host proximity and stopped state', () => {
  const h = harness(); h.cash();
  rejectedWithoutMutation(h, { kind: 'vendor_buy', shopId: 'fixture_vendor', itemId: 'banh_bao', qty: 1 }, 'vendor_not_stopped', 'p0', { stoppedVendorIds: [] });
  rejectedWithoutMutation(h, { kind: 'shop_buy', shopId: 'fixture_vendor', itemId: 'banh_bao', qty: 1 }, 'vendor_not_stopped');
  h.must({ kind: 'vendor_buy', shopId: 'fixture_vendor', itemId: 'banh_bao', qty: 1 });
  assert.equal(h.state.inventories.p0.banh_bao, 1);
});

test('snapshot is a detached primitive public view and does not reveal seed/authority', () => {
  const h = harness(); h.cash();
  const snapshot = economySnapshot(h.state);
  assert.equal(snapshot.seed, undefined); assert.equal(snapshot.processed, undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(snapshot)), snapshot);
  snapshot.wallets.p0 = 0; snapshot.items.pot.price = 1;
  assert.equal(h.state.wallets.p0, 15000); assert.equal(h.state.catalog.items.pot.price, 20000);
});

test('world resource limits remain bounded without preventing recovery transfers', () => {
  const h = harness();
  assert.equal(applyInventoryTransaction(h.state, null).reason, 'invalid_transaction');
  h.state.drops = { cap: { id: 'cap', siteId: h.state.recoverySiteId, itemId: 'pork', qty: LIMITS.dropQuantity } };
  assert.equal(applyInventoryTransaction(h.state, { give: [{ ownerId: 'p0', itemId: 'pork', qty: 1 }] }).reason, 'resource_limit');
  h.must({ kind: 'take_item', dropId: 'cap', qty: 1 });
  assert.equal(h.state.inventories.p0.pork, 1); assert.equal(h.state.drops.cap.qty, LIMITS.dropQuantity - 1);
  h.must({ kind: 'drop_item', itemId: 'pork', qty: 1 });
  assert.equal(Object.keys(h.state.drops).length, 1); assert.equal(h.state.drops.cap.qty, LIMITS.dropQuantity);
  h.state.drops.cash = { id: 'cash', siteId: h.state.recoverySiteId, itemId: null, qty: LIMITS.totalCash };
  rejectedWithoutMutation(h, { kind: 'cash_pickup', cashSiteId: 'fixture_cash_1' }, 'wallet_full');
  h.must({ kind: 'cash_pickup', dropId: 'cash' });
  assert.equal(h.state.wallets.p0, LIMITS.wallet);
});

test('UI input, visible risk confirmation, counter acceptance/rejection and teardown only send intents', () => {
  for (const text of ['', '-1', '0', '1.5', '1e4', '9,000', '9.000', ' 9000 ', 'NaN', 'Infinity', '99999999999']) assert.equal(parseOfferPrice(text).accepted, false);
  const h = harness(); h.grant([['bottled_water', 2]]);
  const sent = []; let seq = 0;
  const ui = createEconomyUI({ actorId: 'p0', nextActionId: () => `ui_${++seq}`, sendAction: action => sent.push(action) });
  ui.update(economySnapshot(h.state));
  assert.equal(ui.confirmRisk().accepted, false);
  assert.equal(ui.offer('fixture_tourist_1', '60001').needsConfirmation, true); assert.equal(sent.length, 0);
  ui.cancelRisk(); assert.equal(ui.confirmRisk().accepted, false);
  ui.offer('fixture_tourist_1', '60001'); assert.ok(ui.confirmRisk().accepted); assert.equal(sent[0].confirmRisk, true);
  assert.equal(ui.confirmRisk().accepted, false); assert.equal(h.state.wallets.p0, 0);
  ui.offer('fixture_tourist_1', '9000'); assert.equal(sent[1].price, 9000);
  ui.reply('fixture_tourist_1', 'offer_1', 'reject'); assert.equal(sent[2].reply, 'reject');
  ui.offer('fixture_tourist_1', '60001'); h.cash(); ui.update(economySnapshot(h.state)); assert.equal(ui.confirmRisk().accepted, false);
  ui.offer('fixture_tourist_1', '60001'); ui.update({ ...economySnapshot(h.state), roundId: 'new_round' });
  assert.equal(ui.confirmRisk().accepted, false);
  assert.equal(getEconomyViewModel(economySnapshot(h.state), 'p0').slots.length, 6);
  ui.dispose(); assert.equal(ui.buy('fixture_drinks', 'bottled_water').accepted, false);
});

test('long deterministic hostile sequence preserves integral bounds and immutable rejection', () => {
  const h = harness(8); h.cash();
  let random = 123;
  for (let i = 0; i < 1200; i++) {
    random = Math.imul(random, 1664525) + 1013904223 >>> 0;
    const actor = h.ids[random % 8];
    const choice = random % 6;
    const payload = [
      { kind: 'cash_pickup', cashSiteId: `fixture_cash_${1 + random % 3}` },
      { kind: 'shop_buy', shopId: 'fixture_drinks', itemId: 'bottled_water', qty: 1 },
      { kind: 'offer_water', touristId: `fixture_tourist_${1 + random % 4}`, price: random % 4 ? 9000 : -1 },
      { kind: 'transfer_cash', recipientId: h.ids[(random + 1) % 8], amount: 1000 },
      { kind: 'drop_item', itemId: 'bottled_water', qty: 1 },
      { kind: 'take_item', dropId: Object.keys(h.state.drops)[0] || 'missing', qty: 1 },
    ][choice];
    const before = structuredClone(h.state);
    const result = h.run(payload, actor);
    if (!result.accepted) assert.deepEqual(h.state, before);
    for (const wallet of Object.values(h.state.wallets)) assert.ok(Number.isSafeInteger(wallet) && wallet >= 0 && wallet <= LIMITS.wallet);
    for (const items of Object.values(h.state.inventories)) {
      assert.ok(Object.keys(items).length <= 6);
      for (const qty of Object.values(items)) assert.ok(Number.isSafeInteger(qty) && qty > 0 && qty <= LIMITS.stack);
    }
    for (const shop of Object.values(h.state.shops)) for (const qty of Object.values(shop.stock)) assert.ok(Number.isSafeInteger(qty) && qty >= 0);
  }
});

function fundedPair() {
  const h = harness(2); h.cash();
  h.must({ kind: 'transfer_cash', recipientId: 'p1', amount: 5000 });
  return h;
}

test('independent players buy different shops from ONE observed snapshot without rebasing either intent', () => {
  const h = fundedPair();
  const a = h.envelope({ kind: 'shop_buy', shopId: 'fixture_drinks', itemId: 'bottled_water', qty: 1 });
  const b = h.envelope({ kind: 'shop_buy', shopId: 'fixture_ingredients', itemId: 'herbs', qty: 1 });
  const ctx = h.context({ now: h.state.now + 250 });
  const first = reduceEconomy(h.state, 'p0', a, ctx); assert.ok(first.accepted);
  const second = reduceEconomy(first.state, 'p1', b, ctx); assert.ok(second.accepted, second.reason);
  assert.equal(b.expectedRevision, a.expectedRevision); assert.ok(b.expectedRevision < first.state.revision);
  assert.equal(second.state.wallets.p0, 5000); assert.equal(second.state.wallets.p1, 0);
  assert.equal(second.state.inventories.p0.bottled_water, 1); assert.equal(second.state.inventories.p1.herbs, 1);
  assert.equal(reduceEconomy(second.state, 'p1', b, ctx).reason, 'replay');
});

test('eight funded actors can commit eight independent purchases from the same snapshot', () => {
  const initial = harness();
  const anchors = { shops: [...Object.values(initial.state.shops).map(({ id, kind }) => ({ id, kind })),
    ...Array.from({ length: 7 }, (_, i) => ({ id: `extra_ingredients_${i + 1}`, kind: 'ingredients' }))],
  cashSites: Object.values(initial.state.cashSites), tourists: Object.values(initial.state.tourists) };
  const h = harness(8, { anchors });
  for (let i = 0; i < 3; i++) { if (i) h.wait(45000); h.cash(); }
  for (const recipientId of h.ids.slice(1)) h.must({ kind: 'transfer_cash', recipientId, amount: 5000 });
  const actions = h.ids.map((actorId, i) => ({ actorId, action: h.envelope({ kind: 'shop_buy',
    shopId: i ? `extra_ingredients_${i}` : 'fixture_ingredients', itemId: 'herbs', qty: 1 }) }));
  const ctx = h.context({ now: h.state.now + 250 });
  for (const { actorId, action } of actions) {
    const result = reduceEconomy(h.state, actorId, action, ctx);
    assert.ok(result.accepted, `${actorId}: ${result.reason}`); h.state = result.state;
  }
  assert.equal(new Set(actions.map(row => row.action.expectedRevision)).size, 1);
  for (const actorId of h.ids) assert.equal(h.state.inventories[actorId].herbs, 1);
});

test('same-shop different SKUs commute, same stock or same owner remains a real conflict', () => {
  const h = fundedPair();
  const a = h.envelope({ kind: 'shop_buy', shopId: 'fixture_altar', itemId: 'candles', qty: 1 });
  const b = h.envelope({ kind: 'shop_buy', shopId: 'fixture_altar', itemId: 'incense', qty: 1 });
  const ctx = h.context({ now: h.state.now + 250 });
  const first = reduceEconomy(h.state, 'p0', a, ctx); assert.ok(first.accepted);
  assert.ok(reduceEconomy(first.state, 'p1', b, ctx).accepted);
  assert.equal(reduceEconomy(first.state, 'p1', { ...b, itemId: 'candles' }, ctx).reason, 'stale_revision');
  assert.equal(reduceEconomy(first.state, 'p0', { ...b, actionId: 'same_actor' }, { ...ctx, now: ctx.now + 250 }).reason, 'stale_revision');
});

test('live quote can be accepted while another player shops; tourist mutation invalidates stale quotes', () => {
  const h = fundedPair(); h.grant([['bottled_water', 1]]);
  h.must({ kind: 'offer_water', touristId: 'fixture_tourist_1', price: 50000 });
  const offer = h.state.tourists.fixture_tourist_1.offer;
  const reply = h.envelope({ kind: 'trade_reply', touristId: 'fixture_tourist_1', offerId: offer.id, reply: 'accept' });
  h.must({ kind: 'shop_buy', shopId: 'fixture_ingredients', itemId: 'herbs', qty: 1 }, 'p1');
  const accepted = reduceEconomy(h.state, 'p0', reply, h.context());
  assert.ok(accepted.accepted, accepted.reason);
  assert.equal(accepted.state.wallets.p0, h.state.wallets.p0 + offer.counterPrice);
  h.state = accepted.state;
  h.wait(45000);
  const staleOffer = h.envelope({ kind: 'offer_water', touristId: 'fixture_tourist_1', price: 9000 });
  h.grant([['bottled_water', 1]], 'p1');
  h.must({ kind: 'offer_water', touristId: 'fixture_tourist_1', price: 9000 }, 'p1');
  assert.equal(reduceEconomy(h.state, 'p0', staleOffer, h.context()).reason, 'stale_revision');
});

test('ritual grants/consumption, incoming cash, recovery and rejoin stamp the affected owner watermark', () => {
  const h = fundedPair();
  const intent = () => h.envelope({ kind: 'shop_buy', shopId: 'fixture_ingredients', itemId: 'herbs', qty: 1 });
  const unrelated = intent(); h.grant([['pot', 1]], 'p1');
  assert.ok(reduceEconomy(h.state, 'p0', unrelated, h.context({ now: h.state.now + 250 })).accepted);
  const ownInventory = intent(); h.grant([['pot', 1]], 'p0');
  assert.equal(reduceEconomy(h.state, 'p0', ownInventory, h.context()).reason, 'stale_revision');
  const incoming = intent(); h.must({ kind: 'transfer_cash', recipientId: 'p0', amount: 1 }, 'p1');
  assert.equal(reduceEconomy(h.state, 'p0', incoming, h.context()).reason, 'stale_revision');
  const beforeCapture = intent(); h.state = recoverPlayerEconomy(h.state, 'p0', h.context(), { disconnect: true }).state;
  h.state = registerEconomyPlayer(h.state, 'p0', h.context()).state;
  assert.equal(reduceEconomy(h.state, 'p0', beforeCapture, h.context()).reason, 'stale_revision');
});

test('restock invalidates an old stock quote even if the quantity returns to the same value', () => {
  const h = fundedPair();
  const action = h.envelope({ kind: 'shop_buy', shopId: 'fixture_ingredients', itemId: 'herbs', qty: 1 });
  const count = h.state.shops.fixture_ingredients.stock.herbs;
  h.wait(45000);
  assert.equal(h.state.shops.fixture_ingredients.stock.herbs, count);
  assert.equal(reduceEconomy(h.state, 'p0', action, h.context()).reason, 'stale_revision');
});

test('bounded per-resource history keeps a monotonic replay floor after ephemeral drop churn', () => {
  const h = harness();
  let original;
  for (let i = 0; i < 300; i++) {
    h.grant([['pot', 1]]);
    const drop = h.must({ kind: 'drop_item', itemId: 'pot', qty: 1 });
    original ||= drop.action;
    const dropId = Object.keys(h.state.drops)[0];
    h.must({ kind: 'take_item', dropId, qty: 1 });
    const consume = applyInventoryTransaction(h.state, { take: [{ ownerId: 'p0', itemId: 'pot', qty: 1 }] });
    assert.ok(consume.accepted); h.state = consume.state;
  }
  assert.equal(h.state.processed.length, LIMITS.replayCount);
  assert.ok(h.state.replayFloor > original.expectedRevision);
  assert.ok(Object.keys(h.state.resourceRevisions).length < LIMITS.replayCount * 2);
  assert.equal(reduceEconomy(h.state, 'p0', original, h.context()).reason, 'stale_revision');
  const oldFuture = h.envelope({ kind: 'drop_item', itemId: 'pot', qty: 1, expectedRevision: h.state.revision + 1 });
  assert.equal(reduceEconomy(h.state, 'p0', oldFuture, h.context()).reason, 'stale_revision');
});

test('legacy host state upgrade fences unreconstructable old resource history', () => {
  const h = fundedPair();
  const legacyHead = h.state.revision;
  delete h.state.resourceRevisions; delete h.state.replayFloor;
  const stale = h.envelope({ kind: 'shop_buy', shopId: 'fixture_ingredients', itemId: 'herbs', qty: 1, expectedRevision: 0 });
  assert.equal(reduceEconomy(h.state, 'p1', stale, h.context()).reason, 'stale_revision');
  h.wait(1);
  assert.equal(h.state.replayFloor, legacyHead);
  assert.equal(reduceEconomy(h.state, 'p1', stale, h.context()).reason, 'stale_revision');
  const fresh = h.envelope({ kind: 'shop_buy', shopId: 'fixture_ingredients', itemId: 'herbs', qty: 1 });
  assert.ok(reduceEconomy(h.state, 'p1', fresh, h.context()).accepted);
});

test('host-approved finite world fuel uses existing take_item, costs no cash and stays recoverable', () => {
  const h = harness(2);
  const sites = [
    { id: 'world_wood', itemId: 'firewood', qty: 1, x: 12, z: 24 },
    { id: 'world_coal', itemId: 'charcoal', qty: 1, x: 16, z: 24, approach: { x: 16, z: 25 } },
  ];
  const before = structuredClone(h.state);
  assert.equal(seedWorldFuelDrops(h.state, sites, h.context()).reason, 'invalid_fuel_sites');
  assert.equal(seedWorldFuelDrops(h.state, sites, h.context({ approvedFuelSiteIds: [] })).reason, 'fuel_site_not_approved');
  assert.deepEqual(h.state, before);
  const seeded = seedWorldFuelDrops(h.state, sites, h.context({ approvedFuelSiteIds: sites.map(s => s.id) }));
  assert.ok(seeded.accepted); h.state = seeded.state;
  const snapshot = economySnapshot(h.state);
  assert.equal(snapshot.fuelSites.world_wood.x, 12);
  const wood = Object.values(h.state.drops).find(drop => drop.itemId === 'firewood');
  rejectedWithoutMutation(h, { kind: 'take_item', dropId: wood.id, qty: 1 }, 'not_near_drop', 'p0', { nearDropIds: [] });
  h.must({ kind: 'take_item', dropId: wood.id, qty: 1 });
  assert.equal(h.state.wallets.p0, 0); assert.equal(h.state.inventories.p0.firewood, 1);
  assert.equal(seedWorldFuelDrops(h.state, sites, h.context({ approvedFuelSiteIds: sites.map(s => s.id) })).reason, 'fuel_site_already_seeded');
  h.state = recoverPlayerEconomy(h.state, 'p0', h.context(), { disconnect: true }).state;
  const recoveredWood = Object.values(h.state.drops).find(drop => drop.itemId === 'firewood');
  assert.equal(recoveredWood.siteId, h.state.recoverySiteId);
  h.must({ kind: 'take_item', dropId: recoveredWood.id, qty: 1 }, 'p1');
  h.wait(45000);
  assert.equal(Object.values(h.state.drops).filter(drop => drop.itemId === 'firewood').length, 0);
  // The fallback shop stock is still available independently of finite world fuel.
  h.must({ kind: 'cash_pickup', cashSiteId: 'fixture_cash_1' }, 'p1');
  h.must({ kind: 'shop_buy', shopId: 'fixture_kitchen', itemId: 'charcoal', qty: 1 }, 'p1');
});

test('world fuel rejects unsafe/unapproved/oversize/unknown grants atomically', () => {
  const h = harness();
  const site = { id: 'wood', itemId: 'firewood', qty: 1, x: 1, z: 2 };
  const context = h.context({ approvedFuelSiteIds: ['wood'] });
  for (const bad of [{ ...site, qty: NaN }, { ...site, qty: 21 }, { ...site, x: Infinity },
    { ...site, itemId: 'mi_quang' }, { ...site, approach: { x: 0 } }]) {
    const result = seedWorldFuelDrops(h.state, [site, bad], context);
    assert.equal(result.accepted, false); assert.equal(result.state, h.state); assert.deepEqual(h.state.drops, {});
  }
  rejectedWithoutMutation(h, { kind: 'seed_world_fuel', fuelSites: [site] }, 'invalid_action');
});

test('risk confirmation survives unrelated team updates, preserves original quote revision and invalidates relevant changes', () => {
  const h = harness(2); h.grant([['bottled_water', 1]]);
  const sent = [];
  const ui = createEconomyUI({ actorId: 'p0', sendAction: action => sent.push(action), nextActionId: () => 'risk_scoped' });
  ui.update(economySnapshot(h.state));
  const quotedRevision = h.state.revision;
  ui.offer('fixture_tourist_1', '60001');
  h.must({ kind: 'cash_pickup', cashSiteId: 'fixture_cash_1' }, 'p1');
  ui.update(economySnapshot(h.state));
  assert.equal(ui.hasRiskConfirmation(), true);
  assert.ok(ui.confirmRisk().accepted);
  assert.equal(sent[0].expectedRevision, quotedRevision);
  assert.ok(sent[0].expectedRevision < h.state.revision);
  const result = reduceEconomy(h.state, 'p0', sent[0], h.context());
  assert.ok(result.accepted, result.reason);
  assert.equal(result.events.filter(e => e.type === 'life_loss_requested').length, 1);
  ui.offer('fixture_tourist_2', '60001');
  h.grant([['pot', 1]]); ui.update(economySnapshot(h.state));
  assert.equal(ui.hasRiskConfirmation(), false); ui.dispose();
});
