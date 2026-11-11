// Player behaviours for the C5 CPU reducer simulation. Each is a generator driven
// by harness.runBots; every world effect goes through GameAuthority.action.
import { routeGeometry, routePose } from '../../src/miquang/street/routes.js';
import { Bot, altarSpot, cashSpot, dist, kitchenSpot, shop, shopSpot } from './harness.mjs';

export const WEST = Object.freeze({ cash: ['cash-0-0', 'cash-0-1', 'cash-0-2'], water: 'water-bach-dang', ingredients: 'ingredients-tran-phu', kitchen: 'cookware-west', fuelShop: 'fuel-west', altar: 'altar-supplies-west', tourists: ['tourist-1', 'tourist-0', 'tourist-2'], site: 'kitchen-0', firewood: 'fuel:firewood:west', charcoal: 'fuel:charcoal:west' });
export const EAST = Object.freeze({ cash: ['cash-1-0', 'cash-1-1', 'cash-1-2'], water: 'water-east', ingredients: 'ingredients-east', kitchen: 'cookware-east', fuelShop: 'fuel-east', altar: 'altar-supplies-east', tourists: ['tourist-3', 'tourist-4', 'tourist-5'], site: 'kitchen-1', firewood: 'fuel:firewood:east', charcoal: 'fuel:charcoal:east' });
export const STOCK = Object.freeze(['pork', 'shrimp', 'seasoning']);
export const GARNISH = Object.freeze(['rice_noodles', 'herbs', 'peanuts', 'sesame_cracker']);
export const ALTAR = Object.freeze(['altar_table', 'incense', 'candles', 'flowers', 'offering_plate']);
export const KIT = Object.freeze(['stove_frame', 'pot', 'lighter', 'bowl_set']);
const price = (bot, item) => bot.g.run.economy.catalog.items[item].price;

export function* collectCash(bot, bank) {
  let got = 0;
  for (const id of bank.cash) {
    if (!bot.g.run.economy.cashSites[id].available) continue;
    yield* bot.walkTo(cashSpot(bot.round, id));
    const r = yield* bot.do({ kind: 'cash_pickup', cashSiteId: id }, { retry: ['cooldown', 'stale_revision'] });
    if (r.accepted) got += 5000;
  }
  return got;
}

export function* buy(bot, shopId, itemId, qty = 1) {
  const spot = shopSpot(bot.round, shopId);
  yield* bot.walkTo(spot);
  for (let i = 0; i < 8; i++) {
    const r = yield* bot.do({ kind: 'shop_buy', shopId, itemId, qty });
    if (r.accepted) return r;
    if (r.reason !== 'out_of_stock') throw new Error(`${bot.id} buy ${itemId}@${shopId}: ${r.reason}`);
    bot.note('waited_for_restock', { shopId, itemId });
    const next = bot.g.run.economy.shops[shopId].nextRestockAt;
    yield* bot.until(() => bot.g.now >= next + 250);
  }
  throw new Error(`${bot.id}: ${itemId} never restocked`);
}

// The real negotiation: ask above the top of the valuation range, take the counter.
export function* sellWater(bot, touristId, ask = 15000) {
  const homeTourist = () => bot.g.run.street.tourists.find(t => t.id === touristId);
  const home = homeTourist();
  yield* bot.walkTo({ x: home.x, z: home.z }, 1.2);
  const econ = () => bot.g.run.economy.tourists[touristId];
  yield* bot.until(() => {
    const t = homeTourist();
    if (dist(bot.me, t) > 2.5) return true;
    return econ().availableAt <= bot.g.now && !econ().offer && bot.g.context(bot.id).nearTouristIds.includes(touristId);
  }, 90000);
  const t = homeTourist();
  if (dist(bot.me, t) > 2.5) yield* bot.walkTo({ x: t.x, z: t.z }, 1.2);
  yield* bot.until(() => econ().availableAt <= bot.g.now && !econ().offer && bot.g.context(bot.id).nearTouristIds.includes(touristId), 90000);
  const before = bot.wallet;
  const offered = yield* bot.must({ kind: 'offer_water', touristId, price: ask, confirmRisk: false });
  if (bot.wallet > before) return bot.wallet - before;
  const offer = econ().offer;
  if (!offer) throw new Error('counteroffer missing');
  yield* bot.must({ kind: 'trade_reply', touristId, offerId: offer.id, reply: 'accept' });
  return bot.wallet - before + (offered ? 0 : 0);
}

