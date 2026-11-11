// S02 GameAuthority composed with the real S07/S08/S05 modules and S01 anchors.
import { Suite, load, assert, eq, clone, blocked, fixtureAnchors, FIXTURE_LABEL, realCity, QA_KIND_REMAP } from './miquang-claude-qa-lib.mjs';

export const suite = new Suite('authority');
const opts = { requires: ['game', 'economy', 'ritual'], fixture: FIXTURE_LABEL };
const ROUND = 'round-qa-authority';

const ECONOMIC = new Set(['cash_pickup', 'shop_buy', 'offer_water', 'trade_reply', 'drop_item', 'take_item', 'transfer_cash', 'vendor_buy']);
const PERMISSIVE_WORLD = 'permissive QA world callbacks (no collision, LOS always true)';
const permissiveWorld = { canMove: () => true, lineOfSight: () => true, escapeFor: () => null };

async function auth({ players = ['p1', 'p2'], anchors = fixtureAnchors(), seed = 48271, world = permissiveWorld } = {}) {
  const { GameAuthority } = await load('game');
  const { MIQUANG_VERSION: VERSION } = await load('game', 'src/miquang/contract.js');
  const { economyAnchors } = await load('game', 'src/miquang/gameplay/adapters.js');
  const economy = await load('economy'), ritual = await load('ritual'), street = await load('street');
  const adapted = economyAnchors(anchors, street), modules = { economy, ritual, street };
  const a = new GameAuthority({ seed, roundId: ROUND, playerIds: players, anchors: adapted, modules, world });
  let n = 0;
  const envelope = (kind, payload = {}) => ({ version: VERSION, roundId: ROUND, actionId: `q${++n}`, kind, ...(ECONOMIC.has(kind) ? { expectedRevision: a.run.economy.revision } : {}), ...payload });
  const h = { a, anchors: adapted, economy, ritual, street, envelope,
    send(actor, kind, payload = {}) { return a.action(actor, envelope(kind, payload)); },
    tick(n = 2) { for (let i = 0; i < n; i++) assert(a.tick(.25), 'tick accepted'); },
    move(actor, target, holding = false) { a.setPose(actor, { ...(target.approach ?? target), holding }); },
    give(owner, item, qty = 1) { const r = economy.applyInventoryTransaction(a.run.economy, { give: [{ ownerId: owner, itemId: item, qty }] }); assert(r.accepted, `give ${item}`, r.reason); a.run.economy = r.state; },
    fund(owner, v) { a.run.economy.wallets[owner] = v; },
    penalty(eventId, actorId = 'p1', reason = 'ghost_capture') { return a.loseTeamLife({ eventId, reason, actorId, at: a.now }); },
    wait(ms) { for (let t = 0; t < ms; t += 250) assert(a.tick(.25), 'tick'); },
    streetTourist(id) { return a.snapshot().street.tourists.find(t => t.id === id); },
    // Stand next to a tourist until S05 reports it waiting, which S02 requires for trade.
    meet(actor, id) { for (let i = 0; i < 40; i++) { const t = h.streetTourist(id); a.setPose(actor, { x: t.x, z: t.z + .5 }); h.tick(1); if (h.streetTourist(id).state === 'waiting') return true; } return false; },
  };
  h.tick();
  return h;
}

