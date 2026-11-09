// Black-box behavioural cases for S07's public reducer API (CONTRACT.md §S07).
import { Suite, load, assert, eq, same, clone, deepFreeze, rng, pick, blocked, FIXTURE_LABEL, fixtureAnchors } from './miquang-claude-qa-lib.mjs';

export const suite = new Suite('economy');
const requires = ['economy'];
const ROUND = 'round-qa-economy';
const eco = () => load('economy');

async function harness(playerIds = ['p1', 'p2'], seed = 48271) {
  const m = await eco();
  const anchors = fixtureAnchors();
  let now = 1000, n = 0;
  const h = {
    m, anchors, state: m.createEconomy({ seed, playerIds, anchors, roundId: ROUND }),
    tick(ms = 300) { now += ms; return now; },
    get now() { return now; },
    ctx(overrides = {}) {
      return { now, roundId: ROUND, playerPos: { x: 1, z: 1 }, alivePlayers: Object.keys(h.state.wallets),
        nearShopIds: anchors.shops.map(s => s.id), nearTouristIds: anchors.tourists.map(t => t.id),
        nearDropIds: [...anchors.cashSites.map(s => s.id), ...Object.keys(h.state.drops)],
        stoppedVendorIds: ['shop_vendor'], dropSiteId: 'cash_a', ...overrides };
    },
    action(kind, payload = {}) { return { kind, roundId: ROUND, actionId: `a${++n}`, expectedRevision: h.state.revision, ...payload }; },
    raw(actor, action, overrides) { return m.reduceEconomy(h.state, actor, action, h.ctx(overrides)); },
    // Sends and commits an accepted result, as Game would.
    send(actor, kind, payload, overrides) {
      h.tick();
      const action = h.action(kind, payload), result = m.reduceEconomy(h.state, actor, action, h.ctx(overrides));
      if (result.accepted) h.state = result.state;
      return { ...result, action };
    },
    give(ownerId, itemId, qty = 1) {
      const r = m.applyInventoryTransaction(h.state, { give: [{ ownerId, itemId, qty }] });
      assert(r.accepted, `fixture give ${itemId}`, r.reason); h.state = r.state;
    },
    fund(actor, amount) { h.state = { ...h.state, wallets: { ...h.state.wallets, [actor]: amount } }; },
  };
  return h;
}
const totalCash = s => Object.values(s.wallets).reduce((a, b) => a + b, 0) + Object.values(s.drops).filter(d => d.itemId === null).reduce((a, d) => a + d.qty, 0);
function itemCounts(s) {
  const out = {};
  const add = (id, q) => { out[id] = (out[id] || 0) + q; };
  for (const inv of Object.values(s.inventories)) for (const [id, q] of Object.entries(inv)) add(id, q);
  for (const d of Object.values(s.drops)) if (d.itemId !== null) add(d.itemId, d.qty);
  return out;
}
const tourist = (h, i = 0) => h.anchors.tourists[i].id;

const opts = { requires, fixture: FIXTURE_LABEL };

suite.case('E01', 'Same actionId cannot be spent twice', { ...opts, severity: 'critical' }, async () => {
  const h = await harness(); h.fund('p1', 100000);
  const a = h.action('shop_buy', { shopId: 'shop_drinks', itemId: 'bottled_water', qty: 1 });
  h.tick(); const first = h.raw('p1', a); assert(first.accepted, 'first buy accepted', first.reason); h.state = first.state;
  h.tick(); const again = h.raw('p1', { ...a, expectedRevision: h.state.revision });
  assert(!again.accepted, 'replay with refreshed revision must be refused', again);
  eq(again.state, h.state, 'replay leaves state identical');
  eq(h.state.wallets.p1, 95000, 'charged once');
});

