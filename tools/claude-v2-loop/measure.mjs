// Writes the C5 numbers used in docs/miquang-v2/claude-v2-loop/C5-REPORT.md.
// CPU reducer simulation on the real map. Usage: node tools/claude-v2-loop/measure.mjs
import { writeFile } from 'node:fs/promises';
import { routeGeometry, routePose } from '../../src/miquang/street/routes.js';
import { Bot, DT, LABEL, ROOT, SPRINT, WALK, createRound, dist, realLevel, route, runBots, sprintCycleSpeed } from './harness.mjs';
import { FUEL_ROUTES, buildPartyPlan, soloChain } from './scripts.mjs';

const seed = 31415, round = createRound({ seed, players: 1 }), { entry, anchors, fuelSites } = round;
const spot = a => a.approach ?? a;
const points = { spawn: entry.level.spawn };
for (const s of anchors.shops) if (s.approach) points[s.id] = s.approach;
for (const c of anchors.cashSites) points[c.id] = { x: c.x, z: c.z };
for (const t of anchors.tourists) points[t.id] = { x: t.x, z: t.z };
for (const k of anchors.kitchenSites) points[k.id] = { x: k.x, z: k.z };
points.altar = anchors.altar.approach;
for (const f of fuelSites) points[f.id] = f.approach;
const geo = routeGeometry(anchors.vendorRoute);
const stage = routePose(geo, geo.crossings.filter(s => s > 8 && s < geo.length - 8).map(s => ({ s, p: routePose(geo, s, 1) })).sort((a, b) => dist(a.p, points.altar) - dist(b.p, points.altar))[0].s, 1);
points['vendor-stage-west'] = { x: stage.x, z: stage.z };

const keys = Object.keys(points), sprintRate = sprintCycleSpeed();
const matrix = {};
const measure = (a, b) => {
  const found = route(entry, points[a], points[b]);
  return found ? { metres: +found.length.toFixed(1), straight: +dist(points[a], points[b]).toFixed(1), detour: +(found.length / Math.max(1, dist(points[a], points[b]))).toFixed(2), walkSeconds: +(found.length / WALK).toFixed(1), sprintCycleSeconds: +(found.length / sprintRate).toFixed(1) } : null;
};
let unreachable = 0;
for (const a of keys) for (const b of keys) { if (a >= b) continue; const m = measure(a, b); if (!m) unreachable++; matrix[`${a} | ${b}`] = m; }
const leg = (a, b) => matrix[`${a < b ? a : b} | ${a < b ? b : a}`];
const named = (name, stops) => { const legs = stops.slice(1).map((s, i) => ({ from: stops[i], to: s, ...leg(stops[i], s) })); return { name, stops, metres: +legs.reduce((a, l) => a + l.metres, 0).toFixed(1), walkMinutes: +(legs.reduce((a, l) => a + l.walkSeconds, 0) / 60).toFixed(2), legs }; };

const west = { spawn: 'spawn', cash: 'cash-0-0', water: 'water-bach-dang', ing: 'ingredients-tran-phu', cook: 'cookware-west', altarShop: 'altar-supplies-west', kitchen: 'kitchen-0', altar: 'altar' };
const itineraries = [
  named('Solo west, scripted order (altar goods first, two ingredient trips)', [west.spawn, west.cash, west.water, west.altarShop, west.altar, west.cook, west.kitchen, west.ing, west.kitchen, west.ing, west.kitchen, west.altar, 'vendor-stage-west', west.altar]),
  named('Solo west, world firewood detour instead of buying fuel', [west.spawn, west.cash, west.water, west.altarShop, west.altar, west.cook, 'fuel:firewood:west', west.kitchen, west.ing, west.kitchen, west.ing, west.kitchen, west.altar, 'vendor-stage-west', west.altar]),
  named('Altar supply run from kitchen', [west.kitchen, west.altarShop, west.altar]),
  named('Ingredient round trip from kitchen', [west.kitchen, west.ing, west.kitchen]),
  named('Cookware to kitchen', [west.cook, west.kitchen]),
  named('Cross-river kitchen-1 to altar', ['kitchen-1', 'altar']),
  named('East shopping then west altar', ['spawn', 'water-east', 'cash-1-0']),
];