suite.case('A01', 'Exactly one shared pool of three lives; no per-player or tourist pool', { ...opts, severity: 'critical' }, async () => {
  const h = await auth({ players: ['p1', 'p2', 'p3', 'p4'] }), snap = h.a.snapshot();
  eq(snap.teamLives, 3, 'three lives');
  const lifeLike = k => /lives?$/i.test(k);
  const walk = (v, path) => { if (v && typeof v === 'object') for (const [k, c] of Object.entries(v)) { assert(!(lifeLike(k) && path !== '' ), `extra life field ${path}.${k}`); walk(c, `${path}.${k}`); } };
  walk(snap, '');
});
suite.case('A02', 'All penalty reasons draw down the same pool; loss ends once', { ...opts, severity: 'critical' }, async () => {
  const h = await auth({ players: ['p1', 'p2', 'p3'] });
  eq(h.penalty('e1', 'p1', 'ghost_capture').teamLives, 2, 'capture');
  eq(h.penalty('e2', 'p2', 'tourist_overprice').teamLives, 1, 'overprice');
  eq(h.penalty('e3', 'p3', 'convoy_hit').teamLives, 0, 'convoy');
  eq(h.a.run.phase, 'lost', 'lost'); eq(h.a.endCount, 1, 'one end');
  const late = h.penalty('e4', 'p1'); assert(!late.accepted, 'no life after end', late); eq(h.a.run.teamLives, 0, 'never negative');
});
suite.case('A03', 'Retransmitted penalty costs one life', { ...opts, severity: 'critical' }, async () => {
  const h = await auth(); h.penalty('same', 'p1');
  const again = h.penalty('same', 'p1'); assert(!again.accepted || again.duplicate, 'retransmit is not a new penalty', again);
  eq(h.a.run.teamLives, 2, 'one life spent');
});
suite.case('A04', 'Anti-chain grace: second contact during grace is free, later contact counts', { ...opts, severity: 'high' }, async () => {
  const h = await auth(); h.penalty('a', 'p1');
  const r = h.penalty('b', 'p1'); assert(!r.accepted, 'grace blocks chain capture', r); eq(h.a.run.teamLives, 2, 'still 2');
  h.wait(11000);
  assert(h.penalty('c', 'p1').accepted, 'after grace counts'); eq(h.a.run.teamLives, 1, 'now 1');
});
suite.case('A05', 'Overprice action end to end: one life and no double on retransmit', { ...opts, severity: 'critical' }, async () => {
  const h = await auth(); h.give('p1', 'bottled_water', 2); const id = h.anchors.tourists[0].id; assert(h.meet('p1', id), 'tourist waits for player');
  const env = h.envelope('offer_water', { touristId: id, price: 70000, confirmRisk: true });
  const r = h.a.action('p1', env); assert(r.accepted, 'overprice processed', r.reason);
  eq(h.a.run.teamLives, 2, 'one team life lost');
  h.tick(); const again = h.a.action('p1', env); assert(!again.accepted || again.duplicate, 'retransmit not a new penalty', again); eq(h.a.run.teamLives, 2, 'still one life');
});
suite.case('A06', 'Forged client authority fields refused', { ...opts, severity: 'critical' }, async () => {
  const h = await auth(); h.fund('p1', 100000);
  for (const [k, v] of [['x', 0], ['now', 1], ['teamLives', 3], ['wallet', 1e7], ['balance', 1e7], ['actorId', 'p2'], ['nearShopIds', ['shop_drinks']]]) {
    const r = h.send('p1', 'shop_buy', { shopId: 'shop_drinks', itemId: 'bottled_water', qty: 1, [k]: v });
    eq(r.reason, 'client_authority_field', `field ${k} refused as authority field`);
  }
  eq(h.a.run.economy.wallets.p1, 100000, 'no spend from forged packets');
});
suite.case('A07', 'Win and final damage in the same tick resolve once, in event order', { ...opts, severity: 'critical' }, async () => {
  let h = await auth(); h.penalty('x1', 'p1'); h.wait(11000); h.penalty('x2', 'p1'); h.wait(11000);
  assert(h.a.finish('won'), 'win first'); const p = h.penalty('x3', 'p1'); assert(!p.accepted, 'damage after win ignored', p);
  eq(h.a.run.phase, 'won', 'stays won'); eq(h.a.run.teamLives, 1, 'lives untouched'); eq(h.a.endCount, 1, 'one end');
  h = await auth(); h.penalty('y1', 'p1'); h.wait(11000); h.penalty('y2', 'p1'); h.wait(11000); h.penalty('y3', 'p1');
  eq(h.a.run.phase, 'lost', 'lost first'); assert(!h.a.finish('won'), 'win after loss ignored'); eq(h.a.endCount, 1, 'one end');
});