suite.case('E02', 'Replay stays refused after bounded receipt cache evicts the id', { ...opts, severity: 'critical' }, async () => {
  const h = await harness(['p1'], 7);
  const limit = (await eco()).LIMITS.replayCount;
  h.fund('p1', 100000);
  h.give('p1', 'pork', 1);
  const first = h.send('p1', 'drop_item', { itemId: 'pork', qty: 1 });
  assert(first.accepted, 'drop accepted', first.reason);
  const dropId = Object.keys(h.state.drops)[0];
  const original = h.send('p1', 'take_item', { dropId, qty: 1 });
  assert(original.accepted, 'take accepted', original.reason);
  for (let i = 0; i < limit + 5; i++) {
    const a = h.send('p1', 'drop_item', { itemId: 'pork', qty: 1 }); assert(a.accepted, `churn drop ${i}`, a.reason);
    const b = h.send('p1', 'take_item', { dropId: Object.keys(h.state.drops)[0], qty: 1 }); assert(b.accepted, `churn take ${i}`, b.reason);
  }
  h.tick();
  const before = clone(h.state);
  const replay = h.raw('p1', original.action);
  assert(!replay.accepted, 'unchanged old packet must be refused after eviction', replay);
  eq(h.state, before, 'no state change');
  return { detail: `cache=${limit}, refused with ${replay.reason}` };
});

suite.case('E03', 'Malformed offers/prices are refused without side effects', { ...opts, severity: 'high' }, async () => {
  const h = await harness(); h.give('p1', 'bottled_water', 2);
  const bad = [0, -1, -5000, 1.5, 9000.0001, NaN, Infinity, -Infinity, '9000', null, undefined, [], {}, true, 2 ** 53, Number.MAX_VALUE, 1_000_001];
  for (const price of bad) {
    h.tick(); const before = clone(h.state);
    const r = h.raw('p1', h.action('offer_water', { touristId: tourist(h), price }));
    assert(!r.accepted, `price ${String(price)} refused`, r);
    eq(h.state, before, 'state untouched');
    eq(r.events, [], 'no events');
  }
  const protoPayload = JSON.parse('{"kind":"offer_water","__proto__":{"price":9000},"constructor":{"x":1}}');
  const r = h.raw('p1', { ...protoPayload, roundId: ROUND, actionId: 'proto', expectedRevision: h.state.revision, touristId: tourist(h) });
  assert(!r.accepted, 'prototype-pollution shaped payload refused', r);
  eq(({}).price, undefined, 'Object.prototype untouched');
});

suite.case('E04', 'Reducers do not mutate input (deep-frozen state, all action kinds)', { ...opts, severity: 'high' }, async () => {
  const h = await harness(); h.fund('p1', 100000); h.give('p1', 'bottled_water', 3); h.give('p1', 'pork', 2);
  const frozen = deepFreeze(clone(h.state));
  const calls = [
    ['cash_pickup', { cashSiteId: 'cash_a' }], ['shop_buy', { shopId: 'shop_drinks', itemId: 'bottled_water', qty: 1 }],
    ['offer_water', { touristId: tourist(h), price: 9000 }], ['offer_water', { touristId: tourist(h), price: 40000 }],
    ['offer_water', { touristId: tourist(h), price: 70000, confirmRisk: true }], ['drop_item', { itemId: 'pork', qty: 1 }],
    ['transfer_cash', { recipientId: 'p2', amount: 1000 }],
  ];
  h.tick();
  for (const [kind, payload] of calls) {
    const r = (await eco()).reduceEconomy(frozen, 'p1', { kind, roundId: ROUND, actionId: `f-${kind}-${payload.price || 0}`, expectedRevision: frozen.revision, ...payload }, h.ctx());
    assert(r.accepted, `${kind} accepted on frozen input`, r.reason);
  }
});

suite.case('E05', 'Failed buy changes nothing: no cash, no stock, no full inventory, wrong shop', { ...opts, severity: 'critical' }, async () => {
  const h = await harness();
  const buy = (patch = {}) => h.raw('p1', h.action('shop_buy', { shopId: 'shop_ingredients', itemId: 'pork', qty: 1, ...patch }));
  h.tick();
  let r = buy(); eq(r.reason, 'insufficient_cash', 'no money'); eq(r.state, h.state, 'unchanged');
  h.fund('p1', 1000000);
  h.tick(); r = buy({ qty: 21 }); assert(!r.accepted, 'over-stack refused', r);
  h.tick(); r = buy({ itemId: 'charcoal' }); assert(!r.accepted, 'item not sold at this shop refused', r);
  for (const id of ['pork', 'shrimp', 'seasoning', 'herbs', 'peanuts', 'sesame_cracker']) h.give('p1', id, 1);
  const before = clone(h.state);
  h.tick(); r = h.raw('p1', h.action('shop_buy', { shopId: 'shop_drinks', itemId: 'bottled_water', qty: 1 }));
  eq(r.reason, 'inventory_full', '7th distinct item refused'); eq(h.state, before, 'cash and stock unchanged');
  const stock = h.state.shops.shop_ingredients.stock.pork;
  h.tick(); r = buy({ qty: stock + 1 }); eq(r.reason, 'out_of_stock', 'stock enforced');
});

