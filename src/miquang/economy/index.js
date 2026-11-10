import { MIQUANG_VERSION } from '../contract.js';
import { DEFAULT_CATALOG, FIXTURE_ANCHORS, LIMITS, normalizeCatalog, touristValuation, seededNumber } from './catalog.js';
import { owns, planInventory, validId, validQty } from './inventory.js';
import { revisionMatches, stampEconomyChange, rememberAction } from './concurrency.js';
export { applyInventoryTransaction } from './inventory.js';
export { DEFAULT_CATALOG, FIXTURE_ANCHORS, LIMITS, REQUIRED_PURCHASES } from './catalog.js';

const no = (state, reason) => ({ accepted: false, state, reason, events: [] });
const record = value => value && typeof value === 'object' && !Array.isArray(value) &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value));
const validTime = value => Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
const integer = (value, max) => Number.isSafeInteger(value) && value > 0 && value <= max;
const hasNear = (context, field, id) => Array.isArray(context[field]) && context[field].includes(id);
const usableSeed = value => (typeof value === 'string' && value.length > 0 && value.length <= 128) || Number.isSafeInteger(value);
const point = p => record(p) && [p.x, p.z].every(n => Number.isFinite(n) && Math.abs(n) <= 1_000_000);

export function createEconomy({ seed, playerIds, catalog = DEFAULT_CATALOG, anchors = FIXTURE_ANCHORS, roundId = null } = {}) {
  if (!usableSeed(seed) || !Array.isArray(playerIds) || playerIds.length < 1 || playerIds.length > LIMITS.players ||
      playerIds.some(id => !validId(id)) || new Set(playerIds).size !== playerIds.length ||
      (roundId !== null && !validId(roundId))) throw new TypeError('Invalid economy setup');
  const data = normalizeCatalog(catalog);
  const validateAnchors = (entries, min, max) => {
    if (!Array.isArray(entries) || entries.length < min || entries.length > max ||
        entries.some(entry => !entry || !validId(entry.id)) || new Set(entries.map(x => x.id)).size !== entries.length) {
      throw new TypeError('Invalid economy anchors');
    }
  };
  validateAnchors(anchors?.shops, 1, 32);
  validateAnchors(anchors?.cashSites, 1, 8);
  validateAnchors(anchors?.tourists, 1, 32);
  const shops = {};
  for (const shop of anchors.shops) {
    if (!['drinks', 'ingredients', 'kitchen', 'altar', 'vendor'].includes(shop.kind)) throw new TypeError(`Unknown shop kind: ${shop.kind}`);
    const capacity = Object.fromEntries(Object.entries(data.items).filter(([, item]) => item.shopKind === shop.kind)
      .map(([id, item]) => [id, Math.max(1, item.stock - seededNumber(seed, `stock:${shop.id}:${id}`) % 2)]));
    shops[shop.id] = { id: shop.id, kind: shop.kind, nextRestockAt: LIMITS.restockMs, capacity, stock: { ...capacity } };
  }
  for (const kind of ['drinks', 'ingredients', 'kitchen', 'altar', 'vendor']) {
    if (!Object.values(shops).some(shop => shop.kind === kind)) throw new TypeError(`Missing shop kind: ${kind}`);
  }
  return {
    version: MIQUANG_VERSION, roundId, revision: 0, seed, catalog: data, fixtureAnchors: anchors === FIXTURE_ANCHORS,
    wallets: Object.fromEntries(playerIds.map(id => [id, 0])),
    inventories: Object.fromEntries(playerIds.map(id => [id, {}])), shops,
    cashSites: Object.fromEntries(anchors.cashSites.map(site => [site.id, { id: site.id, available: true, nextSpawnAt: 0 }])),
    recoverySiteId: anchors.cashSites[0].id,
    tourists: Object.fromEntries(anchors.tourists.map(tourist => [tourist.id, { id: tourist.id, window: 0, availableAt: 0, offer: null }])),
    drops: {}, nextDrop: 1, processed: [], receipts: [], lastAt: {}, now: 0,
    replayFloor: 0, resourceRevisions: {}, fuelSites: {},
  };
}

function hostContext(state, context) {
  return record(context) && validId(context.roundId) && (state.roundId === null || context.roundId === state.roundId) &&
    validTime(context.now) && context.now >= state.now;
}