function ritualPlaced(h, actor) {
  const a = h.a, kitchen = h.anchors.kitchenSites[0], altar = h.anchors.altar, chain = [];
  const put = (item, kind, payload, at) => { chain.push(() => { h.give(actor, item); h.move(actor, at); h.tick(); const r = h.send(actor, kind, payload ?? { itemId: item }); assert(r.accepted, `${kind}/${item}`, r.reason); }); };
  put('stove_frame', 'place_stove', { siteId: kitchen.id }, kitchen); put('pot', 'place_pot', {}, kitchen); put('firewood', 'add_fuel', undefined, kitchen);
  chain.push(() => { h.give(actor, 'lighter'); h.move(actor, kitchen); h.tick(); const r = h.send(actor, 'light_stove'); assert(r.accepted, 'light', r.reason); });
  for (const i of ['bottled_water', 'pork', 'shrimp', 'seasoning']) put(i, 'add_ingredient', undefined, kitchen);
  chain.push(() => { h.tick(); const r = h.send(actor, 'cook_start'); assert(r.accepted, 'cook1', r.reason); h.wait(a.run.ritual.recipe.stockMs + 500); });
  for (const i of ['rice_noodles', 'herbs', 'peanuts', 'sesame_cracker']) put(i, 'add_ingredient', undefined, kitchen);
  chain.push(() => { h.tick(); const r = h.send(actor, 'cook_start'); assert(r.accepted, 'cook2', r.reason); h.wait(a.run.ritual.recipe.assemblyMs + 500); });
  chain.push(() => { h.give(actor, 'bowl_set'); h.tick(); const r = h.send(actor, 'serve'); assert(r.accepted, 'serve', r.reason); });
  for (const i of ['altar_table', 'incense', 'candles', 'flowers', 'offering_plate']) put(i, 'place_altar', { itemId: i }, altar);
  chain.push(() => { h.move(actor, altar); h.tick(); const r = h.send(actor, 'place_offering', { itemId: 'mi_quang' }); assert(r.accepted, 'offer meal', r.reason); });
  put('banh_bao', 'place_offering', { itemId: 'banh_bao' }, altar);
  chain.forEach(f => f());
}