suite.case('E06', 'Two buyers race the last unit: one sale, loser unchanged', { ...opts, severity: 'critical' }, async () => {
  const h = await harness(); h.fund('p1', 100000); h.state.wallets.p2 = 100000;
  const stock = h.state.shops.shop_kitchen.stock;
  h.state.shops.shop_kitchen.stock = { ...stock, pot: 1 };
  h.tick();
  const shared = { shopId: 'shop_kitchen', itemId: 'pot', qty: 1 };
  const a = h.action('shop_buy', shared), b = h.action('shop_buy', shared);
  const first = h.raw('p1', a); assert(first.accepted, 'first accepted', first.reason); h.state = first.state;
  const second = h.raw('p2', { ...b, expectedRevision: h.state.revision });
  eq(second.reason, 'out_of_stock', 'loser told out of stock');
  eq(h.state.wallets.p2, 100000, 'loser keeps money');
  eq(h.state.inventories.p2.pot, undefined, 'loser has no pot');
  eq(h.state.shops.shop_kitchen.stock.pot, 0, 'stock exactly exhausted');
});

suite.case('E07', 'Fuzz: cash and held goods conserved over random multi-player play', { ...opts, severity: 'critical' }, async () => {
  const m = await eco(); let accepted = 0, refused = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const r = rng(seed * 991), players = Array.from({ length: 1 + (seed % 8) }, (_, i) => `p${i}`), h = await harness(players, seed);
    players.forEach(p => { h.state.wallets[p] = 30000; });
    let cash = totalCash(h.state), goods = itemCounts(h.state);
    for (let step = 0; step < 900; step++) {
      h.tick(50 + r() * 400);
      const adv = m.advanceEconomy(h.state, h.ctx()); assert(adv.accepted, 'advance', adv.reason);
      h.state = adv.state;
      const actor = pick(r, players), roll = r(), itemIds = Object.keys(h.state.catalog.items).filter(i => i !== 'mi_quang');
      const held = Object.keys(h.state.inventories[actor]), drops = Object.values(h.state.drops), price = Math.floor(r() * 70000) + 1;
      let plan;
      if (roll < .12) plan = ['cash_pickup', { cashSiteId: pick(r, h.anchors.cashSites).id }];
      else if (roll < .42) { const shop = pick(r, h.anchors.shops), ids = Object.keys(h.state.shops[shop.id].stock); plan = [shop.kind === 'vendor' ? 'vendor_buy' : 'shop_buy', { shopId: shop.id, itemId: pick(r, ids.length ? ids : itemIds), qty: 1 + Math.floor(r() * 3) }]; }
      else if (roll < .6) plan = ['offer_water', { touristId: pick(r, h.anchors.tourists).id, price, confirmRisk: r() < .2 ? true : undefined }];
      else if (roll < .7) { const t = Object.values(h.state.tourists).find(x => x.offer?.actorId === actor); if (t) plan = ['trade_reply', { touristId: t.id, offerId: t.offer.id, reply: r() < .7 ? 'accept' : 'reject' }]; }
      else if (roll < .8 && held.length) plan = ['drop_item', { itemId: pick(r, held), qty: 1 }];
      else if (roll < .9 && drops.length) { const d = pick(r, drops); plan = d.itemId === null ? ['cash_pickup', { dropId: d.id }] : ['take_item', { dropId: d.id, qty: 1 }]; }
      else if (players.length > 1) plan = ['transfer_cash', { recipientId: pick(r, players), amount: 1 + Math.floor(r() * 9000) }];
      if (!plan) continue;
      const [kind, payload] = plan, cleaned = Object.fromEntries(Object.entries(payload).filter(([, v]) => v !== undefined));
      const before = cash;
      const result = h.send(actor, kind, cleaned);
      if (!result.accepted) { refused++; assert(same(result.state, h.state) , 'refusal returns unchanged state'); continue; }
      accepted++;
      const receipts = result.events.filter(e => e.type === 'economy_receipt');
      for (const e of receipts) {
        if (e.kind === 'cash_pickup' && payload.cashSiteId) cash += e.amount;
        if (e.kind === 'shop_buy' || e.kind === 'vendor_buy') { cash -= e.amount; goods[e.itemId] = (goods[e.itemId] || 0) + e.qty; }
        if (e.kind === 'water_sale') { cash += e.amount; goods.bottled_water--; }
      }
      eq(totalCash(h.state), cash, `cash conservation ${kind} seed ${seed} step ${step} (was ${before})`);
      const counts = itemCounts(h.state);
      for (const id of Object.keys({ ...goods, ...counts })) eq(counts[id] || 0, goods[id] || 0, `goods conservation ${id} on ${kind} seed ${seed} step ${step}`);
      for (const inv of Object.values(h.state.inventories)) {
        assert(Object.keys(inv).length <= 6, 'slot bound');
        for (const q of Object.values(inv)) assert(Number.isSafeInteger(q) && q > 0 && q <= m.LIMITS.stack, 'stack bound', q);
      }
      for (const w of Object.values(h.state.wallets)) assert(Number.isSafeInteger(w) && w >= 0 && w <= m.LIMITS.wallet, 'wallet bound', w);
    }
  }
  assert(accepted > 2000, 'fuzz exercised accepted paths', accepted);
  return { detail: `accepted=${accepted} refused=${refused}`, metrics: { accepted, refused } };
});