// Earn until this wallet reaches target, selling at the nearest tourist.
export function* earnUntil(bot, bank, target, { batch = 3, tourist = bank.tourists[0] } = {}) {
  const water = price(bot, 'bottled_water');
  while (bot.wallet < target) {
    yield* collectCash(bot, bank);
    if (bot.wallet >= target) return;
    if (bot.wallet < water && !(bot.inv.bottled_water > 0)) {
      const next = Math.min(...bank.cash.map(id => bot.g.run.economy.cashSites[id].nextSpawnAt));
      yield* bot.until(() => bot.g.now >= next + 200, 60000);
      continue;
    }
    const carried = bot.inv.bottled_water || 0;
    const count = Math.max(0, Math.min(batch - carried, Math.floor(bot.wallet / water)));
    for (let i = 0; i < count; i++) yield* buy(bot, bank.water, 'bottled_water');
    while ((bot.inv.bottled_water || 0) > 0 && bot.wallet < target) yield* sellWater(bot, tourist);
  }
}

export function* takeWorldFuel(bot, siteId) {
  const site = bot.round.fuelSites.find(f => f.id === siteId);
  yield* bot.walkTo(site.approach);
  const drop = Object.values(bot.g.run.economy.drops).find(d => d.siteId === siteId);
  if (!drop) throw new Error(`world pile ${siteId} empty`);
  yield* bot.must({ kind: 'take_item', dropId: drop.id, qty: 1 });
}

export function* cook(bot, action) { return yield* bot.must(action); }

export function* gotoKitchen(bot, site) { yield* bot.walkTo(kitchenSpot(bot.round, site)); }

export function* setupStove(bot, site, fuel) {
  yield* gotoKitchen(bot, site);
  yield* bot.must({ kind: 'place_stove', siteId: site });
  yield* bot.must({ kind: 'place_pot' });
  yield* bot.must({ kind: 'add_fuel', itemId: fuel });
  yield* bot.must({ kind: 'light_stove' });
}

export function* waitStage(bot, stage) { yield* bot.until(() => bot.g.run.ritual.kitchen.stage === stage); }

export function* placeAltar(bot, items) {
  yield* bot.walkTo(altarSpot(bot.round));
  for (const itemId of items) yield* bot.must({ kind: 'place_altar', itemId });
}

export function* offer(bot, itemId) {
  yield* bot.walkTo(altarSpot(bot.round));
  yield* bot.until(() => bot.g.run.ritual.altar.items.includes('offering_plate'), 1800000);
  yield* bot.must({ kind: 'place_offering', itemId });
}

export function* finalHold(bot) {
  yield* bot.walkTo(altarSpot(bot.round));
  yield* bot.must({ kind: 'ritual_start' });
  bot.holding = true;
  bot.syncPose();
  yield* bot.until(() => bot.g.terminal, 15000);
  bot.holding = false;
  bot.note('win_terminal', { phase: bot.g.run.phase });
}

function vendorState(bot) { return bot.g.snapshot().street.vendor; }