function maintain(state, now) {
  for (const shop of Object.values(state.shops)) {
    if (now >= shop.nextRestockAt) {
      for (const itemId of Object.keys(shop.stock)) shop.stock[itemId] = shop.capacity[itemId];
      shop.nextRestockAt = now + LIMITS.restockMs;
    }
  }
  for (const site of Object.values(state.cashSites)) {
    if (!site.available && now >= site.nextSpawnAt) site.available = true;
  }
  for (const tourist of Object.values(state.tourists)) {
    if (tourist.offer && now >= tourist.offer.expiresAt) {
      tourist.offer = null;
      tourist.window++;
      tourist.availableAt = now + LIMITS.touristMs;
    }
  }
  state.now = now;
}

// Host tick helper. It only revises when resource availability or trade state changes.
export function advanceEconomy(state, context) {
  if (!hostContext(state, context)) return no(state, 'invalid_host_context');
  const next = structuredClone(state);
  maintain(next, context.now);
  const changed = JSON.stringify([state.shops, state.cashSites, state.tourists]) !== JSON.stringify([next.shops, next.cashSites, next.tourists]);
  next.roundId = context.roundId;
  next.revision += changed || state.roundId === null ? 1 : 0;
  return { accepted: true, state: stampEconomyChange(state, next), events: [] };
}

function moveInventory(state, transaction) {
  const result = planInventory(state, transaction);
  if (result.accepted) state.inventories = result.inventories;
  return result;
}

function finishTourist(tourist, now) {
  tourist.offer = null;
  tourist.window++;
  tourist.availableAt = now + LIMITS.touristMs;
}

function sell(state, actorId, tourist, price, now) {
  if (state.wallets[actorId] + price > LIMITS.wallet || totalCash(state) + price > LIMITS.totalCash) return 'wallet_full';
  const result = moveInventory(state, { take: [{ ownerId: actorId, itemId: 'bottled_water', qty: 1 }] });
  if (!result.accepted) return result.reason;
  state.wallets[actorId] += price;
  finishTourist(tourist, now);
}

function addDrop(state, siteId, itemId, qty) {
  const existing = Object.values(state.drops).find(drop => drop.siteId === siteId && drop.itemId === itemId);
  if (existing) existing.qty += qty;
  else {
    const id = `drop_${state.nextDrop++}`;
    state.drops[id] = { id, siteId, itemId, qty };
  }
}

function totalCash(state) {
  return Object.values(state.wallets).reduce((sum, amount) => sum + amount, 0) +
    Object.values(state.drops).reduce((sum, drop) => sum + (drop.itemId === null ? drop.qty : 0), 0);
}

const fields = {
  cash_pickup: ['cashSiteId', 'dropId'], shop_buy: ['shopId', 'itemId', 'qty'], vendor_buy: ['shopId', 'itemId', 'qty'],
  offer_water: ['touristId', 'price', 'confirmRisk'], trade_reply: ['touristId', 'offerId', 'reply'],
  drop_item: ['itemId', 'qty'], take_item: ['dropId', 'qty'], transfer_cash: ['recipientId', 'amount'],
};