suite.case('E08', 'Every player dies/disconnects with goods: all cash and items recoverable', { ...opts, severity: 'critical' }, async () => {
  for (const disconnect of [false, true]) {
    const m = await eco(), players = ['p1', 'p2', 'p3'], h = await harness(players);
    players.forEach((p, i) => { h.state.wallets[p] = 11000 + i; h.give(p, 'pork', 2); h.give(p, 'bottled_water', 1 + i); });
    const cash = totalCash(h.state), goods = itemCounts(h.state);
    for (const p of players) { h.tick(); const r = m.recoverPlayerEconomy(h.state, p, h.ctx(), { disconnect }); assert(r.accepted, 'recover', r.reason); h.state = r.state; }
    eq(totalCash(h.state), cash, 'no cash vanished'); eq(itemCounts(h.state), goods, 'no goods vanished');
    assert(Object.values(h.state.wallets).every(w => w === 0), 'wallets emptied into drops');
    h.tick();
    if (disconnect) { const j = m.registerEconomyPlayer(h.state, 'p9', h.ctx()); assert(j.accepted, 'replacement joins', j.reason); h.state = j.state; }
    const actor = disconnect ? 'p9' : 'p1';
    for (const drop of Object.values(h.state.drops)) {
      const r = drop.itemId === null ? h.send(actor, 'cash_pickup', { dropId: drop.id }) : h.send(actor, 'take_item', { dropId: drop.id, qty: Math.min(drop.qty, m.LIMITS.stack) });
      assert(r.accepted, `recover ${drop.itemId ?? 'cash'}`, r.reason);
    }
    eq(Object.keys(h.state.drops), [], 'all drops collected by survivor');
    eq(h.state.wallets[actor], cash, 'survivor regained full cash');
  }
});

suite.case('E09', 'Carried cooked meal survives carrier loss', { ...opts, severity: 'critical' }, async () => {
  const m = await eco(), h = await harness(['p1', 'p2']);
  h.give('p1', 'mi_quang', 1); h.tick();
  const r = m.recoverPlayerEconomy(h.state, 'p1', h.ctx(), { disconnect: true }); assert(r.accepted, 'recover', r.reason); h.state = r.state;
  const drop = Object.values(h.state.drops).find(d => d.itemId === 'mi_quang'); assert(drop, 'meal became a recovery drop', h.state.drops);
  const t = h.send('p2', 'take_item', { dropId: drop.id, qty: 1 }); assert(t.accepted, 'teammate picks up meal', t.reason);
  eq(h.state.inventories.p2.mi_quang, 1, 'exactly one meal');
});