// Real vendor interception. `mode` is 'signal' (vendor_stop inside the 9m window,
// as the UI offers it) or 'body' (stand in the lane; physical_intercept).
export function* interceptVendor(bot, { nearPoint, mode = 'signal', buyQty = 1 } = {}) {
  const geo = routeGeometry(bot.round.anchors.vendorRoute);
  const anchor = nearPoint ?? { x: bot.x, z: bot.z };
  const usable = geo.crossings.filter(s => s > 8 && s < geo.length - 8);
  const scored = usable.map(s => ({ s, p: routePose(geo, s, 1) })).sort((a, b) => dist(a.p, anchor) - dist(b.p, anchor));
  const stage = scored[0].p;
  yield* bot.walkTo({ x: stage.x, z: stage.z }, 0.3);
  bot.note('vendor_stage', { x: stage.x, z: stage.z, crossingS: scored[0].s });
  const start = bot.g.now;
  for (;;) {
    if (bot.g.now - start > 900000) throw new Error('vendor never intercepted');
    const v = vendorState(bot);
    if (v.state === 'stopped' && v.stoppedUntil > bot.g.now / 1000) break;
    if (mode === 'signal' && v.state === 'driving' && v.speed <= 4.5 && v.crossing && dist(bot.me, v) <= 9) {
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), dx = bot.x - v.x, dz = bot.z - v.z, front = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
      if (front >= Math.max(2.1, v.speed * v.speed / 12 + 2.1) && front <= 9 && side <= 1.3) {
        const r = yield* bot.do({ kind: 'vendor_stop' });
        if (!r.accepted) bot.note('vendor_stop_rejected', { reason: r.reason, speed: v.speed, front, side });
      }
    }
    yield;
  }
  const v = vendorState(bot);
  bot.note('vendor_stopped', { waitedSeconds: (bot.g.now - start) / 1000, x: v.x, z: v.z });
  if (dist(bot.me, v) > 2.5) yield* bot.walkTo({ x: v.x + 1.2, z: v.z + 0.4 }, 1.5);
  for (let i = 0; i < buyQty; i++) yield* bot.must({ kind: 'vendor_buy', shopId: bot.g.modules.street.VENDOR_ID, itemId: 'banh_bao', qty: 1 });
}

export const FUEL_ROUTES = Object.freeze({
  'buy-firewood': { item: 'firewood', buy: 'kitchen' }, 'buy-charcoal': { item: 'charcoal', buy: 'kitchen' },
  'world-firewood': { item: 'firewood', site: 'firewood' }, 'world-charcoal': { item: 'charcoal', site: 'charcoal' },
});

// Solo full chain. Altar goods first: once the lighter and bowl are carried they
// occupy two of six slots for the rest of the round. See C5-REPORT for why.
export function* soloChain(bot, { fuelRoute = 'buy-firewood', bank = WEST, hooks = {} } = {}) {
  const fr = FUEL_ROUTES[fuelRoute];
  const prices = bot.g.run.economy.catalog.items;
  const need = [...KIT, ...STOCK, ...GARNISH, ...ALTAR, 'bottled_water', 'banh_bao'].reduce((a, i) => a + prices[i].price, 0) + (fr.buy ? prices[fr.item].price : 0);
  bot.note('budget', { need });
  yield* earnUntil(bot, bank, need);
  bot.note('funded', { wallet: bot.wallet, seconds: bot.g.now / 1000 });
  yield* buy(bot, bank.water, 'bottled_water');
  for (const item of ALTAR) yield* buy(bot, bank.altar, item);
  yield* placeAltar(bot, ALTAR);
  bot.note('altar_built');
  for (const item of KIT) yield* buy(bot, bank.kitchen, item);
  if (fr.buy) yield* buy(bot, bank.kitchen, fr.item);
  else yield* takeWorldFuel(bot, bank[fr.site]);
  yield* setupStove(bot, bank.site, fr.item);
  yield* bot.must({ kind: 'add_ingredient', itemId: 'bottled_water' });
  bot.note('stove_lit');
  for (const item of [...STOCK, 'rice_noodles']) yield* buy(bot, bank.ingredients, item);
  yield* gotoKitchen(bot, bank.site);
  for (const item of STOCK) yield* bot.must({ kind: 'add_ingredient', itemId: item });
  yield* bot.must({ kind: 'cook_start' });
  bot.note('stock_cooking');
  for (const item of GARNISH.slice(1)) yield* buy(bot, bank.ingredients, item);
  yield* gotoKitchen(bot, bank.site);
  yield* waitStage(bot, 'assembly');
  for (const item of GARNISH) yield* bot.must({ kind: 'add_ingredient', itemId: item });
  yield* bot.must({ kind: 'cook_start' });
  yield* waitStage(bot, 'ready');
  yield* bot.must({ kind: 'serve' });
  bot.note('meal_served');
  if (hooks.afterServe) yield* hooks.afterServe(bot);
  yield* offer(bot, 'mi_quang');
  yield* interceptVendor(bot, { nearPoint: altarSpot(bot.round) });
  bot.note('bun_bought');
  yield* offer(bot, 'banh_bao');
  yield* finalHold(bot);
}