// Vendor timing on the real route, nobody interfering.
function vendorProfile() {
  const r = createRound({ seed, players: 1, roundId: 'c5-vendor-profile' }), g = r.g, passes = [], windows = [];
  let inside = false, enteredAt = 0, signalStart = null;
  for (let i = 0; i < 12000 && !g.terminal; i++) {
    g.tick(DT);
    const v = g.snapshot().street.vendor, d = dist(v, stage);
    if (d < 12 && !inside) { inside = true; enteredAt = g.now / 1000; passes.push(+enteredAt.toFixed(1)); }
    if (d > 30) inside = false;
    const signal = v.state === 'driving' && v.speed <= 4.5 && v.crossing;
    if (signal && signalStart === null) signalStart = g.now / 1000;
    if (!signal && signalStart !== null) { windows.push(+(g.now / 1000 - signalStart).toFixed(1)); signalStart = null; }
  }
  const gaps = passes.slice(1).map((p, i) => +(p - passes[i]).toFixed(1));
  return { routeLengthMetres: +geo.length.toFixed(1), crossings: geo.crossings.length, passesNearWestStage: passes, gapSeconds: gaps, signalWindowsSeconds: windows.slice(0, 40), meanSignalWindow: +(windows.reduce((a, b) => a + b, 0) / Math.max(1, windows.length)).toFixed(2) };
}

const timeline = bots => bots.flatMap(b => b.log.filter(l => ['budget', 'funded', 'kit_ready', 'altar_built', 'stove_lit', 'stock_cooking', 'garnish_cooking', 'meal_served', 'bun_bought', 'vendor_stopped', 'win_terminal', 'waited_for_restock', 'convoy_dodge'].includes(l.event)).map(l => ({ at: l.at, actor: l.actor, event: l.event, ...(l.need ? { need: l.need } : {}), ...(l.waitedSeconds ? { waitedSeconds: +l.waitedSeconds.toFixed(1) } : {}) }))).sort((a, b) => a.at - b.at);
function run(players, options = {}) {
  const r = createRound({ seed: options.seed ?? seed, players, roundId: options.roundId ?? `c5-measure-${players}-${options.seed ?? seed}-${options.fuelRoute ?? 'party'}` });
  const bots = r.playerIds.map(id => new Bot(r, id, { speed: options.speed ?? WALK }));
  const scripts = players === 1 ? [soloChain(bots[0], { fuelRoute: options.fuelRoute ?? 'buy-firewood' })] : buildPartyPlan(r, bots).scripts;
  const result = runBots(r, scripts);
  return { players, seed: options.seed ?? seed, fuelRoute: options.fuelRoute, speed: options.speed ?? WALK, phase: result.phase, seconds: +result.seconds.toFixed(1), lives: r.g.run.teamLives, endCount: r.g.endCount, sold: r.ledger.sold, spent: r.ledger.out, bought: r.ledger.bought, rejections: r.rejections, walked: bots.map(b => Math.round(b.walked)), timeline: timeline(bots) };
}

const solo = Object.keys(FUEL_ROUTES).map(fuelRoute => run(1, { fuelRoute }));
const soloSprint = run(1, { fuelRoute: 'buy-firewood', speed: sprintRate });
const seeds = [7, 48271, 2552276197, 2965222949, 2710392082, 1, 2, 3].map(s => { const x = run(1, { seed: s >>> 0 }); return { seed: s >>> 0, seconds: x.seconds, funded: x.timeline.find(t => t.event === 'funded')?.at, walked: x.walked[0], phase: x.phase, waitedForRestock: x.timeline.filter(t => t.event === 'waited_for_restock').length }; });
const party = [2, 4, 8].map(n => run(n));
const out = { label: LABEL, seed, speeds: { walk: WALK, sprint: SPRINT, sprintCycleMean: +sprintRate.toFixed(3) }, unreachable, matrixSize: Object.keys(matrix).length, itineraries, vendor: vendorProfile(), solo, soloSprintCycle: soloSprint, seeds, party, matrix };
await writeFile(`${ROOT}docs/miquang-v2/claude-v2-loop/evidence.json`, `${JSON.stringify(out, null, 1)}\n`);
console.log(JSON.stringify({ unreachable, itineraries: itineraries.map(i => [i.name, i.metres, i.walkMinutes]), vendor: { ...out.vendor, passesNearWestStage: out.vendor.passesNearWestStage.slice(0, 8), signalWindowsSeconds: undefined }, solo: solo.map(s => [s.fuelRoute, s.seconds, s.phase, s.sold, s.spent, s.rejections]), soloSprint: [soloSprint.seconds, soloSprint.phase], seeds, party: party.map(p => [p.players, p.seconds, p.phase, p.lives, p.rejections, p.walked]) }, null, 1));