export function reduceEconomy(state, actorId, action, context) {
  if (!validId(actorId) || !owns(state.wallets, actorId)) return no(state, 'unknown_actor');
  if (!record(action) || typeof action.kind !== 'string' || !owns(fields, action.kind)) return no(state, 'invalid_action');
  let encoded;
  try { encoded = JSON.stringify(action); } catch { return no(state, 'invalid_action'); }
  if (!encoded || new TextEncoder().encode(encoded).length > LIMITS.actionBytes ||
      Object.keys(action).some(key => !['kind', 'roundId', 'actionId', 'version', 'expectedRevision', ...fields[action.kind]].includes(key))) {
    return no(state, 'invalid_action');
  }
  if ((action.version !== undefined && action.version !== MIQUANG_VERSION) || state.version !== MIQUANG_VERSION) return no(state, 'version_mismatch');
  if (!hostContext(state, context) || action.roundId !== context.roundId || !validId(action.actionId) ||
      !Array.isArray(context.alivePlayers) || !context.alivePlayers.includes(actorId) ||
      !record(context.playerPos) || !Number.isFinite(context.playerPos.x) || !Number.isFinite(context.playerPos.z)) {
    return no(state, 'invalid_host_context');
  }
  if (state.processed.some(entry => entry.actorId === actorId && entry.actionId === action.actionId)) return no(state, 'replay');
  if (!revisionMatches(state, actorId, action)) return no(state, 'stale_revision');
  if (context.now < (state.lastAt[actorId] ?? -LIMITS.cooldownMs) + LIMITS.cooldownMs) return no(state, 'cooldown');
  const next = structuredClone(state);
  maintain(next, context.now);
  const events = [];
  let reason;
  let receipt = null;
  const { kind } = action;
  if (kind === 'cash_pickup') {
    if (!!action.cashSiteId === !!action.dropId) return no(state, 'invalid_pickup');
    const id = action.cashSiteId || action.dropId;
    if (!validId(id) || !hasNear(context, 'nearDropIds', id)) return no(state, 'not_near_drop');
    let amount;
    if (action.cashSiteId) {
      const site = next.cashSites[id];
      if (!site?.available) return no(state, 'cash_unavailable');
      amount = LIMITS.cashAmount;
      if (totalCash(next) + amount > LIMITS.totalCash) return no(state, 'wallet_full');
      site.available = false;
      site.nextSpawnAt = context.now + LIMITS.cashMs;
    } else {
      const drop = next.drops[id];
      if (!drop || drop.itemId !== null) return no(state, 'cash_unavailable');
      amount = Math.min(drop.qty, LIMITS.wallet - next.wallets[actorId]);
      if (amount <= 0) return no(state, 'wallet_full');
      drop.qty -= amount;
      if (!drop.qty) delete next.drops[id];
    }
    if (next.wallets[actorId] + amount > LIMITS.wallet) return no(state, 'wallet_full');
    next.wallets[actorId] += amount;
    receipt = { kind, amount };
  } else if (kind === 'shop_buy' || kind === 'vendor_buy') {
    const { shopId, itemId, qty } = action;
    const shop = validId(shopId) && owns(next.shops, shopId) ? next.shops[shopId] : null;
    if (!shop || !hasNear(context, 'nearShopIds', shopId)) return no(state, 'not_near_shop');
    if ((shop.kind === 'vendor') !== (kind === 'vendor_buy') ||
        (shop.kind === 'vendor' && !hasNear(context, 'stoppedVendorIds', shopId))) return no(state, 'vendor_not_stopped');
    if (!validQty(qty) || typeof itemId !== 'string' || !owns(shop.stock, itemId)) return no(state, 'invalid_purchase');
    const cost = next.catalog.items[itemId].price * qty;
    if (shop.stock[itemId] < qty) return no(state, 'out_of_stock');
    if (next.wallets[actorId] < cost) return no(state, 'insufficient_cash');
    const result = moveInventory(next, { give: [{ ownerId: actorId, itemId, qty }] });
    if (!result.accepted) return no(state, result.reason);
    next.wallets[actorId] -= cost;
    shop.stock[itemId] -= qty;
    receipt = { kind, shopId, itemId, qty, amount: cost };
  } else if (kind === 'offer_water' || kind === 'trade_reply') {
    const tourist = validId(action.touristId) && owns(next.tourists, action.touristId) ? next.tourists[action.touristId] : null;
    if (!tourist || !hasNear(context, 'nearTouristIds', action.touristId)) return no(state, 'not_near_tourist');
    if (kind === 'offer_water') {
      if (!integer(action.price, LIMITS.price) || (action.confirmRisk !== undefined && typeof action.confirmRisk !== 'boolean')) return no(state, 'invalid_price');
      if (tourist.availableAt > context.now) return no(state, 'tourist_cooldown');
      if (tourist.offer) return no(state, 'tourist_busy');
      if (!(next.inventories[actorId].bottled_water > 0)) return no(state, 'missing_item');
      if (action.price > LIMITS.riskyAbove) {
        if (action.confirmRisk !== true) return no(state, 'risk_confirmation_required');
        finishTourist(tourist, context.now);
        events.push({ type: 'life_loss_requested', eventId: `economy:${context.roundId}:${next.revision + 1}`, reason: 'tourist_overprice', actorId, at: context.now });
        receipt = { kind: 'tourist_overprice', touristId: tourist.id, amount: action.price };
      } else {
        const value = touristValuation(next.seed, tourist.id, tourist.window);
        if (action.price <= value) {
          reason = sell(next, actorId, tourist, action.price, context.now);
          receipt = { kind: 'water_sale', touristId: tourist.id, itemId: 'bottled_water', qty: 1, amount: action.price };
        } else {
          tourist.offer = { id: `offer_${next.revision + 1}`, actorId, price: action.price, counterPrice: value, expiresAt: context.now + LIMITS.tradeMs };
          events.push({ type: 'counteroffer', touristId: tourist.id, ...tourist.offer });
        }
      }
    } else {
      const offer = tourist.offer;
      if (!offer || offer.actorId !== actorId || action.offerId !== offer.id) return no(state, 'offer_unavailable');
      if (!['accept', 'reject'].includes(action.reply)) return no(state, 'invalid_reply');
      if (action.reply === 'accept') {
        reason = sell(next, actorId, tourist, offer.counterPrice, context.now);
        receipt = { kind: 'water_sale', touristId: tourist.id, itemId: 'bottled_water', qty: 1, amount: offer.counterPrice };
      } else {
        finishTourist(tourist, context.now);
        events.push({ type: 'trade_rejected', touristId: tourist.id, actorId });
      }
    }
  } else if (kind === 'drop_item') {
    if (!validId(context.dropSiteId) || !owns(next.cashSites, context.dropSiteId)) return no(state, 'unsafe_drop_site');
    const result = moveInventory(next, { take: [{ ownerId: actorId, itemId: action.itemId, qty: action.qty }] });
    if (!result.accepted) return no(state, result.reason);
    addDrop(next, context.dropSiteId, action.itemId, action.qty);
  } else if (kind === 'take_item') {
    if (!validId(action.dropId) || !hasNear(context, 'nearDropIds', action.dropId)) return no(state, 'not_near_drop');
    const drop = next.drops[action.dropId];
    if (!drop || drop.itemId === null || !validQty(action.qty) || drop.qty < action.qty) return no(state, 'drop_unavailable');
    drop.qty -= action.qty;
    if (drop.qty === 0) delete next.drops[action.dropId];
    const result = moveInventory(next, { give: [{ ownerId: actorId, itemId: drop.itemId, qty: action.qty }] });
    if (!result.accepted) return no(state, result.reason);
  } else if (kind === 'transfer_cash') {
    const { recipientId, amount } = action;
    if (!validId(recipientId) || !owns(next.wallets, recipientId) || recipientId === actorId ||
        !context.alivePlayers.includes(recipientId) || !integer(amount, LIMITS.wallet)) return no(state, 'invalid_transfer');
    // Cash is a team bank transfer: no position payload is accepted or needed.
    if (next.wallets[actorId] < amount) return no(state, 'insufficient_cash');
    if (next.wallets[recipientId] + amount > LIMITS.wallet) return no(state, 'wallet_full');
    next.wallets[actorId] -= amount;
    next.wallets[recipientId] += amount;
    receipt = { kind, amount, recipientId };
  }
  if (reason) return no(state, reason);
  next.roundId = context.roundId;
  next.revision++;
  next.lastAt[actorId] = context.now;
  rememberAction(next, actorId, action.actionId, LIMITS.replayCount);
  if (receipt) {
    receipt = { ...receipt, id: `receipt_${next.revision}`, actorId, actionId: action.actionId, at: context.now };
    next.receipts = [...next.receipts, receipt].slice(-LIMITS.receiptCount);
    events.push({ type: 'economy_receipt', ...receipt });
  }
  return { accepted: true, state: stampEconomyChange(state, next, { actors: [actorId] }), events };
}