suite.case('E10', 'Long run stays bounded: restock, receipts, replay cache, drops, snapshot', { ...opts, severity: 'high' }, async () => {
  const m = await eco(), h = await harness(['p1', 'p2']); h.fund('p1', 5000000);
  let maxBytes = 0, maxDrops = 0;
  for (let i = 0; i < 4000; i++) {
    h.tick(400);
    const a = m.advanceEconomy(h.state, h.ctx()); h.state = a.state;
    if (i % 3 === 0) h.send('p1', 'shop_buy', { shopId: 'shop_drinks', itemId: 'bottled_water', qty: 1 });
    if (i % 11 === 0 && h.state.inventories.p1.bottled_water > 1) h.send('p1', 'drop_item', { itemId: 'bottled_water', qty: 1 });
    if (i % 200 === 0) { const r = m.recoverPlayerEconomy(h.state, 'p1', h.ctx()); if (r.accepted) h.state = r.state; }
    for (const shop of Object.values(h.state.shops)) for (const [id, qty] of Object.entries(shop.stock)) assert(qty <= h.state.catalog.items[id].stock && qty >= 0, `restock bound ${id}`, qty);
    maxDrops = Math.max(maxDrops, Object.keys(h.state.drops).length);
    if (i % 100 === 0) maxBytes = Math.max(maxBytes, JSON.stringify(m.economySnapshot(h.state)).length);
  }
  assert(h.state.processed.length <= m.LIMITS.replayCount, 'replay cache bounded', h.state.processed.length);
  assert(h.state.receipts.length <= m.LIMITS.receiptCount, 'receipts bounded', h.state.receipts.length);
  assert(maxDrops <= 60, 'drop table bounded by merge rule', maxDrops);
  return { detail: `maxDrops=${maxDrops}, maxSnapshotBytes=${maxBytes}`, metrics: { maxDrops, maxBytes } };
});

suite.case('E11', 'Tourist valuation: stable inside a window, reproducible, hidden from snapshot', { ...opts, severity: 'high' }, async () => {
  const m = await eco(), h = await harness(), id = tourist(h); h.give('p1', 'bottled_water', 5);
  const counter = h.send('p1', 'offer_water', { touristId: id, price: 40000 });
  assert(counter.accepted, 'counteroffer path', counter.reason);
  const offer = counter.events.find(e => e.type === 'counteroffer'); assert(offer, 'counter event', counter.events);
  // Time, other tourists and other players inside this window cannot move the number.
  h.tick(5000); h.state = m.advanceEconomy(h.state, h.ctx()).state;
  h.give('p2', 'bottled_water', 1); const other = h.send('p2', 'offer_water', { touristId: h.anchors.tourists[1].id, price: 9000 }); assert(other.accepted, 'other sale', other.reason);
  eq(h.state.tourists[id].offer.counterPrice, offer.counterPrice, 'counter stable in window');
  const twin = await harness(); twin.give('p1', 'bottled_water', 1);
  const c2 = twin.send('p1', 'offer_water', { touristId: id, price: 40000 });
  eq(c2.events.find(e => e.type === 'counteroffer').counterPrice, offer.counterPrice, 'same seed reproduces valuation');
  const snapshotText = JSON.stringify({ ...m.economySnapshot(h.state), tourists: {} });
  assert(!snapshotText.includes('"seed"'), 'snapshot omits seed');
  const accepted = h.send('p1', 'trade_reply', { touristId: id, offerId: offer.id, reply: 'accept' });
  assert(accepted.accepted, 'accept counter', accepted.reason);
  eq(accepted.events.find(e => e.type === 'economy_receipt').amount, offer.counterPrice, 'sold at quoted counter, not a re-roll');
});

