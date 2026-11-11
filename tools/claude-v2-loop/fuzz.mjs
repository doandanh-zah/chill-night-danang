// Randomised action stream through the real GameAuthority on real anchors. Poses
// are placed directly at each action's anchor because this checks reducer
// invariants, not navigation. Nothing else is stubbed. CPU reducer simulation.
import { ITEM_IDS } from '../../src/miquang/contract.js';
import { act, createRound, heldCount, droppedCount, validateSnapshot, walletTotal, droppedCash } from './harness.mjs';

function mulberry(seed) { let a = seed >>> 0; return () => { a = a + 0x6d2b79f5 >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// Everything still needed for one win, from the real ritual state.
export function remainingRequirements(ritualState) {
  const k = ritualState.kitchen, a = ritualState.altar, need = [];
  if (!k.stove) need.push(['stove_frame']);
  if (!k.pot) need.push(['pot']);
  if (!k.fuel) need.push(['firewood', 'charcoal']);
  if (!k.lit) need.push(['lighter']);
  const stageGoods = k.stage === 'setup' ? ritualState.recipe.stock : ['cooking', 'assembly'].includes(k.stage) ? ritualState.recipe.garnish : [];
  if (k.stage === 'setup') for (const i of ritualState.recipe.garnish) need.push([i]);
  for (const i of stageGoods) if (!k.ingredients.includes(i)) need.push([i]);
  if (!k.served) need.push(['bowl_set']);
  for (const i of ['altar_table', 'incense', 'candles', 'flowers', 'offering_plate']) if (!a.items.includes(i)) need.push([i]);
  for (const i of ['mi_quang', 'banh_bao']) if (!a.offerings.includes(i)) need.push([i]);
  return need;
}

// An item is obtainable if someone connected holds it, it lies in a world/recovery
// pile, or some shop's capacity restocks it. The cooked meal has no shop: once
// served it must physically exist, otherwise it can only come from cooking.
export function missingRequirements(g) {
  const e = g.run.economy, r = g.run.ritual, connected = Object.values(g.run.players).filter(p => p.connected).map(p => p.id);
  const held = i => connected.some(id => (e.inventories[id]?.[i] || 0) > 0);
  const dropped = i => Object.values(e.drops).some(d => d.itemId === i && d.qty > 0);
  const buyable = i => Object.values(e.shops).some(s => (s.capacity[i] || 0) > 0);
  const can = i => i === 'mi_quang' ? (r.kitchen.served ? held(i) || dropped(i) || r.altar.offerings.includes(i) : true) : held(i) || dropped(i) || buyable(i);
  return remainingRequirements(r).filter(options => !options.some(can));
}

export function fuzzRound({ seed, players, steps, rng = mulberry(seed * 2654435761) }) {
  const round = createRound({ seed, players, roundId: `fuzz-round-${seed}-${players}` });
  const { g, anchors, fuelSites, playerIds } = round;
  const shops = Object.values(g.run.economy.shops).filter(s => s.kind !== 'vendor');
  const pick = list => list[Math.floor(rng() * list.length)];
  const spot = a => a.approach ?? a;
  const altar = anchors.altar.approach;
  const kitchen = () => anchors.kitchenSites.find(k => k.id === (g.run.ritual.kitchen.siteId ?? 'kitchen-0'));
  const counts = { accepted: 0, rejected: 0, deathsAttempted: 0, deathsApplied: 0, deathsRefused: {}, disconnects: 0, rejoins: 0, recoveredTo: {}, reasons: {} };
  let cashCreated = 0, sold = 0, spent = 0, eventSerial = 0;
  const bought = Object.fromEntries(ITEM_IDS.map(i => [i, 0]));
  const seen = new Set();
  const seeded = i => fuelSites.reduce((a, s) => a + (s.itemId === i ? s.qty : 0), 0);
  const placedOf = (i, rit) => {
    const k = rit.kitchen, a = rit.altar;
    return (i === 'stove_frame' && k.stove ? 1 : 0) + (i === 'pot' && k.pot ? 1 : 0) + (k.fuel === i ? 1 : 0) + (k.ingredients.includes(i) ? 1 : 0) + (i === 'bowl_set' && k.served ? 1 : 0) + (a.items.includes(i) ? 1 : 0) + (a.offerings.includes(i) ? 1 : 0);
  };
  const failures = [];
  const check = label => {
    const e = g.run.economy;
    for (const r of e.receipts) {
      if (seen.has(r.id)) continue; seen.add(r.id);
      if (r.kind === 'shop_buy' || r.kind === 'vendor_buy') { bought[r.itemId] += r.qty; spent += r.amount; }
      if (r.kind === 'water_sale') { sold += r.amount; bought.bottled_water -= 1; }
    }
    for (const [id, cash] of Object.entries(e.wallets)) if (!Number.isSafeInteger(cash) || cash < 0) failures.push(`${label}: wallet ${id}=${cash}`);
    for (const [id, inv] of Object.entries(e.inventories)) {
      if (Object.keys(inv).length > 6) failures.push(`${label}: ${id} holds ${Object.keys(inv).length} slots`);
      for (const [item, n] of Object.entries(inv)) if (n < 1 || n > 20) failures.push(`${label}: ${id} ${item}=${n}`);
    }
    for (const s of Object.values(e.shops)) for (const [item, n] of Object.entries(s.stock)) if (n < 0 || n > s.capacity[item]) failures.push(`${label}: ${s.id} ${item} stock ${n}`);
    const cash = walletTotal(g) + droppedCash(g), expected = cashCreated + sold - spent;
    if (cash !== expected) failures.push(`${label}: cash ${cash} expected ${expected}`);
    for (const i of ITEM_IDS) {
      if (i === 'mi_quang') continue;
      const have = heldCount(g, i) + droppedCount(g, i), want = bought[i] + seeded(i) - placedOf(i, g.run.ritual);
      if (have !== want) failures.push(`${label}: item ${i} have ${have} want ${want}`);
    }
    const meals = heldCount(g, 'mi_quang') + droppedCount(g, 'mi_quang') + (g.run.ritual.altar.offerings.includes('mi_quang') ? 1 : 0);
    if (meals !== (g.run.ritual.kitchen.served ? 1 : 0)) failures.push(`${label}: meals ${meals} served ${g.run.ritual.kitchen.served}`);
    const missing = missingRequirements(g);
    if (missing.length) failures.push(`${label}: unobtainable ${JSON.stringify(missing)}`);
    if (counts.accepted % 40 === 0) { const v = validateSnapshot(round); if (!v.accepted) failures.push(`${label}: snapshot ${v.reason}`); }
  };
  const issue = (id, action, pos) => {
    if (pos) g.setPose(id, { x: pos.x, z: pos.z, holding: false });
    const before = walletTotal(g) + droppedCash(g);
    const r = act(round, id, action);
    if (r.accepted) { counts.accepted++; if (action.kind === 'cash_pickup' && action.cashSiteId) cashCreated += walletTotal(g) + droppedCash(g) - before; }
    else { counts.rejected++; counts.reasons[r.reason] = (counts.reasons[r.reason] || 0) + 1; }
    return r;
  };
  // Checks each recovery independently of the reducer: a host-side pose only, one
  // existing cash site, and that site is the closest apron by straight line.
  const dropQuantities = () => Object.fromEntries(Object.values(g.run.economy.drops).map(d => [d.id, d.qty]));
  const noteRecovery = (actorId, before) => {
    const grew = Object.values(g.run.economy.drops).filter(d => d.qty > (before[d.id] ?? 0));
    if (!grew.length) return;
    const siteIds = [...new Set(grew.map(d => d.siteId))], p = g.run.players[actorId];
    const expected = [...anchors.cashSites].sort((a, b) => ((a.x - p.x) ** 2 + (a.z - p.z) ** 2) - ((b.x - p.x) ** 2 + (b.z - p.z) ** 2) || (a.id < b.id ? -1 : 1))[0].id;
    if (siteIds.length !== 1 || siteIds[0] !== expected) failures.push(`recovery ${actorId}: sites ${siteIds} expected ${expected}`);
    counts.recoveredTo[siteIds[0]] = (counts.recoveredTo[siteIds[0]] || 0) + 1;
  };
  const connected = () => Object.values(g.run.players).filter(p => p.connected).map(p => p.id);
  const items = ITEM_IDS.filter(i => i !== 'mi_quang');
  for (let n = 0; n < steps && !g.terminal; n++) {
    const live = connected();
    if (!live.length) break;
    const id = pick(live), e = g.run.economy, roll = rng();
    if (roll < .14) { const c = pick(anchors.cashSites); issue(id, { kind: 'cash_pickup', cashSiteId: c.id }, c); }
    else if (roll < .22) { const d = pick(Object.values(e.drops).filter(x => x.itemId === null)); if (d) { const c = anchors.cashSites.find(s => s.id === d.siteId); issue(id, { kind: 'cash_pickup', dropId: d.id }, c); } }
    else if (roll < .46) { const s = pick(shops), item = pick(Object.keys(s.stock)); issue(id, { kind: 'shop_buy', shopId: s.id, itemId: item, qty: 1 + Math.floor(rng() * 2) }, spot(anchors.shops.find(a => a.id === s.id))); }
    else if (roll < .54) {
      const t = pick(g.run.street.tourists);
      g.setPose(id, { x: t.x, z: t.z, holding: false }); g.tick(.1); g.setPose(id, { x: t.x, z: t.z, holding: false });
      const offer = e.tourists[t.id]?.offer;
      if (offer && offer.actorId === id) issue(id, { kind: 'trade_reply', touristId: t.id, offerId: offer.id, reply: rng() < .8 ? 'accept' : 'reject' });
      else issue(id, { kind: 'offer_water', touristId: t.id, price: rng() < .03 ? 70000 : 3000 + Math.floor(rng() * 14000), confirmRisk: rng() < .5 });
    }
    else if (roll < .60) { const c = pick(anchors.cashSites), inv = Object.keys(e.inventories[id] || {}); if (inv.length) issue(id, { kind: 'drop_item', itemId: pick(inv), qty: 1 }, c); }
    else if (roll < .68) { const d = pick(Object.values(e.drops).filter(x => x.itemId !== null)); if (d) { const site = anchors.cashSites.find(s => s.id === d.siteId) ?? fuelSites.find(s => s.id === d.siteId); if (site) issue(id, { kind: 'take_item', dropId: d.id, qty: 1 }, site.approach ?? site); } }
    else if (roll < .71) { const other = pick(live); if (other !== id) issue(id, { kind: 'transfer_cash', recipientId: other, amount: 500 + Math.floor(rng() * 8000) }); }
    else if (roll < .86) {
      const k = kitchen(), kinds = ['place_stove', 'place_pot', 'add_fuel', 'light_stove', 'add_ingredient', 'cook_start', 'serve'], kind = pick(kinds);
      const action = kind === 'place_stove' ? { kind, siteId: pick(anchors.kitchenSites).id } : kind === 'add_fuel' ? { kind, itemId: pick(['firewood', 'charcoal']) } : kind === 'add_ingredient' ? { kind, itemId: pick([...g.run.ritual.recipe.stock, ...g.run.ritual.recipe.garnish]) } : { kind };
      issue(id, action, k);
    }
    else if (roll < .96) {
      const kind = pick(['place_altar', 'place_offering', 'ritual_start']);
      issue(id, kind === 'place_altar' ? { kind, itemId: pick(['altar_table', 'incense', 'candles', 'flowers', 'offering_plate']) } : kind === 'place_offering' ? { kind, itemId: pick(['mi_quang', 'banh_bao']) } : { kind }, altar);
    }
    else if (roll < .98) {
      g.run.teamLives = 3; g.run.lifeEvents = []; // fixture: keep the round alive so recovery is exercised repeatedly
      const before = dropQuantities(), loss = g.loseTeamLife({ eventId: `fz:${++eventSerial}`, reason: 'convoy_hit', actorId: id, at: g.now });
      counts.deathsAttempted++;
      if (loss.accepted) { counts.deathsApplied++; noteRecovery(id, before); }
      else counts.deathsRefused[loss.reason] = (counts.deathsRefused[loss.reason] || 0) + 1;
    }
    else if (live.length > 1) { const before = dropQuantities(); g.playerUnavailable(id); counts.disconnects++; noteRecovery(id, before); }
    if (rng() < .03) for (const p of playerIds) if (!g.run.players[p].connected) {
      const rejoin = economy => economy.registerEconomyPlayer(g.run.economy, p, g.context(p));
      const r = rejoin(g.modules.economy); if (r.accepted) { g.run.economy = r.state; g.run.players[p].connected = true; g.run.players[p].holding = false; counts.rejoins++; }
    }
    if (rng() < .5) g.tick(.05 + rng() * .15);
    if (rng() < .12) { const burst = 20 + Math.floor(rng() * 60); for (let t = 0; t < burst && !g.terminal; t++) g.tick(.25); }
    check(`step ${n}`);
    if (failures.length > 8) break;
  }
  check('end');
  // Every accepted life loss in the authority ledger, including module-originated ones.
  const penaltiesAccepted = [...g.penalties.values()].filter(result => result.accepted).length;
  return { counts, failures, phase: g.run.phase, cashCreated, sold, spent, seed, players, penaltiesAccepted };
}
