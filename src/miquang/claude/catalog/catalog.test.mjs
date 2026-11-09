// node --test src/miquang/claude/catalog/catalog.test.mjs
// Each mutation breaks one real rule and must produce its specific error code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEM_IDS } from '../../contract.js';
import { CATALOG_BUNDLE, buildEconomyCatalog, formatLine, pickLine, validateCatalogBundle, assertValidCatalogBundle } from './index.js';

const fresh = () => JSON.parse(JSON.stringify(CATALOG_BUNDLE));
const codes = bundle => validateCatalogBundle(bundle).errors.map(e => e.code);
const breaks = (name, code, mutate) => test(`rejects: ${name}`, () => {
  const bundle = fresh();
  mutate(bundle);
  const found = codes(bundle);
  assert.ok(found.includes(code), `expected ${code}, got [${found.join(', ') || 'no errors'}]`);
});

test('shipped bundle is valid', () => {
  const result = validateCatalogBundle(CATALOG_BUNDLE);
  assert.deepEqual(result.errors, []);
  assert.equal(result.ok, true);
  assert.doesNotThrow(() => assertValidCatalogBundle(CATALOG_BUNDLE));
});

test('team recipe budget is stated and within its limit', () => {
  const { summary } = validateCatalogBundle(CATALOG_BUNDLE);
  assert.equal(summary.teamRecipeCost, 115000);
  assert.equal(summary.waterSalesAtFloor, 23);
  assert.equal(summary.waterSalesTypical, 15);
  assert.ok(summary.waterSalesAtFloor <= summary.maxWaterSalesForTeamRecipe);
});

test('catalog keys are exactly the contract item IDs', () => {
  assert.deepEqual(Object.keys(CATALOG_BUNDLE.catalog.items).sort(), [...ITEM_IDS].sort());
});

test('english catalog keeps numbers and changes only labels', () => {
  const [vi, en] = [buildEconomyCatalog({ lang: 'vi' }), buildEconomyCatalog({ lang: 'en' })];
  for (const id of ITEM_IDS) {
    assert.equal(vi.items[id].price, en.items[id].price);
    assert.equal(vi.items[id].stock, en.items[id].stock);
  }
  assert.equal(en.items.pork.label, 'Pork');
  assert.throws(() => buildEconomyCatalog({ lang: 'fr' }), TypeError);
});

test('quail egg stays documentation only', () => {
  assert.equal(ITEM_IDS.some(id => /egg|trung/.test(id)), false);
  const [variant] = CATALOG_BUNDLE.recipeDetail.optionalVariants;
  assert.equal(variant.itemId, null);
  assert.equal(variant.gameplay, 'none');
});

test('every real-dish claim rests on a page that was actually read', () => {
  for (const info of Object.values(CATALOG_BUNDLE.itemInfo)) {
    for (const entry of info.provenance.filter(e => e.type === 'real-dish')) {
      for (const id of entry.sourceIds) assert.equal(CATALOG_BUNDLE.sources[id].status, 'read', id);
    }
  }
  assert.equal(CATALOG_BUNDLE.sources.visitquangnam_unverified.status, 'blocked');
});

test('formatLine groups numbers by language and survives missing vars', () => {
  const line = { vi: 'Giá {price}đ', en: 'Price {price}đ' };
  assert.equal(formatLine(line, { lang: 'vi', vars: { price: 12000 } }), 'Giá 12.000đ');
  assert.equal(formatLine(line, { lang: 'en', vars: { price: 12000 } }), 'Price 12,000đ');
  assert.equal(formatLine(line, { lang: 'vi' }), 'Giá đ');
  assert.equal(formatLine({ vi: 'Chỉ tiếng Việt' }, { lang: 'en' }), 'Chỉ tiếng Việt');
  assert.throws(() => formatLine(null), TypeError);
});

test('pickLine is deterministic and wraps negative indices', () => {
  const variants = ['a', 'b', 'c'];
  assert.equal(pickLine(variants, 4), 'b');
  assert.equal(pickLine(variants, -1), 'c');
  assert.equal(pickLine(variants, Number.NaN), 'a');
  assert.throws(() => pickLine([], 0), TypeError);
});