suite.case('E12', 'Gross overprice: explicit confirm, one life request, no money or water change', { ...opts, severity: 'critical' }, async () => {
  const m = await eco(), h = await harness(), id = tourist(h); h.give('p1', 'bottled_water', 2);
  const risky = m.LIMITS.riskyAbove + 1, w0 = h.state.wallets.p1;
  let r = h.send('p1', 'offer_water', { touristId: id, price: risky });
  eq(r.reason, 'risk_confirmation_required', 'unconfirmed overprice gets a warning, not a penalty'); eq(r.events, [], 'no life request');
  r = h.send('p1', 'offer_water', { touristId: id, price: risky, confirmRisk: true });
  assert(r.accepted, 'confirmed overprice processed', r.reason);
  const penalties = r.events.filter(e => e.type === 'life_loss_requested');
  eq(penalties.length, 1, 'exactly one life request'); eq(penalties[0].reason, 'tourist_overprice', 'contract reason');
  eq(h.state.wallets.p1, w0, 'no cash credited'); eq(h.state.inventories.p1.bottled_water, 2, 'water retained');
  h.tick(); const replay = h.raw('p1', { ...r.action, expectedRevision: h.state.revision });
  assert(!replay.accepted && !replay.events.length, 'replayed overprice cannot request a second life', replay);
  h.tick(m.LIMITS.touristMs + 1); h.state = m.advanceEconomy(h.state, h.ctx()).state;
  const second = h.send('p1', 'offer_water', { touristId: id, price: risky, confirmRisk: true });
  const ids = [penalties[0].eventId, second.events.find(e => e.type === 'life_loss_requested')?.eventId];
  assert(ids[1] && ids[0] !== ids[1], 'a genuinely new overprice has a new eventId', ids);
});

suite.case('E13', 'No money from nothing: trade lifecycle cannot be double-collected', { ...opts, severity: 'critical' }, async () => {
  const m = await eco(), h = await harness(), id = tourist(h); h.give('p1', 'bottled_water', 1);
  let r = h.send('p2', 'offer_water', { touristId: id, price: 9000 }); eq(r.reason, 'missing_item', 'no water, no sale');
  r = h.send('p1', 'offer_water', { touristId: id, price: 40000 });
  const offer = r.events.find(e => e.type === 'counteroffer');
  r = h.send('p2', 'trade_reply', { touristId: id, offerId: offer.id, reply: 'accept' }); eq(r.reason, 'offer_unavailable', 'other player cannot take the offer');
  r = h.send('p1', 'trade_reply', { touristId: id, offerId: offer.id, reply: 'accept' }); assert(r.accepted, 'accept', r.reason);
  const wallet = h.state.wallets.p1;
  r = h.send('p1', 'trade_reply', { touristId: id, offerId: offer.id, reply: 'accept' }); assert(!r.accepted, 'second accept refused', r);
  eq(h.state.wallets.p1, wallet, 'paid once'); eq(h.state.inventories.p1.bottled_water, undefined, 'bottle gone');
  h.give('p1', 'bottled_water', 1);
  const tw = h.anchors.tourists[1].id;
  r = h.send('p1', 'offer_water', { touristId: tw, price: 40000 }); assert(r.accepted, 'second counter', r.reason);
  const stale = r.events.find(e => e.type === 'counteroffer');
  h.tick(m.LIMITS.tradeMs + 1); h.state = m.advanceEconomy(h.state, h.ctx()).state;
  r = h.send('p1', 'trade_reply', { touristId: tw, offerId: stale.id, reply: 'accept' }); eq(r.reason, 'offer_unavailable', 'expired offer cannot be accepted');
});

suite.case('E14', 'Absent host authority context fails closed', { ...opts, severity: 'high' }, async () => {
  const h = await harness(); h.fund('p1', 100000); h.tick();
  const a = h.action('shop_buy', { shopId: 'shop_drinks', itemId: 'bottled_water', qty: 1 });
  for (const missing of ['nearShopIds', 'alivePlayers', 'playerPos', 'now', 'roundId']) {
    const ctx = h.ctx(); delete ctx[missing];
    const r = (await eco()).reduceEconomy(h.state, 'p1', a, ctx);
    assert(!r.accepted, `refused without ${missing}`, r);
  }
  let r = h.raw('p1', a, { nearShopIds: [] }); eq(r.reason, 'not_near_shop', 'proximity from host only');
  r = h.raw('p1', a, { alivePlayers: ['p2'] }); assert(!r.accepted, 'dead/incapacitated actor refused', r);
  r = h.raw('ghost_peer', a); eq(r.reason, 'unknown_actor', 'unknown actor');
  r = h.raw('p1', { ...a, roundId: 'round-old' }); assert(!r.accepted, 'stale round refused', r);
  r = h.raw('p1', { ...a, wallet: 999999 }); assert(!r.accepted, 'client-authored balance refused', r);
  r = h.raw('p1', h.action('vendor_buy', { shopId: 'shop_vendor', itemId: 'banh_bao', qty: 1 }), { stoppedVendorIds: [] }); eq(r.reason, 'vendor_not_stopped', 'vendor must be stopped');
});