// Walk to the recovery pile and take back every listed item plus any cash.
export function* recoverPile(bot, items = null) {
  // Recovery picks a site at capture time, so read it back from where the goods are.
  const cashIds = bot.round.anchors.cashSites.map(c => c.id);
  const wanted = d => cashIds.includes(d.siteId) && (d.itemId === null || !items || items.includes(d.itemId));
  for (const siteId of [...new Set(Object.values(bot.g.run.economy.drops).filter(wanted).map(d => d.siteId))]) {
    yield* bot.walkTo(cashSpot(bot.round, siteId));
    for (const drop of Object.values(bot.g.run.economy.drops).filter(d => d.siteId === siteId && wanted(d))) {
      if (drop.itemId === null) { yield* bot.must({ kind: 'cash_pickup', dropId: drop.id }); continue; }
      for (let i = 0; i < drop.qty; i++) yield* bot.must({ kind: 'take_item', dropId: drop.id, qty: 1 });
    }
  }
}
export { Bot, shop };

// Team play: cash is a remote team transfer, so earners feed whoever is shopping.
export class Team {
  constructor(bots) { this.bots = bots; this.need = new Map(); this.given = 0; }
  request(bot, amount) { this.need.set(bot.id, amount); }
  clear(bot) { this.need.delete(bot.id); }
  *feed(earner) {
    for (const [id, amount] of [...this.need]) {
      const target = this.bots.find(b => b.id === id);
      if (!target || target.wallet >= amount) { this.need.delete(id); continue; }
      const send = Math.min(earner.wallet, amount - target.wallet);
      if (send <= 0) continue;
      const r = yield* earner.do({ kind: 'transfer_cash', recipientId: id, amount: send });
      if (r.accepted) { this.given += send; if (target.wallet >= amount) this.need.delete(id); }
    }
  }
}

function* fundedBuy(bot, team, shopId, itemId) {
  yield* bot.walkTo(shopSpot(bot.round, shopId));
  const cost = price(bot, itemId);
  if (bot.wallet < cost) {
    team.request(bot, cost);
    yield* bot.until(() => bot.wallet >= cost, 900000);
    team.clear(bot);
  }
  return yield* buy(bot, shopId, itemId);
}

export function* earner(bot, team, bank, tourist, { until = () => bot.g.terminal, keep = 0 } = {}) {
  while (!until()) {
    yield* collectCash(bot, bank);
    yield* team.feed(bot);
    if (until()) break;
    const water = price(bot, 'bottled_water');
    if ((bot.inv.bottled_water || 0) === 0 && bot.wallet < water) {
      const next = Math.min(...bank.cash.map(id => bot.g.run.economy.cashSites[id].nextSpawnAt));
      yield* bot.until(() => bot.g.now >= next + 200 || until(), 60000);
      continue;
    }
    const carried = bot.inv.bottled_water || 0;
    const count = Math.max(0, Math.min(3 - carried, Math.floor((bot.wallet - keep) / water)));
    for (let i = 0; i < count; i++) yield* buy(bot, bank.water, 'bottled_water');
    while ((bot.inv.bottled_water || 0) > 0 && !until()) { yield* sellWater(bot, tourist); yield* team.feed(bot); }
  }
}

export function* kitRole(bot, team, bank, { fuel = 'firewood', serveAndOffer = true } = {}) {
  yield* fundedBuy(bot, team, bank.water, 'bottled_water');
  for (const item of KIT) yield* fundedBuy(bot, team, bank.kitchen, item);
  yield* fundedBuy(bot, team, bank.kitchen, fuel);
  yield* setupStove(bot, bank.site, fuel);
  yield* bot.must({ kind: 'add_ingredient', itemId: 'bottled_water' });
  bot.note('kit_ready');
  if (serveAndOffer) {
    yield* waitStage(bot, 'ready');
    yield* bot.must({ kind: 'serve' });
    bot.note('meal_served');
    yield* offer(bot, 'mi_quang');
  }
}

