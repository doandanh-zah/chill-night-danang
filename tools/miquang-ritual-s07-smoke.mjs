// Optional cross-worktree CPU smoke. No module copies or runtime hard dependency.
// Usage: node tools/miquang-ritual-s07-smoke.mjs /absolute/path/economy/index.js
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { createRitual, reduceRitual, ALTAR_ITEMS } from '../src/miquang/ritual/state.js';
if (!process.argv[2]?.startsWith('/')) throw new Error('Pass absolute path to actual S07 economy/index.js');
const E = await import(pathToFileURL(process.argv[2]));
const anchors = { ...E.FIXTURE_ANCHORS, kitchenSites: [{ id: 'cpu_kitchen', x: 0, z: 0 }], altar: { x: 20, z: 20 } };
for (const count of [1, 8]) {
  const ids = Array.from({ length: count }, (_, i) => `p${i}`), alive = [...ids], poses = Object.fromEntries(ids.map(id => [id, { x: 0, z: 0 }]));
  let economy = E.createEconomy({ seed: 42, playerIds: ids }), ritual = createRitual({ seed: 42, anchors }), now = 0, serial = 0, turn = 0, wins = 0;
  const context = actor => ({ roundId: 'smoke-round', now, phase: 'explore', alivePlayers: alive, playerPos: poses[actor], playerPositions: poses, getItemCount: (id, item) => economy.inventories[id]?.[item] ?? 0 });
  const eco = (actor, kind, payload, extra = {}) => {
    now += 250;
    const r = E.reduceEconomy(economy, actor, { roundId: 'smoke-round', actionId: `smoke-${++serial}`, expectedRevision: economy.revision, kind, ...payload }, { ...context(actor), ...extra });
    assert.equal(r.accepted, true, `${kind}: ${r.reason}`); economy = r.state; return r;
  };
  const ritualAction = (actor, kind, payload = {}, extra = {}) => {
    const r = reduceRitual(ritual, actor, { roundId: 'smoke-round', actionId: `smoke-${++serial}`, kind, ...payload }, { ...context(actor), ...extra });
    assert.equal(r.accepted, true, `${kind}: ${r.reason}`);
    const tx = E.applyInventoryTransaction(economy, { take: r.consume, give: r.grant }); assert.equal(tx.accepted, true, tx.reason);
    economy = tx.state; ritual = r.state; wins += r.events.filter(e => e.kind === 'won_requested').length;
  };
  const cash = actor => { now += 45000; eco(actor, 'cash_pickup', { cashSiteId: 'fixture_cash_1' }, { nearDropIds: ['fixture_cash_1'] }); };
  const buy = (actor, itemId) => {
    const row = economy.catalog.items[itemId]; while (economy.wallets[actor] < row.price) cash(actor);
    const shopId = `fixture_${row.shopKind}`;
    eco(actor, row.shopKind === 'vendor' ? 'vendor_buy' : 'shop_buy', { shopId, itemId, qty: 1 }, { nearShopIds: [shopId], stoppedVendorIds: row.shopKind === 'vendor' ? [shopId] : [] });
  };
  // Real cash -> purchased water -> stable counteroffer -> accepted sale.
  cash('p0'); buy('p0', 'bottled_water');
  eco('p0', 'offer_water', { touristId: 'fixture_tourist_1', price: 20000 }, { nearTouristIds: ['fixture_tourist_1'] });
  const offer = economy.tourists.fixture_tourist_1.offer; assert(offer);
  eco('p0', 'trade_reply', { touristId: 'fixture_tourist_1', offerId: offer.id, reply: 'accept' }, { nearTouristIds: ['fixture_tourist_1'] });
  const put = (kind, itemId, payload = {}, atAltar = false) => {
    const actor = ids[turn++ % count]; buy(actor, itemId); poses[actor] = atAltar ? { ...anchors.altar } : { x: 0, z: 0 };
    ritualAction(actor, kind, { itemId, ...payload }); return actor;
  };
  put('place_stove', 'stove_frame', { siteId: 'cpu_kitchen' }); put('place_pot', 'pot'); put('add_fuel', 'charcoal'); put('light_stove', 'lighter');
  for (const item of ritual.recipe.stock) put('add_ingredient', item);
  poses.p0 = { x: 0, z: 0 }; ritualAction('p0', 'cook_start');
  for (const item of ALTAR_ITEMS) put('place_altar', item, {}, true);
  now += 45000; ritualAction(null, 'tick', {}, { hostTick: true });
  for (const item of ritual.recipe.garnish) put('add_ingredient', item);
  poses.p0 = { x: 0, z: 0 }; ritualAction('p0', 'cook_start'); now += 8000; ritualAction(null, 'tick', {}, { hostTick: true });
  let carrier = put('serve', 'bowl_set');
  if (count === 8) {
    const r = E.recoverPlayerEconomy(economy, carrier, { now, roundId: 'smoke-round' }, { disconnect: true }); assert(r.accepted); economy = r.state;
    alive.splice(alive.indexOf(carrier), 1);
    const drop = Object.values(economy.drops).find(d => d.itemId === 'mi_quang'); assert(drop, 'served meal must recover to an actual S07 drop');
    carrier = alive[0]; eco(carrier, 'take_item', { dropId: drop.id, qty: 1 }, { nearDropIds: [drop.id] });
    assert.equal(economy.drops[drop.id], undefined);
  }
  poses[carrier] = { ...anchors.altar }; ritualAction(carrier, 'place_offering', { itemId: 'mi_quang' });
  const holder = alive[0]; buy(holder, 'banh_bao'); poses[holder] = { ...anchors.altar }; ritualAction(holder, 'place_offering', { itemId: 'banh_bao' });
  ritualAction(holder, 'ritual_start');
  for (let i = 0; i < 24; i++) { now += 250; ritualAction(null, 'tick', {}, { hostTick: true, interactingActorIds: [holder] }); }
  assert.equal(wins, 1); assert(ritual.final.requested);
  console.log(JSON.stringify({ players: count, wonRequests: wins, actions: serial, simulatedMs: now, actualS07Recovery: count === 8, fixtureAnchors: true, ghostSimulation: false }));
}