// Picks the existing cash-site apron closest to the host's current pose for this
// actor. context.playerPos and context.anchors are built by GameAuthority.context:
// nothing here is read from an action payload, and only IDs already in
// state.cashSites can win, so a drop can never appear at an arbitrary location.
//
// STRAIGHT-LINE ONLY. This compares squared distance between two points; it knows
// nothing about the river, buildings or walkable routes, and is not pathfinding.
// Exact ties break on the lower site ID, independent of anchor order. Fixtures whose
// anchors carry no coordinates, or a pose that is not finite, use the first cash site.
function recoverySite(state, context) {
  const sites = context.anchors?.cashSites;
  if (!point(context.playerPos) || !Array.isArray(sites)) return state.recoverySiteId;
  let best = null;
  for (const site of sites) {
    const apron = site?.approach ?? site;
    if (!validId(site?.id) || !owns(state.cashSites, site.id) || !point(apron)) continue;
    const distance = (apron.x - context.playerPos.x) ** 2 + (apron.z - context.playerPos.z) ** 2;
    if (!best || distance < best.distance || (distance === best.distance && site.id < best.id)) best = { id: site.id, distance };
  }
  return best?.id ?? state.recoverySiteId;
}

// HOST INTERNAL lifecycle hook. All holdings go to one known cash-site apron.
// Never serialize a client-supplied world position into a recovery drop.
//
// Which pose is available depends on the caller in gameplay/authority.js:
// - capture: loseTeamLife moves the pose to the nearest safe respawn BEFORE this
//   runs, so the pile lands by the respawn, not where the capture happened. With no
//   safe respawn anchors the pose is left alone and the capture position is used.
// - disconnect: the last pose the host accepted before the link was lost.
// - rejoin: never reaches here. registerEconomyPlayer gives an empty bag and wallet;
//   the pile stays where the disconnect put it.
export function recoverPlayerEconomy(state, actorId, context, { disconnect = false } = {}) {
  if (!hostContext(state, context) || !validId(actorId) || !owns(state.wallets, actorId)) return no(state, 'invalid_recovery');
  const next = structuredClone(state);
  const siteId = recoverySite(next, context);
  for (const [itemId, qty] of Object.entries(next.inventories[actorId])) addDrop(next, siteId, itemId, qty);
  if (next.wallets[actorId]) addDrop(next, siteId, null, next.wallets[actorId]);
  next.wallets[actorId] = 0;
  next.inventories[actorId] = {};
  for (const tourist of Object.values(next.tourists)) if (tourist.offer?.actorId === actorId) finishTourist(tourist, context.now);
  if (disconnect) {
    delete next.wallets[actorId];
    delete next.inventories[actorId];
    delete next.lastAt[actorId];
  }
  next.roundId = context.roundId;
  next.now = context.now;
  next.revision++;
  return { accepted: true, state: stampEconomyChange(state, next, { actors: [actorId] }), events: [{ type: 'holdings_recovered', actorId, siteId }] };
}