suite.case('A08', 'Completing the ritual through GameAuthority wins the round', { ...opts, severity: 'critical', fixture: `${FIXTURE_LABEL}; banh_bao injected to isolate ritual logic; vendor buying is checked by A11` }, async () => {
  const h = await auth({ players: ['p1'] }); ritualPlaced(h, 'p1');
  h.tick(4);
  eq(h.a.run.phase, 'offering', 'phase enters offering when ready');
  const altar = h.anchors.altar.approach; h.a.setPose('p1', { ...altar, holding: true }); h.tick();
  const s = h.send('p1', 'ritual_start'); assert(s.accepted, 'ritual_start', s.reason);
  for (let i = 0; i < 30; i++) { h.a.setPose('p1', { ...altar, holding: true }); h.a.tick(.25); }
  assert(h.a.run.ritual.final.requested, 'final hold completed in S08', h.a.run.ritual.final);
  eq(h.a.run.phase, 'won', 'GameAuthority converts S08 win request into a won round');
  eq(h.a.endCount, 1, 'one end card');
});
suite.case('A09', 'S01 real anchors construct a working economy', { requires: ['game', 'economy', 'ritual', 'city'], evidence: 'cpu-real-map-data', severity: 'critical', fixture: 'S01 real anchors, unmodified' }, async () => {
  const { anchors } = await realCity();
  await auth({ anchors, players: ['p1'] });
});
suite.case('A10', 'Street simulation advances under GameAuthority.tick', { ...opts, requires: [...opts.requires, 'street'], severity: 'critical', fixture: `${FIXTURE_LABEL}; ${PERMISSIVE_WORLD}` }, async () => {
  const h = await auth({ players: ['p1'] });
  const start = h.a.snapshot().street.vendor; h.wait(10000); const now = h.a.snapshot().street;
  assert(now.vendor.x !== start.x || now.vendor.z !== start.z, 'vendor moved', { start, now: now.vendor, rejected: h.a.notifications.filter(n => n.kind === 'street_tick_rejected').slice(-1) });
  assert(now.roundId === ROUND, 'street bound to round', now.roundId);
  return { detail: `vendor ${now.vendor.state} at ${now.vendor.speed.toFixed(1)} m/s after 10 s` };
});
suite.case('A11', 'Intercept the rider and buy bánh bao through GameAuthority', { ...opts, requires: [...opts.requires, 'street'], severity: 'critical', fixture: `${FIXTURE_LABEL}; ${PERMISSIVE_WORLD}` }, async () => {
  const h = await auth({ players: ['p1'] }); h.fund('p1', 100000);
  const route = h.anchors.vendorRoute, ahead = route[1]; // fixture vertex in the lane ahead of the rider
  h.a.setPose('p1', { x: ahead.x, z: ahead.z });
  let v, guard = 0;
  do { h.tick(1); h.a.setPose('p1', { x: ahead.x, z: ahead.z }); v = h.a.snapshot().street.vendor; assert(++guard < 1600, 'rider never stopped', v); } while (v.state !== 'stopped');
  h.a.setPose('p1', { x: v.x, z: v.z }); h.tick(1);
  const r = h.send('p1', 'vendor_buy', { shopId: h.street.VENDOR_ID, itemId: 'banh_bao', qty: 1 });
  assert(r.accepted, 'stopped rider sells', r.reason);
  eq(h.a.run.economy.inventories.p1.banh_bao, 1, 'bánh bao received');
  h.tick(1); const stock = h.a.run.economy.shops[h.street.VENDOR_ID].stock.banh_bao;
  return { detail: `stopped after ${(guard * .25).toFixed(1)} s; vendor stock now ${stock}` };
});
suite.case('A12', 'Players at different shops in the same network tick do not refuse each other', { ...opts, severity: 'high' }, async () => {
  const h = await auth({ players: ['p1', 'p2', 'p3', 'p4'] }); ['p1', 'p2', 'p3', 'p4'].forEach(p => h.fund(p, 100000));
  const by = id => h.anchors.shops.find(s => s.id === id);
  const buys = [['p1', by('shop_drinks'), 'bottled_water'], ['p2', by('shop_drinks_b'), 'bottled_water'], ['p3', by('shop_ingredients'), 'pork'], ['p4', by('shop_kitchen'), 'pot']];
  buys.forEach(([p, s]) => h.move(p, s)); h.tick();
  const projected = h.a.run.economy.revision;
  const results = buys.map(([p, s, itemId]) => h.a.action(p, { ...h.envelope('shop_buy', { shopId: s.id, itemId, qty: 1 }), expectedRevision: projected }));
  const refused = results.filter(r => !r.accepted).map(r => r.reason);
  assert(!refused.length, 'unrelated purchases from one projected economy revision should all commit', { accepted: results.filter(r => r.accepted).length, refused });
});
suite.case('A13', 'Life loss returns the victim\'s goods and cash to a reachable drop', { ...opts, severity: 'critical' }, async () => {
  const h = await auth(); h.give('p1', 'pork', 2); h.fund('p1', 12000);
  h.penalty('dropme', 'p1');
  const drops = Object.values(h.a.run.economy.drops);
  assert(drops.some(d => d.itemId === 'pork' && d.qty === 2), 'pork dropped', drops);
  assert(drops.some(d => d.itemId === null && d.qty === 12000), 'cash dropped', drops);
  const site = h.anchors.cashSites.find(s => s.id === drops[0].siteId); h.move('p2', site); h.tick();
  const take = h.send('p2', 'take_item', { dropId: drops.find(d => d.itemId === 'pork').id, qty: 2 }); assert(take.accepted, 'teammate retrieves goods', take.reason);
  h.tick(); const cash = h.send('p2', 'cash_pickup', { dropId: drops.find(d => d.itemId === null).id }); assert(cash.accepted, 'teammate retrieves cash', cash.reason);
  eq(h.a.run.economy.wallets.p2, 12000, 'cash intact');
});
suite.case('A14', 'Disconnect mid-carry: goods recover; nobody else is penalised', { ...opts, severity: 'critical' }, async () => {
  const h = await auth(); h.give('p1', 'mi_quang', 1); h.fund('p1', 7000);
  eq(h.a.playerUnavailable('p1'), true, 'unavailable'); eq(h.a.run.teamLives, 3, 'disconnect costs no life');
  assert(Object.values(h.a.run.economy.drops).some(d => d.itemId === 'mi_quang'), 'meal recoverable', h.a.run.economy.drops);
  eq(h.a.playerUnavailable('p1'), false, 'second disconnect is a no-op');
  const r = h.send('p1', 'shop_buy', { shopId: 'shop_drinks', itemId: 'bottled_water', qty: 1 }); assert(!r.accepted, 'departed actor refused', r);
});
suite.case('A15', 'Party bound 1..8 enforced', { ...opts, severity: 'medium' }, async () => {
  const make = n => Array.from({ length: n }, (_, i) => `p${i}`);
  await auth({ players: make(1) }); await auth({ players: make(8) });
  let threw = false; try { await auth({ players: make(9) }); } catch { threw = true; } assert(threw, '9 refused');
});
suite.case('A16', 'Guest snapshot restore refuses stale or impossible state', { ...opts, severity: 'medium' }, async () => {
  const h = await auth(); h.tick(); const snap = h.a.snapshot();
  h.penalty('r1', 'p1');
  assert(!h.a.restore({ ...snap, revision: 0 }), 'older revision refused');
  assert(!h.a.restore({ ...h.a.snapshot(), teamLives: 4 }), 'impossible lives refused');
  assert(!h.a.restore({ ...h.a.snapshot(), roundId: 'round-other' }), 'foreign round refused');
});
suite.case('A17', 'Whole solo round on GameAuthority: from zero cash to a won round', { ...opts, requires: [...opts.requires, 'street'], severity: 'critical', fixture: `${FIXTURE_LABEL}; ${PERMISSIVE_WORLD}; teleporting bot, no ghost AI; logic reachability only, not balance` }, async () => {
  const h = await auth({ players: ['solo'] }), a = h.a, wallet = () => a.run.economy.wallets.solo;
  const sell = () => {
    const t = h.anchors.tourists.find(x => { const e = a.run.economy.tourists[x.id]; return e.availableAt <= a.now && !e.offer; });
    if (!t || !h.meet('solo', t.id)) return false;
    return h.send('solo', 'offer_water', { touristId: t.id, price: 9000 }).accepted;
  };
  const earn = goal => { let guard = 0; while (wallet() < goal) {
    assert(++guard < 3000, 'cash flow stalled', wallet());
    const site = h.anchors.cashSites.find(s => a.run.economy.cashSites[s.id].available);
    if (site) { h.move('solo', site); h.tick(); const r = h.send('solo', 'cash_pickup', { cashSiteId: site.id }); assert(r.accepted, 'pickup', r.reason); continue; }
    if (wallet() >= 5000) { const s = h.anchors.shops.find(x => x.kind === 'drinks'); h.move('solo', s); h.tick(); if (h.send('solo', 'shop_buy', { shopId: s.id, itemId: 'bottled_water', qty: 1 }).accepted && sell()) continue; }
    h.wait(3000);
  } };
  const buy = itemId => {
    const shop = h.anchors.shops.find(s => s.kind !== 'vendor' && a.run.economy.shops[s.id]?.stock[itemId] > 0); assert(shop, `stock for ${itemId}`);
    earn(a.run.economy.catalog.items[itemId].price); h.move('solo', shop); h.tick();
    const r = h.send('solo', 'shop_buy', { shopId: shop.id, itemId, qty: 1 }); assert(r.accepted, `buy ${itemId}`, r.reason);
  };
  const kitchen = h.anchors.kitchenSites[0], altar = h.anchors.altar;
  const act = (at, kind, payload) => { h.move('solo', at); h.tick(); const r = h.send('solo', kind, payload); assert(r.accepted, `${kind}`, r.reason); };
  const place = (item, kind, payload, at) => { buy(item); act(at, kind, payload ?? { itemId: item }); };
  place('stove_frame', 'place_stove', { siteId: kitchen.id }, kitchen); place('pot', 'place_pot', {}, kitchen); place('firewood', 'add_fuel', undefined, kitchen);
  buy('lighter'); act(kitchen, 'light_stove', {});
  for (const i of ['bottled_water', 'pork', 'shrimp', 'seasoning']) place(i, 'add_ingredient', undefined, kitchen);
  act(kitchen, 'cook_start', {}); h.wait(a.run.ritual.recipe.stockMs + 500);
  for (const i of ['rice_noodles', 'herbs', 'peanuts', 'sesame_cracker']) place(i, 'add_ingredient', undefined, kitchen);
  act(kitchen, 'cook_start', {}); h.wait(a.run.ritual.recipe.assemblyMs + 500);
  buy('bowl_set'); act(kitchen, 'serve', {});
  buy('altar_table'); act(altar, 'place_altar', { itemId: 'altar_table' });
  for (const i of ['incense', 'candles', 'flowers', 'offering_plate']) place(i, 'place_altar', { itemId: i }, altar);
  act(altar, 'place_offering', { itemId: 'mi_quang' });
  earn(a.run.economy.catalog.items.banh_bao.price);
  const ahead = h.anchors.vendorRoute[1]; let v, guard = 0;
  do { h.tick(1); a.setPose('solo', { x: ahead.x, z: ahead.z }); v = a.snapshot().street.vendor; assert(++guard < 2400, 'rider never stopped', v); } while (v.state !== 'stopped');
  a.setPose('solo', { x: v.x, z: v.z }); h.tick(1);
  const sale = h.send('solo', 'vendor_buy', { shopId: h.street.VENDOR_ID, itemId: 'banh_bao', qty: 1 }); assert(sale.accepted, 'vendor_buy', sale.reason);
  act(altar, 'place_offering', { itemId: 'banh_bao' });
  h.tick(2); h.move('solo', altar, true); h.tick(1);
  const start = h.send('solo', 'ritual_start'); assert(start.accepted, 'ritual_start', start.reason);
  for (let i = 0; i < 32 && a.run.phase !== 'won'; i++) { h.move('solo', altar, true); a.tick(.25); }
  eq(a.run.phase, 'won', 'solo reaches won'); eq(a.run.teamLives, 3, 'no life spent'); eq(a.endCount, 1, 'one end');
  return { detail: `won at ${(a.now / 60000).toFixed(1)} game-min (teleport lower bound, no ghost)`, metrics: { minutes: a.now / 60000 } };
});
suite.case('A18', 'Real map under the production city queries: rider drives and convoy can fire', { requires: ['game', 'economy', 'ritual', 'street', 'city'], evidence: 'cpu-real-map-data', severity: 'critical', fixture: 'S01 real anchors + createMiquangWorldQueries(level), as used by Game; single idle player on the convoy route' }, async () => {
  const city = await realCity(), { createMiquangWorldQueries } = await load('city', 'src/miquang/city/queries.js');
  const route = city.anchors.convoyRoutes[0], stand = route[Math.floor(route.length * .5)];
  const h = await auth({ players: ['p1'], anchors: city.anchors, world: createMiquangWorldQueries(city.level) });
  const a = h.a; a.run.players.p1.protectedUntil = 1e12; // QA: survive every wave, we only observe scheduling
  let maxSpeed = 0, moved = 0, last = null, waves = 0, escapes = 0;
  const world = a.worldAuthority; for (let i = 0; i < 24; i++) if (world.escapeFor(route[Math.floor(route.length * i / 24)], route)) escapes++;
  for (let i = 0; i < 4 * 300; i++) { a.setPose('p1', { x: stand.x, z: stand.z }); assert(a.tick(.25), 'tick'); const s = a.snapshot().street; maxSpeed = Math.max(maxSpeed, s.vendor.speed); if (last) moved += Math.hypot(s.vendor.x - last.x, s.vendor.z - last.z); last = s.vendor; if (s.convoy.state !== 'idle' && s.convoy.serial > waves) waves = s.convoy.serial; }
  const rejected = a.notifications.filter(n => n.kind === 'street_tick_rejected').length;
  const metrics = { vendorDistanceM: Math.round(moved), maxSpeed: +maxSpeed.toFixed(2), convoyWavesIn300s: waves, escapeForHitsOf24RoutePoints: escapes, rejected };
  const fail = (msg) => { const e = new Error(`${msg} | actual: ${JSON.stringify(metrics)}`); e.qaAssert = true; e.metrics = metrics; throw e; };
  if (moved < 50) fail('rider does not drive under real collision');
  if (waves < 1) fail('no convoy wave in 5 min with a player on the route under the production world queries');
  return { detail: JSON.stringify(metrics), metrics };
});
suite.case('A19', 'Real owner snapshots satisfy S02 section validators', { ...opts, requires: [...opts.requires, 'street'], severity: 'high', fixture: `${FIXTURE_LABEL}; ${PERMISSIVE_WORLD}` }, async () => {
  const { createSectionValidators } = await load('game', 'src/miquang/gameplay/validation.js');
  const h = await auth({ players: ['p1', 'p2'] }); h.fund('p1', 5000); h.give('p1', 'pork', 1); h.tick(4);
  const snapshot = h.a.snapshot(), v = createSectionValidators({ anchors: h.anchors, playerIds: ['p1', 'p2'], streetVersion: h.street.STREET_VERSION });
  const failing = ['economy', 'ritual', 'street'].filter(k => v[k](snapshot[k], snapshot) !== true);
  assert(!failing.length, 'owner snapshots rejected by validators', failing);
});
suite.case('A20', 'Measured refusal rate: eight players acting with 150 ms-old economy revisions', { ...opts, requires: [...opts.requires, 'street'], severity: 'high', fixture: `${FIXTURE_LABEL}; ${PERMISSIVE_WORLD}; scripted clients, simulated latency, not a network test` }, async () => {
  const players = Array.from({ length: 8 }, (_, i) => `p${i}`), h = await auth({ players }), a = h.a, shops = h.anchors.shops.filter(s => s.kind === 'drinks');
  players.forEach((p, i) => { h.fund(p, 5000000); h.move(p, shops[i % shops.length]); });
  let seed = 7; const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const dt = .05, delayTicks = 3, history = []; let sent = 0, stale = 0, other = 0; const reasons = {};
  for (let i = 0; i < 60 / dt; i++) {
    history.push(a.run.economy.revision); assert(a.tick(dt), 'tick');
    const projected = history[Math.max(0, history.length - delayTicks)];
    players.forEach((p, n) => { h.move(p, shops[n % shops.length]); if (r() < .5 * dt) { sent++; const out = a.action(p, { ...h.envelope('shop_buy', { shopId: shops[n % shops.length].id, itemId: 'bottled_water', qty: 1 }), expectedRevision: projected }); if (!out.accepted) { reasons[out.reason] = (reasons[out.reason] || 0) + 1; out.reason === 'stale_revision' ? stale++ : other++; } } });
  }
  const pct = sent ? +(100 * stale / sent).toFixed(1) : 0, metrics = { sent, stale, other, reasons, stalePct: pct, ratePerPlayerPerSec: .5, projectionAgeMs: 150 };
  return { status: 'NOTE', detail: `${pct}% of intents refused as stale_revision (${stale}/${sent}); other refusals ${JSON.stringify(reasons)}. Each refusal needs a new actionId and retry, so it is latency-felt rather than lost money.`, metrics };
});
suite.case('L01', 'No legacy egg/naming/soul/Cô Ba content in player-facing data', { requires: ['ritual', 'economy', 'street'], severity: 'high', fixture: 'Reads exported player-facing strings and live objective output, not source text' }, async () => {
  const banned = /trứng|\begg\b|sổ tên|đọc tên|namebook|cô[ -]hồn|linh hồn|\bsoul\b|cô ba|night\s?1|đêm 1\b/i;
  const R = await load('ritual'), E = await load('economy'), S = await load('street'), U = await load('economy', 'src/miquang/economy/ui.js');
  const anchors = fixtureAnchors(), objectives = R.getObjectives(R.createRitual({ seed: 1, anchors }));
  const texts = { objectives, catalog: E.DEFAULT_CATALOG, reasons: U.REASON_TEXT, priceHelp: U.PRICE_HELP, street: S.STREET_COPY };
  const hits = []; const walk = (v, path) => { if (typeof v === 'string') { if (banned.test(v)) hits.push(`${path}: ${v}`); } else if (v && typeof v === 'object') for (const [k, c] of Object.entries(v)) walk(c, `${path}.${k}`); };
  walk(texts, 'copy'); assert(!hits.length, 'legacy content present', hits);
  assert(!E.DEFAULT_CATALOG.items.egg && !Object.keys(E.DEFAULT_CATALOG.items).some(k => /egg|name|soul/.test(k)), 'no legacy item ids');
});

// The valid fixture follows the source contract; incompatible packets still fail closed.
suite.case('A21', 'Authority refuses incompatible versions without consuming an action or changing state', { ...opts, severity: 'critical' }, async () => {
  const h = await auth(); h.fund('p1', 100000); h.move('p1', h.anchors.shops.find(s => s.id === 'shop_drinks')); h.tick();
  const valid = h.envelope('shop_buy', { shopId: 'shop_drinks', itemId: 'bottled_water', qty: 1 });
  const before = clone(h.a.snapshot());
  for (const version of ['cnd-mi-quang-1', 'qa-unsupported-version', undefined]) {
    assert(version !== valid.version, 'negative version must differ from current contract');
    const action = { ...valid, version }; if (version === undefined) delete action.version;
    const r = h.a.action('p1', action);
    eq(r.reason, 'incompatible_version', 'incompatible version refused at authority boundary');
    eq(h.a.snapshot(), before, 'rejected version leaves state intact');
  }
  assert(h.a.action('p1', valid).accepted, 'valid retry with same actionId commits');
  eq(h.a.action('p1', valid).reason, 'action_replayed', 'valid action is still deduplicated');
});