export function* stockRole(bot, team, bank) {
  for (const item of STOCK) yield* fundedBuy(bot, team, bank.ingredients, item);
  yield* gotoKitchen(bot, bank.site);
  yield* bot.until(() => bot.g.run.ritual.kitchen.pot && bot.g.run.ritual.kitchen.lit, 900000);
  for (const item of STOCK) yield* bot.must({ kind: 'add_ingredient', itemId: item });
  yield* bot.until(() => bot.g.run.ritual.kitchen.ingredients.includes('bottled_water'), 900000);
  yield* bot.must({ kind: 'cook_start' });
  bot.note('stock_cooking');
}

export function* garnishRole(bot, team, bank) {
  for (const item of GARNISH) yield* fundedBuy(bot, team, bank.ingredients, item);
  yield* gotoKitchen(bot, bank.site);
  yield* waitStage(bot, 'assembly');
  for (const item of GARNISH) yield* bot.must({ kind: 'add_ingredient', itemId: item });
  yield* bot.must({ kind: 'cook_start' });
  bot.note('garnish_cooking');
}

export function* altarRole(bot, team, bank) {
  for (const item of ALTAR) yield* fundedBuy(bot, team, bank.altar, item);
  yield* placeAltar(bot, ALTAR);
  bot.note('altar_built');
}

export function* vendorRole(bot, team, { mode = 'signal' } = {}) {
  const cost = price(bot, 'banh_bao');
  if (bot.wallet < cost) { team.request(bot, cost); yield* bot.until(() => bot.wallet >= cost, 900000); team.clear(bot); }
  yield* interceptVendor(bot, { nearPoint: altarSpot(bot.round), mode });
  bot.note('bun_bought');
  yield* bot.until(() => bot.g.run.ritual.altar.items.includes('offering_plate'), 900000);
  yield* offer(bot, 'banh_bao');
}

export function* finalRole(bot) {
  yield* bot.walkTo(altarSpot(bot.round));
  yield* bot.until(() => bot.g.modules.ritual.getObjectives(bot.g.run.ritual, bot.g.run.economy).final.ready, 1800000);
  yield* finalHold(bot);
}

// Sequential composition for a player doing several roles.
export function* sequence(...scripts) { for (const script of scripts) yield* script; }

export function buildPartyPlan(round, bots, bank = WEST) {
  const team = new Team(bots), n = bots.length;
  const b = i => bots[i];
  if (n === 2) return { team, scripts: [
    sequence(earner(b(0), team, bank, bank.tourists[0], { until: () => team.given >= 79000 && b(0).wallet >= 36000 }), altarRole(b(0), team, bank), vendorRole(b(0), team), finalRole(b(0))),
    sequence(kitRole(b(1), team, bank, { serveAndOffer: false }), stockRole(b(1), team, bank), garnishRole(b(1), team, bank), waitStage(b(1), 'ready'), serveAndOffer(b(1))),
  ] };
  if (n === 4) return { team, scripts: [
    earner(b(0), team, bank, bank.tourists[0]),
    kitRole(b(1), team, bank),
    sequence(stockRole(b(2), team, bank), garnishRole(b(2), team, bank)),
    sequence(altarRole(b(3), team, bank), vendorRole(b(3), team), finalRole(b(3))),
  ] };
  if (n === 8) return { team, scripts: [
    earner(b(0), team, bank, bank.tourists[0]),
    earner(b(1), team, bank, bank.tourists[1]),
    kitRole(b(2), team, bank),
    stockRole(b(3), team, bank),
    garnishRole(b(4), team, bank),
    altarRole(b(5), team, bank),
    vendorRole(b(6), team),
    finalRole(b(7)),
  ] };
  throw new Error(`no party plan for ${n}`);
}

function* serveAndOffer(bot) {
  yield* bot.must({ kind: 'serve' });
  bot.note('meal_served');
  yield* offer(bot, 'mi_quang');
}