export function registerEconomyPlayer(state, actorId, context) {
  if (!hostContext(state, context) || !validId(actorId) || owns(state.wallets, actorId) || Object.keys(state.wallets).length >= LIMITS.players) return no(state, 'invalid_join');
  return { accepted: true, state: stampEconomyChange(state, { ...state, roundId: context.roundId, now: context.now, revision: state.revision + 1,
    wallets: { ...state.wallets, [actorId]: 0 }, inventories: { ...state.inventories, [actorId]: {} } }, { actors: [actorId] }), events: [] };
}

// HOST INTERNAL ONLY. S01 supplies approved reachable fuel anchors. S03 must
// support the optional fuelSites snapshot section before S02 enables this hook.
// Finite one-time seeding; no client create/refill action and no guessed locations.
export function seedWorldFuelDrops(state, fuelSites, context) {
  if (!hostContext(state, context) || !Array.isArray(fuelSites) || fuelSites.length < 1 || fuelSites.length > 16 ||
      !Array.isArray(context.approvedFuelSiteIds)) return no(state, 'invalid_fuel_sites');
  if (Object.keys(state.fuelSites || {}).length + fuelSites.length > 16) return no(state, 'fuel_site_limit');
  const seen = new Set();
  for (const site of fuelSites) {
    if (!record(site) || !validId(site.id) || seen.has(site.id) || !['firewood', 'charcoal'].includes(site.itemId) ||
        !validQty(site.qty) || !point(site) || !point(site.approach ?? site)) return no(state, 'invalid_fuel_sites');
    if (!context.approvedFuelSiteIds.includes(site.id)) return no(state, 'fuel_site_not_approved');
    if (owns(state.fuelSites || {}, site.id) || owns(state.cashSites, site.id)) return no(state, 'fuel_site_already_seeded');
    seen.add(site.id);
  }
  for (const itemId of ['firewood', 'charcoal']) {
    const held = Object.values(state.inventories).reduce((sum, inventory) => sum + (inventory[itemId] || 0), 0);
    const dropped = Object.values(state.drops).reduce((sum, drop) => sum + (drop.itemId === itemId ? drop.qty : 0), 0);
    const added = fuelSites.reduce((sum, site) => sum + (site.itemId === itemId ? site.qty : 0), 0);
    if (held + dropped + added > LIMITS.dropQuantity) return no(state, 'resource_limit');
  }
  const next = structuredClone(state);
  next.fuelSites ||= {};
  for (const site of fuelSites) {
    next.fuelSites[site.id] = { id: site.id, itemId: site.itemId, x: site.x, z: site.z,
      approach: { x: (site.approach ?? site).x, z: (site.approach ?? site).z } };
    addDrop(next, site.id, site.itemId, site.qty);
  }
  next.roundId = context.roundId;
  next.now = context.now;
  next.revision++;
  return { accepted: true, state: stampEconomyChange(state, next), events: [{ type: 'world_fuel_seeded', siteIds: [...seen] }] };
}

// Public view data excludes seed, hidden valuations, replay cache, and authority functions.
export function economySnapshot(state) {
  const { version, roundId, revision, wallets, inventories, shops, cashSites, drops, tourists, receipts, now, fixtureAnchors } = state;
  return structuredClone({ version, roundId, revision, wallets, inventories, shops, cashSites, drops, tourists, receipts: receipts.slice(-8), now,
    ...(Object.keys(state.fuelSites || {}).length ? { fuelSites: state.fuelSites } : {}),
    fixtureAnchors, items: state.catalog.items, limits: { stack: LIMITS.stack, price: LIMITS.price, riskyAbove: LIMITS.riskyAbove } });
}
