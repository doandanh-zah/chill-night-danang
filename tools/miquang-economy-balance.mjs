// Wallet-only CPU simulation. Ritual consumption below is an explicitly fake sink;
// this does not prove cooking, chase survivability, map travel, or real network play.
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { harness } from './miquang-economy-fixtures.mjs';
import { applyInventoryTransaction, recoverPlayerEconomy, economySnapshot, REQUIRED_PURCHASES, FIXTURE_ANCHORS } from '../src/miquang/economy/index.js';

export function simulateBalance(playerCount, seed, { recoverAtSale = 5, sparse = false } = {}) {
  const anchors = structuredClone(FIXTURE_ANCHORS);
  if (sparse) { anchors.cashSites = anchors.cashSites.slice(0, 1); anchors.tourists = anchors.tourists.slice(0, 1); }
  const h = harness(playerCount, { seed, anchors });
  const totalCost = REQUIRED_PURCHASES.reduce((sum, id) => sum + h.state.catalog.items[id].price, 0);
  let sales = 0, purchases = 0, counters = 0, cashPickups = 0, retries = 0, recoveryCount = 0;
  let actionCount = 0;
  const act = (payload, actorId) => {
    actionCount++;
    return h.run(payload, actorId);
  };
  const total = () => Object.values(h.state.wallets).reduce((a, b) => a + b, 0);
  // Team shares the same finite cash piles; each successful pickup is assigned once.
  for (const cashSiteId of Object.keys(h.state.cashSites)) {
    assert.ok(act({ kind: 'cash_pickup', cashSiteId }, h.ids[cashPickups % playerCount]).accepted); cashPickups++;
  }
  let turn = 0;
  while (total() < totalCost + 15000) {
    assert.ok(turn++ < 2000, 'economy must not softlock');
    const actorId = h.ids[(turn - 1) % playerCount];
    if (h.state.wallets[actorId] < 5000) {
      const deficit = 5000 - h.state.wallets[actorId];
      const donor = h.ids.find(id => id !== actorId && h.state.wallets[id] >= deficit);
      if (donor) assert.ok(act({ kind: 'transfer_cash', recipientId: actorId, amount: deficit }, donor).accepted);
      else {
        const site = Object.values(h.state.cashSites).find(x => x.available);
        if (site) { assert.ok(act({ kind: 'cash_pickup', cashSiteId: site.id }, actorId).accepted); cashPickups++; }
        else { h.wait(1000); retries++; continue; }
      }
    }
    const bought = act({ kind: 'shop_buy', shopId: 'fixture_drinks', itemId: 'bottled_water', qty: 1 }, actorId);
    if (!bought.accepted) { assert.equal(bought.reason, 'out_of_stock'); h.wait(1000); retries++; continue; }
    purchases++;
    let tourist = Object.values(h.state.tourists).find(t => t.availableAt <= h.state.now && !t.offer);
    while (!tourist) {
      h.wait(1000); retries++;
      tourist = Object.values(h.state.tourists).find(t => t.availableAt <= h.state.now && !t.offer);
    }
    // Deliberately use a valid high offer to exercise deterministic counteroffers.
    const offered = act({ kind: 'offer_water', touristId: tourist.id, price: 15000 }, actorId);
    assert.ok(offered.accepted, offered.reason);
    const offer = h.state.tourists[tourist.id].offer;
    if (offer) {
      counters++;
      const reply = act({ kind: 'trade_reply', touristId: tourist.id, offerId: offer.id, reply: 'accept' }, actorId);
      assert.ok(reply.accepted, reply.reason);
    }
    sales++;
    if (sales === recoverAtSale) {
      // Capture fixture leaves the actor connected. Every cash/item unit is recovered.
      const captured = recoverPlayerEconomy(h.state, actorId, h.context());
      assert.ok(captured.accepted); h.state = captured.state;
      for (const drop of Object.values(h.state.drops)) {
        const pickup = act(drop.itemId === null ? { kind: 'cash_pickup', dropId: drop.id }
          : { kind: 'take_item', dropId: drop.id, qty: drop.qty }, actorId);
        assert.ok(pickup.accepted, pickup.reason);
      }
      recoveryCount++;
    }
  }
  // Centralize the team budget, then spread actual shopping between 1..8 actors.
  for (const actorId of h.ids.slice(1)) if (h.state.wallets[actorId]) {
    assert.ok(act({ kind: 'transfer_cash', recipientId: 'p0', amount: h.state.wallets[actorId] }, actorId).accepted);
  }
  const purchased = [];
  for (const [index, itemId] of REQUIRED_PURCHASES.entries()) {
    const actorId = h.ids[index % playerCount];
    const item = h.state.catalog.items[itemId];
    if (actorId !== 'p0') assert.ok(act({ kind: 'transfer_cash', recipientId: actorId, amount: item.price }, 'p0').accepted);
    const buy = act({ kind: item.shopKind === 'vendor' ? 'vendor_buy' : 'shop_buy', shopId: `fixture_${item.shopKind}`, itemId, qty: 1 }, actorId);
    assert.ok(buy.accepted, buy.reason);
    purchased.push(itemId);
    // Fake ritual sink: S08 owns actual stages and grants. Allows solo 6-slot delivery.
    const consume = applyInventoryTransaction(h.state, { take: [{ ownerId: actorId, itemId, qty: 1 }] });
    assert.ok(consume.accepted); h.state = consume.state;
  }
  assert.equal(purchased.length, 19);
  assert.equal(new Set(purchased).size, 19);
  assert.ok(Object.values(h.state.inventories).every(items => Object.keys(items).length === 0));
  return { playerCount, seed, sparse, totalCost, gameSeconds: h.state.now / 1000, sales, counters, cashPickups, purchases,
    retries, recoveryCount, actionCount, leftoverCash: total(), snapshotBytes: Buffer.byteLength(JSON.stringify(economySnapshot(h.state))) };
}

export function runBalanceSuite() {
  const start = performance.now();
  const results = [];
  for (const count of [1, 8]) for (const sparse of [false, true]) for (let seed = 0; seed < 32; seed++) results.push(simulateBalance(count, `balance_${seed}`, { sparse }));
  const summary = [1, 8].flatMap(playerCount => [false, true].map(sparse => {
    const group = results.filter(x => x.playerCount === playerCount && x.sparse === sparse);
    return { playerCount, cashSites: sparse ? 1 : 3, tourists: sparse ? 1 : 4, seeds: group.length, totalCost: group[0].totalCost,
      gameSecondsMin: Math.min(...group.map(x => x.gameSeconds)), gameSecondsMax: Math.max(...group.map(x => x.gameSeconds)),
      salesMin: Math.min(...group.map(x => x.sales)), salesMax: Math.max(...group.map(x => x.sales)),
      actionsMax: Math.max(...group.map(x => x.actionCount)), snapshotBytesMax: Math.max(...group.map(x => x.snapshotBytes)),
      recoveredCaptureEveryRun: group.every(x => x.recoveryCount === 1), purchaseItemsEachRun: 19 };
  }));
  for (const result of results) assert.ok(result.gameSeconds < 20 * 60, 'wallet-only loop should fit a first-round budget');
  return { fixture: 'CPU wallet/stock/transaction only; fake ritual sink; no navigation/chase/network timing', runs: results.length,
    elapsedCpuMs: Math.round(performance.now() - start), summary };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(runBalanceSuite(), null, 2));