suite.case('E15', '8-player bound enforced at creation and join', { ...opts, severity: 'medium' }, async () => {
  const m = await eco(), make = n => Array.from({ length: n }, (_, i) => `p${i}`), anchors = fixtureAnchors();
  m.createEconomy({ seed: 1, playerIds: make(8), anchors, roundId: ROUND });
  let threw = false; try { m.createEconomy({ seed: 1, playerIds: make(9), anchors, roundId: ROUND }); } catch { threw = true; }
  assert(threw, '9 players refused');
  const h = await harness(make(8)); h.tick();
  eq(m.registerEconomyPlayer(h.state, 'p9', h.ctx()).reason, 'invalid_join', '9th join refused');
});

// Lower bound only: no travel time, ghost, or human indecision. It answers whether
// money flow can ever stall, not whether the balance feels right.
suite.case('E16', 'Solo from zero cash can always fund the whole recipe, even after repeated losses', { ...opts, severity: 'critical', fixture: `${FIXTURE_LABEL}; 20 s synthetic travel between actions; no ghost` }, async () => {
  const m = await eco(), h = await harness(['solo']);
  const needed = m.REQUIRED_PURCHASES, cost = needed.reduce((sum, id) => sum + h.state.catalog.items[id].price, 0);
  const travel = 20000;
  let started = h.now, deaths = 0, safety = 0;
  const advance = ms => { h.tick(ms); h.state = m.advanceEconomy(h.state, h.ctx()).state; };
  const earnTo = goal => {
    while (h.state.wallets.solo < goal) {
      if (++safety > 20000) return false;
      const site = Object.values(h.state.cashSites).find(s => s.available);
      if (site) { advance(travel); const r = h.send('solo', 'cash_pickup', { cashSiteId: site.id }); if (r.accepted) continue; }
      if (h.state.wallets.solo >= 5000 && h.state.shops.shop_drinks.stock.bottled_water > 0) {
        advance(travel); const buy = h.send('solo', 'shop_buy', { shopId: 'shop_drinks', itemId: 'bottled_water', qty: 1 });
        if (buy.accepted) {
          advance(travel);
          const free = Object.values(h.state.tourists).find(t => t.availableAt <= h.now && !t.offer);
          if (free) { const s = h.send('solo', 'offer_water', { touristId: free.id, price: 9000 }); if (s.accepted) continue; }
        }
      }
      advance(5000);
    }
    return true;
  };
  for (const [i, itemId] of needed.entries()) {
    const shop = h.anchors.shops.find(s => Object.hasOwn(h.state.shops[s.id].stock, itemId));
    if (!earnTo(h.state.catalog.items[itemId].price)) assert(false, 'cash flow stalled', { itemId, wallet: h.state.wallets.solo });
    advance(travel);
    const r = h.send('solo', shop.kind === 'vendor' ? 'vendor_buy' : 'shop_buy', { shopId: shop.id, itemId, qty: 1 });
    assert(r.accepted, `buy ${itemId}`, r.reason);
    h.state = m.applyInventoryTransaction(h.state, { take: [{ ownerId: 'solo', itemId, qty: 1 }] }).state; // placed at site immediately
    if (i % 7 === 6 && deaths < 3) { // a capture mid-run: holdings drop and must be retrieved
      deaths++; const rec = m.recoverPlayerEconomy(h.state, 'solo', h.ctx()); h.state = rec.state;
      for (const d of Object.values(h.state.drops)) { advance(travel); const got = d.itemId === null ? h.send('solo', 'cash_pickup', { dropId: d.id }) : h.send('solo', 'take_item', { dropId: d.id, qty: d.qty }); assert(got.accepted, 'recover after death', got.reason); }
    }
  }
  const minutes = (h.now - started) / 60000;
  return { detail: `recipe cost ${cost}; ${needed.length} buys in ${minutes.toFixed(1)} game-min (lower bound, ${deaths} losses)`, metrics: { cost, minutes } };
});