test('non-object bundle fails cleanly', () => {
  assert.deepEqual(codes(null), ['BUNDLE_SHAPE']);
  assert.throws(() => assertValidCatalogBundle({}), /Invalid C1 catalog bundle/);
});

// IDs and shape
breaks('unknown catalog item', 'ITEM_UNKNOWN', b => { b.catalog.items.trung_rong = { label: 'x', shopKind: 'drinks', price: 1, stock: 1 }; });
breaks('missing catalog item', 'ITEM_MISSING', b => { delete b.catalog.items.pork; });
breaks('missing item info', 'INFO_MISSING', b => { delete b.itemInfo.flowers; });
breaks('unknown item info', 'ITEM_UNKNOWN', b => { b.itemInfo.quail_egg = b.itemInfo.pork; });
// Labels and copy
breaks('blank VI label', 'LABEL_EMPTY', b => { b.itemInfo.pork.label.vi = '  '; });
breaks('blank EN description', 'LABEL_EMPTY', b => { b.itemInfo.pot.description.en = ''; });
breaks('catalog label too long', 'LABEL_EMPTY', b => { b.catalog.items.pot.label = 'x'.repeat(101); });
breaks('missing EN dialogue', 'LINE_EMPTY', b => { b.tourist.accept[0].en = ''; });
breaks('placeholder only in one language', 'LINE_PLACEHOLDER_MISMATCH', b => { b.tourist.counter[0].en = 'No deal.'; });
breaks('undeclared placeholder', 'LINE_PLACEHOLDER_UNKNOWN', b => { b.kitchen.serve = { vi: 'Xong {secret}', en: 'Done {secret}' }; });
breaks('retired egg content in copy', 'BANNED_TERM', b => { b.shopTypes.drinks.lines.greet[0].vi = 'Nhặt trứng đi con'; });
breaks('retired Co Ba content in copy', 'BANNED_TERM', b => { b.vendor.heard.vi = 'Cô Ba đang đến'; });
breaks('English old-quest word in copy', 'BANNED_TERM', b => { b.altarLines.won.en = 'The souls are named.'; });
// Prices and stock
breaks('fractional price', 'PRICE_INVALID', b => { b.catalog.items.pork.price = 1200.5; });
breaks('zero price', 'PRICE_INVALID', b => { b.catalog.items.pot.price = 0; });
breaks('price above the bound', 'PRICE_INVALID', b => { b.catalog.items.pot.price = 2_000_000; });
breaks('stock above a stack', 'STOCK_INVALID', b => { b.catalog.items.herbs.stock = 21; });
breaks('unknown shop kind', 'SHOPKIND_UNKNOWN', b => { b.catalog.items.herbs.shopKind = 'market'; });
breaks('cooked meal is for sale', 'COOKED_PURCHASABLE', b => { b.catalog.items.mi_quang = { label: 'x', shopKind: 'vendor', price: 1, stock: 1 }; });
breaks('water sold outside drinks', 'WATER_SHOPKIND', b => { b.catalog.items.bottled_water.shopKind = 'ingredients'; });
breaks('water above the ceiling', 'WATER_PRICE_CEILING', b => { b.catalog.items.bottled_water.price = 7001; });
breaks('water with no margin', 'WATER_NO_MARGIN', b => { b.balance.waterSaleFloor = 4000; });
breaks('bun sold at a normal shop', 'VENDOR_SHOPKIND', b => { b.catalog.items.banh_bao.shopKind = 'ingredients'; });
// Recipe
breaks('recipe order changed', 'RECIPE_MISMATCH', b => { b.recipe.stock.reverse(); });
breaks('recipe unknown item', 'RECIPE_UNKNOWN_ITEM', b => { b.recipe.garnish[0] = 'quail_egg'; });
breaks('duration too short', 'RECIPE_DURATION', b => { b.recipe.stockMs = 10; });
breaks('duration not an integer', 'RECIPE_DURATION', b => { b.recipe.ritualMs = 1500.5; });
breaks('soup-style serving', 'RECIPE_STYLE', b => { b.recipeDetail.servingStyle = 'full-soup'; });
breaks('stage drops an ingredient', 'RECIPE_STAGE_MISSING', b => { b.recipeDetail.stages[2].items = ['rice_noodles']; });
breaks('egg variant gains an item', 'VARIANT_HAS_ITEM', b => { b.recipeDetail.optionalVariants[0].itemId = 'pork'; });
breaks('egg variant gains gameplay', 'VARIANT_HAS_GAMEPLAY', b => { b.recipeDetail.optionalVariants[0].gameplay = 'quest'; });
// Provenance
breaks('item without provenance', 'PROVENANCE_EMPTY', b => { b.itemInfo.pork.provenance = []; });
breaks('claim with no source IDs', 'PROVENANCE_EMPTY', b => { b.itemInfo.pork.provenance[0].sourceIds = []; });
breaks('unknown source', 'PROVENANCE_UNKNOWN_SOURCE', b => { b.itemInfo.pork.provenance[0].sourceIds = ['made_up']; });
breaks('citing the 403 page', 'PROVENANCE_BLOCKED_SOURCE', b => { b.itemInfo.herbs.provenance[0].sourceIds = ['visitquangnam_unverified']; });
breaks('fictional altar cited to an external article', 'PROVENANCE_KIND', b => { b.itemInfo.altar_table.provenance[0].sourceIds = ['michelin_2024']; });
breaks('real-dish claim cited to the brief', 'PROVENANCE_KIND', b => { b.itemInfo.shrimp.provenance[0].sourceIds = ['project_brief']; });
breaks('bad source date', 'SOURCE_DATE', b => { b.sources.michelin_2024.published = '30/06/2024'; });
// Progression
breaks('required ingredient unbuyable', 'NOT_PURCHASABLE', b => { b.catalog.items.shrimp.shopKind = null; });
breaks('no usable fuel', 'NOT_PURCHASABLE', b => { b.catalog.items.firewood.stock = 0; b.catalog.items.charcoal.stock = 0; });
breaks('item missing from the shopping list', 'SHOPPING_COVERAGE', b => { b.shoppingList = b.shoppingList.filter(row => row.itemId !== 'candles'); });
breaks('item duplicated in the shopping list', 'SHOPPING_COVERAGE', b => { b.shoppingList.push({ itemId: 'pork', qty: 1 }); });
breaks('budget too expensive', 'BUDGET_EXCEEDED', b => { b.catalog.items.altar_table.price = 90000; });
breaks('shop kind sells nothing', 'SHOP_EMPTY', b => { b.catalog.items.banh_bao.shopKind = 'altar'; });
breaks('shop definition missing', 'SHOP_MISSING', b => { delete b.shopTypes.altar; });
breaks('shop line missing', 'SHOP_LINE_MISSING', b => { delete b.shopTypes.kitchen.lines.noCash; });
// Shared lives and fiction
breaks('warning does not say the team pays', 'SHARED_LIFE_WORDING', b => { b.tourist.riskyWarning = { vi: 'Bạn sẽ mất 1 mạng.', en: 'You will lose 1 life.' }; });
breaks('life-loss line loses team wording', 'SHARED_LIFE_WORDING', b => { b.lives.lostLife.en = '1 life lost.'; });
breaks('per-player life wording', 'PER_PLAYER_LIFE_WORDING', b => { b.lives.gameOver.en = 'The team ran out, and so did your lives.'; });
breaks('missing tourist line', 'TOURIST_LINE_MISSING', b => { delete b.tourist.outrageous; });
breaks('no vendor call', 'VENDOR_CALL_MISSING', b => { b.vendorCalls = []; });
breaks('vendor call does not name the bun', 'VENDOR_CALL_MISSING', b => { b.vendorCalls = [{ vi: 'Mua đi', en: 'Buy' }]; });
breaks('fiction notice claims a real ritual', 'FICTION_NOTICE', b => { b.fictionNotice = { vi: 'Đây là nghi lễ có thật.', en: 'This is a real ritual.' }; });
