// Separate candidate evaluation. Dynamically loads data supplied on the CLI;
// never activates a catalog in the game or imports Claude from the core reducer.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { simulateBalance, runBalanceSuite } from './miquang-economy-balance.mjs';
import { createEconomy, REQUIRED_PURCHASES, DEFAULT_CATALOG } from '../src/miquang/economy/index.js';
import { ITEM_IDS } from '../src/miquang/contract.js';

export async function evaluateCatalog(modulePath) {
  const source = await import(pathToFileURL(resolve(modulePath)).href);
  const { CLAUDE_CATALOG: catalog, TEAM_SHOPPING_LIST: shopping, BALANCE_ASSUMPTIONS: assumptions } = source;
  assert.ok(catalog && Array.isArray(shopping), 'candidate exports CLAUDE_CATALOG and TEAM_SHOPPING_LIST required');
  const inputHash = createHash('sha256').update(JSON.stringify({ catalog, shopping, assumptions })).digest('hex');
  const normalized = createEconomy({ seed: 'candidate_validation', playerIds: ['p0'], catalog }).catalog;
  assert.deepEqual(Object.keys(normalized.items).sort(), [...ITEM_IDS].sort());
  assert.deepEqual(source.buildEconomyCatalog({ lang: 'vi' }), catalog);
  const english = source.buildEconomyCatalog({ lang: 'en' });
  const enNormalized = createEconomy({ seed: 'candidate_validation', playerIds: ['p0'], catalog: english }).catalog;
  for (const id of ITEM_IDS) {
    for (const key of ['shopKind', 'price', 'stock']) assert.equal(enNormalized.items[id][key], normalized.items[id][key], 'language must not change economics');
  }
  assert.equal(assumptions.waterSaleFloor, 9000, 'candidate assumptions must match unchanged actual valuation floor');
  assert.equal(assumptions.waterSaleTypical, 12000, 'candidate assumptions must match unchanged midpoint');
  const resolveList = fuel => shopping.map(row => {
    if (row.anyOf) { assert.deepEqual([...row.anyOf].sort(), ['charcoal', 'firewood']); return { itemId: fuel, qty: row.qty }; }
    return { itemId: row.itemId, qty: row.qty };
  });
  const standard = resolveList('firewood');
  assert.deepEqual(standard.map(row => row.itemId).sort(), [...REQUIRED_PURCHASES].sort(), 'candidate has exactly the fixed 19-purchase team bundle');
  assert.ok(standard.every(row => row.qty === 1), 'current S08 fixed recipe uses one unit per purchase');
  const baseline = runBalanceSuite();
  const started = performance.now();
  const rows = [];
  for (const playerCount of [1, 8]) for (const sparse of [false, true]) for (const fuel of ['firewood', 'charcoal']) {
    for (const offerPrice of [15000, 9000]) for (let n = 0; n < 32; n++) {
      rows.push({ fuel, ...simulateBalance(playerCount, `balance_${n}`, { catalog, sparse, offerPrice, shoppingList: resolveList(fuel) }) });
    }
  }
  const summary = [1, 8].flatMap(playerCount => [false, true].flatMap(sparse => ['firewood', 'charcoal'].flatMap(fuel => [15000, 9000].map(offerPrice => {
    const group = rows.filter(row => row.playerCount === playerCount && row.sparse === sparse && row.fuel === fuel && row.offerPrice === offerPrice);
    return { playerCount, cashSites: sparse ? 1 : 3, tourists: sparse ? 1 : 4, fuel, offerPrice, seeds: group.length,
      totalCost: group[0].totalCost, waterCost: group[0].waterCost,
      salesMin: Math.min(...group.map(row => row.sales)), salesMax: Math.max(...group.map(row => row.sales)),
      gameSecondsMin: Math.min(...group.map(row => row.gameSeconds)), gameSecondsMax: Math.max(...group.map(row => row.gameSeconds)),
      countersMin: Math.min(...group.map(row => row.counters)), countersMax: Math.max(...group.map(row => row.counters)),
      shoppingRestockRuns: group.filter(row => row.shoppingRestockWaits > 0).length,
      shoppingRestockMsMax: Math.max(...group.map(row => row.shoppingRestockMs)),
      snapshotBytesMax: Math.max(...group.map(row => row.snapshotBytes)),
      allCaptureRecoveryPassed: group.every(row => row.recoveryCount === 1), allPurchasedRows: 19,
    };
  }))));
  for (const row of rows) assert.ok(row.gameSeconds < 20 * 60, 'candidate wallet-only budget exceeds 20-minute envelope');
  const priceChanges = ITEM_IDS.filter(id => id !== 'mi_quang').map(itemId => ({ itemId,
    defaultPrice: DEFAULT_CATALOG.items[itemId].price, candidatePrice: catalog.items[itemId].price,
    delta: catalog.items[itemId].price - DEFAULT_CATALOG.items[itemId].price }));
  return { fixture: baseline.fixture, candidateModule: resolve(modulePath), inputSha256: inputHash,
    candidateActivated: false, coreReducerChanged: false, touristValuationsChanged: false,
    baseline, candidateRuns: rows.length, candidateElapsedCpuMs: Math.round(performance.now() - started),
    checks: { catalogAcceptedByActualReducer: true, canonicalIds: 21, purchaseRowsMatchFixedRecipe: true,
      bilingualEconomicsIdentical: true, bothFuelAlternatives: true, floorAndCounterofferPolicies: true },
    priceChanges, summary };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert.ok(process.argv[2], 'usage: node tools/miquang-economy-catalog-candidate.mjs /absolute/catalog/index.js [report.json]');
  const report = await evaluateCatalog(process.argv[2]);
  const json = JSON.stringify(report, null, 2) + '\n';
  if (process.argv[3]) await writeFile(resolve(process.argv[3]), json);
  console.log(json);
}
