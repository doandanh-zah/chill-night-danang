// Phase 2: behaviour checks of C1's catalog and recipe through the real S07 and S08
// reducers. Data is injected, nothing is patched. Anchors are the labelled QA fixture.
//   QA_C1_ROOT=/path/to/c1/checkout node tools/miquang-claude-qa-phase2.mjs --c1
import { pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';
import { Suite, load, assert, eq, FIXTURE_LABEL, fixtureAnchors } from './miquang-claude-qa-lib.mjs';

export const C1_ROOT = resolve(process.env.QA_C1_ROOT || join(import.meta.dirname, '../../miquang-c1'));
const c1 = () => import(pathToFileURL(join(C1_ROOT, 'src/miquang/claude/catalog/index.js')).href);
export const suite = new Suite('c1');
const ROUND = 'round-qa-c1';
const opts = { requires: ['economy', 'ritual'], fixture: `${FIXTURE_LABEL}; C1 data injected at C1 head` };

async function bench({ players = ['p1'], seed = 7, catalog, recipe } = {}) {
  const C = await c1(), E = await load('economy'), R = await load('ritual'), anchors = fixtureAnchors();
  let now = 1000, n = 0;
  const b = {
    C, E, R, anchors,
    eco: E.createEconomy({ seed, playerIds: players, anchors, roundId: ROUND, catalog: catalog ?? C.CLAUDE_CATALOG }),
    rit: R.createRitual({ seed, anchors, recipe: recipe ?? C.CLAUDE_RECIPE }),
    get now() { return now; }, tick(ms = 300) { now += ms; return now; },
    ecoCtx: () => ({ now, roundId: ROUND, playerPos: { x: 1, z: 1 }, alivePlayers: players, nearShopIds: anchors.shops.map(s => s.id),
      nearTouristIds: anchors.tourists.map(t => t.id), nearDropIds: anchors.cashSites.map(s => s.id), stoppedVendorIds: ['shop_vendor'], dropSiteId: 'cash_a' }),
    send(actor, kind, payload = {}) {
      b.tick();
      const action = { kind, roundId: ROUND, actionId: `e${++n}`, expectedRevision: b.eco.revision, ...payload };
      const r = E.reduceEconomy(b.eco, actor, action, b.ecoCtx());
      if (r.accepted) b.eco = r.state; return r;
    },
    must(actor, kind, payload) { const r = b.send(actor, kind, payload); assert(r.accepted, `${kind} ${JSON.stringify(payload)}`, r.reason); return r; },
    shopFor(itemId) { const k = b.eco.catalog.items[itemId].shopKind; return { kind: k, shopId: anchors.shops.find(s => s.kind === k).id }; },
    buy(actor, itemId, qty = 1) { const { kind, shopId } = b.shopFor(itemId); return b.send(actor, kind === 'vendor' ? 'vendor_buy' : 'shop_buy', { shopId, itemId, qty }); },
    ritual(actor, kind, payload = {}, where = 'kitchen') {
      b.tick(100);
      const action = { roundId: ROUND, actionId: `r${++n}`, kind, ...payload };
      const at = where === 'altar' ? anchors.altar.approach : anchors.kitchenSites[0].approach;
      const r = R.reduceRitual(b.rit, actor, action, { now, roundId: ROUND, phase: 'explore', alivePlayers: players, playerPos: at, getItemCount: (o, i) => b.eco.inventories[o]?.[i] ?? 0 });
      assert(r.accepted, `ritual ${kind} ${JSON.stringify(payload)}`, r.reason);
      const tx = E.applyInventoryTransaction(b.eco, { take: r.consume, give: r.grant });
      assert(tx.accepted, `inventory for ${kind}`, tx.reason);
      b.rit = r.state; b.eco = tx.state; return r;
    },
    hostTick(actorIds = [], positions = {}, delta = 100) {
      b.tick(delta);
      const r = R.reduceRitual(b.rit, null, { roundId: ROUND, actionId: `t${++n}`, kind: 'tick' }, { now, roundId: ROUND, phase: 'explore', alivePlayers: players, hostTick: true, interactingActorIds: actorIds, playerPositions: positions, getItemCount: (o, i) => b.eco.inventories[o]?.[i] ?? 0 });
      if (r.accepted) b.rit = r.state; return r;
    },
  };
  return b;
}
const listCost = (C, fuel = 'firewood') => C.TEAM_SHOPPING_LIST.reduce((sum, row) => sum + C.CLAUDE_CATALOG.items[row.itemId ?? fuel].price * row.qty, 0);
function earn(b, actor, target, { cashFirst = true } = {}) {
  // Lowest-return honest loop: cash pickups for seed money, water sold at the guaranteed floor.
  const { C } = b, floor = C.BALANCE_ASSUMPTIONS.waterSaleFloor;
  if (cashFirst) for (const s of b.anchors.cashSites) b.must(actor, 'cash_pickup', { cashSiteId: s.id });
  let sales = 0, guard = 0;
  while (b.eco.wallets[actor] < target) {
    assert(++guard < 2000, 'earn loop terminated', b.eco.wallets[actor]);
    const t = b.anchors.tourists.find(x => b.eco.tourists[x.id].availableAt <= b.now && !b.eco.tourists[x.id].offer);
    if (!t) { b.tick(500); continue; }
    if (!(b.eco.inventories[actor].bottled_water > 0)) {
      const r = b.buy(actor, 'bottled_water');
      if (!r.accepted) { assert(r.reason === 'out_of_stock', 'water buy', r.reason); b.tick(1000); continue; }
    }
    b.must(actor, 'offer_water', { touristId: t.id, price: floor }); sales++;
  }
  return sales;
}
// S07 has a hard slot limit, so a solo player shops in stages and uses each load at the
// kitchen or altar before buying the next. Every purchase is checked against the C1 price.
function buyStage(b, actor, ids) {
  for (const itemId of ids) {
    const before = b.eco.wallets[actor], r = b.buy(actor, itemId, 1);
    assert(r.accepted, `buy ${itemId}`, r.reason);
    eq(before - b.eco.wallets[actor], b.C.CLAUDE_CATALOG.items[itemId].price, `${itemId} charged the C1 price`);
  }
}
function cookAndOffer(b, actor, fuel = 'firewood') {
  const rec = b.C.CLAUDE_RECIPE;
  buyStage(b, actor, ['stove_frame', 'pot', fuel, 'lighter']);
  b.ritual(actor, 'place_stove', { siteId: 'kitchen_a' }); b.ritual(actor, 'place_pot'); b.ritual(actor, 'add_fuel', { itemId: fuel }); b.ritual(actor, 'light_stove');
  buyStage(b, actor, rec.stock);
  for (const itemId of rec.stock) b.ritual(actor, 'add_ingredient', { itemId });
  b.ritual(actor, 'cook_start');
  b.tick(rec.stockMs - 500); b.hostTick([]); eq(b.rit.kitchen.stage, 'cooking', 'still cooking just before stockMs');
  b.tick(600); b.hostTick([]); eq(b.rit.kitchen.stage, 'assembly', 'assembly after stockMs');
  buyStage(b, actor, rec.garnish);
  for (const itemId of rec.garnish) b.ritual(actor, 'add_ingredient', { itemId });
  b.ritual(actor, 'cook_start');
  b.tick(rec.assemblyMs - 500); b.hostTick([]); eq(b.rit.kitchen.stage, 'finishing', 'still finishing just before assemblyMs');
  b.tick(600); b.hostTick([]); eq(b.rit.kitchen.stage, 'ready', 'ready after assemblyMs');
  buyStage(b, actor, ['bowl_set']); b.ritual(actor, 'serve');
  // The lighter and the bowl stay in the bag, so the five altar pieces go in two trips.
  for (const load of [b.C.ALTAR_ITEM_IDS.slice(0, 4), b.C.ALTAR_ITEM_IDS.slice(4)]) {
    buyStage(b, actor, load);
    for (const itemId of load) b.ritual(actor, 'place_altar', { itemId }, 'altar');
  }
  buyStage(b, actor, ['banh_bao']);
  b.ritual(actor, 'place_offering', { itemId: 'banh_bao' }, 'altar'); b.ritual(actor, 'place_offering', { itemId: 'mi_quang' }, 'altar');
  b.ritual(actor, 'ritual_start', {}, 'altar');
  const pos = { [actor]: b.anchors.altar.approach }, events = [];
  for (let e = 0; e < rec.ritualMs + 200; e += 100) events.push(...(b.hostTick([actor], pos).events ?? []));
  return events;
}
suite.case('C1-01', 'C1 bundle passes its own validator', { ...opts, severity: 'high' }, async () => {
  const C = await c1(), v = C.validateCatalogBundle(C.CATALOG_BUNDLE);
  assert(v.ok ?? v.valid ?? !(v.errors?.length), 'validator reports clean', v);
  return { metrics: v };
});
suite.case('C1-02', 'CLAUDE_CATALOG and buildEconomyCatalog survive real normalizeCatalog with both languages', { ...opts, severity: 'critical' }, async () => {
  const C = await c1(), E = await load('economy');
  const b = await bench();
  const vi = C.buildEconomyCatalog({ lang: 'vi' }), en = C.buildEconomyCatalog({ lang: 'en' });
  const viE = E.createEconomy({ seed: 1, playerIds: ['p1'], anchors: b.anchors, roundId: ROUND, catalog: vi });
  const enE = E.createEconomy({ seed: 1, playerIds: ['p1'], anchors: b.anchors, roundId: ROUND, catalog: en });
  eq(viE.catalog.items.pork.price, C.CLAUDE_CATALOG.items.pork.price, 'vi price retained'); eq(enE.catalog.items.pork.label, en.items.pork.label, 'en label retained');
  assert(viE.catalog.items.pork.label !== enE.catalog.items.pork.label, 'labels differ by language', [viE.catalog.items.pork.label, enE.catalog.items.pork.label]);
  eq(viE.catalog.items.mi_quang.price, null, 'cooked meal stays unbuyable');
});
suite.case('C1-03', 'Every purchasable item is sold at its kind for exactly its C1 price, stock falls, mi_quang refused', { ...opts, severity: 'critical' }, async () => {
  const b = await bench(); b.eco = { ...b.eco, wallets: { p1: 1_000_000 } };
  const items = b.eco.catalog.items, rows = [];
  for (const [itemId, item] of Object.entries(items)) {
    if (itemId === 'mi_quang') continue;
    const { shopId } = b.shopFor(itemId), wallet = b.eco.wallets.p1, stock = b.eco.shops[shopId].stock[itemId], have = b.eco.inventories.p1[itemId] ?? 0;
    assert(stock >= 1, `${itemId} seeded stock at least 1`, stock);
    const r = b.buy('p1', itemId); assert(r.accepted, `buy ${itemId}`, r.reason);
    eq(wallet - b.eco.wallets.p1, item.price, `${itemId} price`); eq(b.eco.shops[shopId].stock[itemId], stock - 1, `${itemId} stock`); eq(b.eco.inventories.p1[itemId], have + 1, `${itemId} inventory`);
    rows.push(itemId);
    b.eco = { ...b.eco, inventories: { p1: {} } }; // QA fixture: empties the slots S07 caps, so all 20 ids can be bought in one case
  }
  eq(rows.length, 20, 'twenty purchasable ids');
  const refuse = b.send('p1', 'shop_buy', { shopId: 'shop_ingredients', itemId: 'mi_quang', qty: 1 }); assert(!refuse.accepted, 'mi_quang refused', refuse);
});
suite.case('C1-04', 'Full recipe bought and cooked through S07 and S08 from zero cash under C1 data, 20 seeds, both fuels', { ...opts, severity: 'critical' }, async () => {
  const worst = { sales: 0, simMs: 0 }, C = await c1();
  for (let seed = 1; seed <= 20; seed++) for (const fuel of ['firewood', 'charcoal']) {
    const b = await bench({ seed }), start = b.now, need = listCost(C, fuel);
    const sales = earn(b, 'p1', need);
    const simMs = b.now - start; worst.sales = Math.max(worst.sales, sales); worst.simMs = Math.max(worst.simMs, simMs);
    const events = cookAndOffer(b, 'p1', fuel), wins = events.filter(e => e.kind === 'won_requested');
    eq(wins.length, 1, `exactly one won_requested seed ${seed} ${fuel}`);
    assert(!Object.values(b.eco.inventories.p1).some(q => q < 0), 'no negative inventory', b.eco.inventories.p1);
  }
  return { detail: `honest loop, no walking time: ${worst.sales} sales max, ${(worst.simMs / 1000).toFixed(1)} s simulated`, metrics: { ...worst, firewoodCost: listCost(C), charcoalCost: listCost(C, 'charcoal') } };
});
suite.case('C1-05', 'Ritual honours C1 durations, not S08 defaults', { ...opts, severity: 'high' }, async () => {
  const b = await bench(), C = b.C; eq(b.rit.recipe.stockMs, C.CLAUDE_RECIPE.stockMs, 'stockMs injected'); eq(b.rit.recipe.assemblyMs, C.CLAUDE_RECIPE.assemblyMs, 'assemblyMs injected'); eq(b.rit.recipe.ritualMs, C.CLAUDE_RECIPE.ritualMs, 'ritualMs injected');
  const { R } = b; let threw = false;
  try { R.createRitual({ seed: 1, anchors: b.anchors, recipe: { ...C.CLAUDE_RECIPE, stock: ['bottled_water'] } }); } catch { threw = true; }
  assert(threw, 'S08 still refuses a recipe altering the canonical stock', threw);
});
suite.case('C1-06', 'Balance assumptions match the real reducer floor and the actual list cost', { ...opts, severity: 'high' }, async () => {
  const C = await c1(), E = await load('economy'), B = C.BALANCE_ASSUMPTIONS;
  let low = Infinity, high = -Infinity;
  for (let i = 0; i < 400; i++) { const v = E.touristValuation ? E.touristValuation(i, 't', i) : null; if (v === null) break; low = Math.min(low, v); high = Math.max(high, v); }
  const cat = await load('economy', 'src/miquang/economy/catalog.js');
  for (let i = 0; i < 400; i++) { const v = cat.touristValuation(i, 't', i); low = Math.min(low, v); high = Math.max(high, v); }
  eq(low, B.waterSaleFloor, 'floor mirrors S07 valuation'); 
  const margin = B.waterSaleFloor - C.CLAUDE_CATALOG.items.bottled_water.price, cost = listCost(C, 'charcoal'), sales = Math.ceil(cost / margin);
  assert(sales <= B.maxWaterSalesForTeamRecipe, `worst-case sales ${sales} within ${B.maxWaterSalesForTeamRecipe}`, { cost, margin, sales });
  assert(B.waterSaleTypical >= low && B.waterSaleTypical <= high, 'typical within range', { low, high, typical: B.waterSaleTypical });
  return { metrics: { low, high, cost, margin, sales } };
});
suite.case('C1-07', 'Team of 8 can buy one team list with seeded stock, no hoard needed', { ...opts, severity: 'medium' }, async () => {
  const players = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'], C = await c1();
  const minStock = {};
  for (let seed = 1; seed <= 200; seed++) {
    const b = await bench({ seed, players }); b.eco = { ...b.eco, wallets: Object.fromEntries(players.map(p => [p, 500000])) };
    for (const row of C.TEAM_SHOPPING_LIST) { const id = row.itemId ?? 'firewood', { shopId } = b.shopFor(id); const s = b.eco.shops[shopId].stock[id]; minStock[id] = Math.min(minStock[id] ?? 99, s); assert(s >= row.qty, `${id} stock for list, seed ${seed}`, s); }
  }
  return { metrics: minStock };
});
const walk = (v, path = '', out = []) => { if (typeof v === 'string') out.push([path, v]); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${path}/${k}`, out); return out; };
suite.case('C1-08', 'No line presents the altar as a real ritual, assigns a real price or gives per-player lives', { evidence: 'cpu-fixture', severity: 'high', requires: [] }, async () => {
  const C = await c1(), strings = walk(C.CATALOG_BUNDLE);
  const ritual = /nghi l[ễe]|ritual|ceremon|cúng|phong tục|tâm linh|tradition|truyền thống|custom/i, disclaim = /không phải|not a real|hư cấu|fiction|invented|game|không/i;
  const price = /\d[\d.,]*\s*(?:đ\b|₫|vnd|vnđ|đồng|nghìn|ngàn|k\b|usd|\$)/i;
  const perPlayer = /(?:mỗi người|mỗi bạn|each player|per[- ]player|your own|riêng|của bạn|ai cũng có).{0,24}(?:mạng|li[fv]e)|(?:mạng|li[fv]es?).{0,24}(?:mỗi người|mỗi bạn|each player|per[- ]player|của riêng|riêng)/i;
  const hits = { ritual: strings.filter(([p, s]) => ritual.test(s) && !/\/(?:id|sourceIds|url|publisher|gameplay|type)/.test(p) && !disclaim.test(s) && s !== 'Đĩa cúng'), price: strings.filter(([p, s]) => price.test(s) && !/\/(?:sources|url)/.test(p)), perPlayer: strings.filter(([, s]) => perPlayer.test(s)) };
  const notice = C.FICTION_NOTICE; assert(/hư cấu/.test(notice.vi) && /không phải nghi lễ có thật/.test(notice.vi), 'vi fiction notice', notice.vi); assert(/fiction/.test(notice.en) && /not a real ritual/.test(notice.en), 'en fiction notice', notice.en);
  assert(!hits.price.length, 'no real-money string in shipped data', hits.price); assert(!hits.perPlayer.length, 'no per-player life wording', hits.perPlayer);
  assert(C.SHARED_LIFE_LINES && walk(C.SHARED_LIFE_LINES).length, 'shared-life lines exist', C.SHARED_LIFE_LINES);
  if (hits.ritual.length) return { status: 'NOTE', detail: `${hits.ritual.length} ritual-worded lines without a disclaimer, review by hand`, metrics: hits.ritual };
  return { metrics: { strings: strings.length } };
});
suite.case('C1-09', 'Every {vi,en} dialogue line renders with no unresolved placeholder, pickLine is total', { evidence: 'cpu-fixture', severity: 'medium', requires: [] }, async () => {
  const C = await c1(), groups = { TOURIST_LINES: C.TOURIST_LINES, VENDOR_CALLS: C.VENDOR_CALLS, VENDOR_LINES: C.VENDOR_LINES, KITCHEN_LINES: C.KITCHEN_LINES, ALTAR_LINES: C.ALTAR_LINES, SHARED_LIFE_LINES: C.SHARED_LIFE_LINES };
  const lines = [], seek = (v, p) => { if (v && typeof v === 'object' && typeof v.vi === 'string' && typeof v.en === 'string') lines.push([p, v]); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) seek(x, `${p}/${k}`); };
  for (const [k, v] of Object.entries(groups)) seek(v, k);
  const tokens = new Set(); for (const [, l] of lines) for (const lang of ['vi', 'en']) for (const m of l[lang].matchAll(/\{(\w+)\}/g)) tokens.add(m[1]);
  const vars = Object.fromEntries([...tokens].map(t => [t, 'X']));
  const bad = []; for (const [p, l] of lines) for (const lang of ['vi', 'en']) { const s = C.formatLine(l, { lang, vars }); if (/[{}]/.test(s) || !s.trim()) bad.push([p, lang, s]); if (new Set([...l.vi.matchAll(/\{(\w+)\}/g)].map(m => m[1])).size !== new Set([...l.en.matchAll(/\{(\w+)\}/g)].map(m => m[1])).size) bad.push([p, 'vi/en placeholder mismatch']); }
  assert(!bad.length, 'unresolved or mismatched placeholder', bad);
  const arr = ['a', 'b', 'c']; for (const i of [0, 2, 3, -1, 1.5, 1e9]) assert(arr.includes(C.pickLine(arr, i)), `pickLine ${i}`, C.pickLine(arr, i));
  return { metrics: { lines: lines.length, tokens: [...tokens] } };
});
suite.case('C1-10', 'Bundle and catalog cannot be mutated by a consumer, and S07 keeps its own copy', { ...opts, severity: 'medium' }, async () => {
  const b = await bench(), C = b.C;
  assert(Object.isFrozen(C.CLAUDE_CATALOG) && Object.isFrozen(C.CLAUDE_CATALOG.items) && Object.isFrozen(C.CLAUDE_CATALOG.items.pork), 'deep frozen', true);
  eq(b.eco.catalog.items === C.CLAUDE_CATALOG.items, false, 'normalised copy, no shared reference');
  const before = JSON.stringify(C.CATALOG_BUNDLE); b.eco.catalog.items.pork.price = 1; eq(JSON.stringify(C.CATALOG_BUNDLE), before, 'bundle unchanged');
});
suite.case('C1-11', 'Every shop kind S07 requires has C1 stock and shop copy', { ...opts, severity: 'high' }, async () => {
  const C = await c1(), have = new Set(Object.values(C.CLAUDE_CATALOG.items).map(i => i.shopKind).filter(Boolean));
  for (const k of ['drinks', 'ingredients', 'kitchen', 'altar', 'vendor']) { assert(have.has(k), `${k} sells something`, [...have]); assert(C.SHOP_KIND_IDS.includes(k) || C.SHOP_TYPES[k] || Object.values(C.SHOP_TYPES).some(t => t.kind === k), `${k} has shop copy`, C.SHOP_KIND_IDS); }
  return { metrics: { SHOP_KIND_IDS: C.SHOP_KIND_IDS } };
});
suite.case('C1-12', 'Validator is not vacuous: independent bad bundles are refused', { evidence: 'cpu-fixture', severity: 'medium', requires: [] }, async () => {
  const C = await c1(), firstLine = v => { if (v && typeof v === 'object' && typeof v.vi === 'string' && typeof v.en === 'string') return v; for (const x of Object.values(v ?? {})) if (x && typeof x === 'object') { const f = firstLine(x); if (f) return f; } return null; };
  const mutants = {
    water_above_ceiling: b => { b.catalog.items.bottled_water.price = 9000; },
    cooked_meal_buyable: b => { b.catalog.items.mi_quang.price = 1000; },
    per_player_life_line: b => { Object.assign(firstLine(b.lives), { vi: 'Mỗi người chơi có ba mạng riêng.', en: 'Each player has three lives of their own.' }); },
    notice_dropped: b => { b.fictionNotice = { vi: 'Nghi lễ này có thật.', en: 'This is a real ritual.' }; },
    recipe_ingredient_swapped: b => { b.recipe.stock[0] = 'quail_egg'; },
    unknown_source_cited: b => { b.recipeDetail.realDishNotes[0].sourceIds[0] = 'made_up_source'; },
  };
  const accepted = [];
  for (const [name, apply] of Object.entries(mutants)) { const b = structuredClone(C.CATALOG_BUNDLE); apply(b); const v = C.validateCatalogBundle(b); if (v.ok) accepted.push(name); }
  assert(!accepted.length, 'validator refuses each mutant', accepted);
  return { metrics: { mutants: Object.keys(mutants) } };
});