suite.case('E17', 'Fuel is firewood OR charcoal in public required-purchase data', { requires, severity: 'low' }, async () => {
  const m = await eco(); const list = [...m.REQUIRED_PURCHASES];
  const wood = list.includes('firewood'), coal = list.includes('charcoal');
  if (wood && coal) assert(false, 'data requires both fuels', list);
  if (wood !== coal) return { status: 'NOTE', detail: `REQUIRED_PURCHASES names only ${wood ? 'firewood' : 'charcoal'}; charcoal route is proven functional by R02. Only S07 balance tooling reads it today; a progress UI built on it would mislabel a charcoal run.` };
});

suite.case('E18', 'Fuel can be gathered in the world through S07 host-approved fuel sites (BRIEF: gather firewood/charcoal)', { ...opts, severity: 'medium' }, async () => {
  const m = await eco(), h = await harness(['p1']);
  if (typeof m.seedWorldFuelDrops !== 'function') blocked('seedWorldFuelDrops not delivered by S07');
  const sites = [{ id: 'fuel_qa', itemId: 'firewood', qty: 2, x: 5, z: 5 }];
  const refused = m.seedWorldFuelDrops(h.state, sites, h.ctx({ approvedFuelSiteIds: [] }));
  assert(!refused.accepted, 'unapproved site refused', refused.reason);
  h.tick(); const seeded = m.seedWorldFuelDrops(h.state, sites, h.ctx({ approvedFuelSiteIds: ['fuel_qa'] }));
  assert(seeded.accepted, 'host seeds approved fuel', seeded.reason); h.state = seeded.state;
  const wallet = h.state.wallets.p1, drop = Object.values(h.state.drops).find(d => d.itemId === 'firewood');
  assert(drop, 'seeded fuel appears as a world drop', h.state.drops);
  const take = h.send('p1', 'take_item', { dropId: drop.id, qty: 1 });
  assert(take.accepted, 'player takes fuel with the normal pickup', take.reason);
  eq(h.state.inventories.p1.firewood, 1, 'fuel in inventory'); eq(h.state.wallets.p1, wallet, 'gathering costs no cash');
});

suite.case('E18b', 'A round actually offers gatherable fuel without host action', { ...opts, severity: 'medium' }, async () => {
  const m = await eco(), h = await harness(['p1']);
  for (let i = 0; i < 40; i++) { h.tick(30000); h.state = m.advanceEconomy(h.state, h.ctx()).state; }
  const fuel = Object.values(h.state.drops).filter(d => ['firewood', 'charcoal'].includes(d.itemId));
  if (fuel.length) return { detail: `${fuel.length} fuel drops appeared` };
  return { status: 'NOTE', detail: 'S07 keeps world fuel off until the host calls seedWorldFuelDrops. It needs S01 fuel anchors, the S03 fuelSites snapshot section and a S02 call. Until then fuel is shop-only in a round.' };
});

suite.case('E19', 'Pricing has real negotiation risk (asking high is not a free oracle)', { ...opts, severity: 'low' }, async () => {
  const m = await eco(), h = await harness(['p1']); h.give('p1', 'bottled_water', 4);
  const r = h.send('p1', 'offer_water', { touristId: tourist(h), price: m.LIMITS.riskyAbove });
  assert(r.accepted, 'offer', r.reason);
  const c = r.events.find(e => e.type === 'counteroffer');
  if (c) return { status: 'NOTE', detail: `Offering exactly riskyAbove (${m.LIMITS.riskyAbove}) is safe and returns the hidden maximum (${c.counterPrice}) as the counter. Dominant strategy: always ask ${m.LIMITS.riskyAbove}, then accept. Design call for S07/owner.` };
});
