// Pure validation for the C1 data bundle. No Three, DOM, network or side effects.
// Returns every problem rather than stopping at the first.

import { ITEM_IDS } from '../../contract.js';

const COOKED = 'mi_quang';
const WATER = 'bottled_water';
const FUELS = ['firewood', 'charcoal'];
const STOCK = ['bottled_water', 'pork', 'shrimp', 'seasoning'];
const GARNISH = ['rice_noodles', 'herbs', 'peanuts', 'sesame_cracker'];
const SHOP_KINDS = ['drinks', 'ingredients', 'kitchen', 'altar', 'vendor'];
const SHOP_LINE_KEYS = ['greet', 'bought', 'ghostNear', 'noCash', 'outOfStock', 'inventoryFull', 'tooFar'];
const TOURIST_KEYS = ['approach', 'offerPrompt', 'invalidPrice', 'noWater', 'accept', 'counter', 'counterAccepted', 'reject', 'walkAway', 'riskyWarning', 'outrageous'];
const PLACEHOLDERS = new Set(['price', 'counter', 'item', 'lives', 'max', 'seconds']);
const BANNED = /cô ba|cô hồn|trứng|\bquail\b|\beggs?\b|\bN1\b|đọc tên|sổ tên|\bsouls?\b/i;
const PER_PLAYER_LIFE = /mạng của (bạn|mày|con|cháu)|mỗi người.*mạng|\byour (own )?li(fe|ves)\b|\beach player\b.*\bli(fe|ves)\b/i;
const isRecord = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = v => typeof v === 'string' && v.trim().length > 0;
const isLine = v => isRecord(v) && ('vi' in v || 'en' in v);
const tokens = text => [...String(text).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();

/** Walk nested copy, calling visit(line, path) for each {vi,en} leaf. */
function eachLine(node, path, visit) {
  if (isLine(node)) return visit(node, path);
  if (Array.isArray(node)) return node.forEach((child, i) => eachLine(child, `${path}[${i}]`, visit));
  if (isRecord(node)) for (const [key, child] of Object.entries(node)) eachLine(child, `${path}.${key}`, visit);
}

function checkLine(line, path, add) {
  for (const lang of ['vi', 'en']) if (!isText(line[lang])) add('LINE_EMPTY', path, `${path} has no ${lang} text`);
  if (!isText(line.vi) || !isText(line.en)) return;
  const [vi, en] = [tokens(line.vi), tokens(line.en)];
  if (vi.join() !== en.join()) add('LINE_PLACEHOLDER_MISMATCH', path, `${path} placeholders differ: vi {${vi}} vs en {${en}}`);
  for (const t of new Set([...vi, ...en])) if (!PLACEHOLDERS.has(t)) add('LINE_PLACEHOLDER_UNKNOWN', path, `${path} uses unknown placeholder {${t}}`);
  for (const lang of ['vi', 'en']) {
    if (BANNED.test(line[lang])) add('BANNED_TERM', path, `${path} (${lang}) contains retired or out-of-scope content: "${line[lang]}"`);
    if (PER_PLAYER_LIFE.test(line[lang])) add('PER_PLAYER_LIFE_WORDING', path, `${path} (${lang}) implies per-player lives; lives are shared by the team`);
  }
}

function checkProvenance(list, path, sources, add) {
  if (!Array.isArray(list) || list.length === 0) return add('PROVENANCE_EMPTY', path, `${path} has no provenance`);
  list.forEach((entry, i) => {
    const at = `${path}[${i}]`;
    if (entry?.type !== 'real-dish' && entry?.type !== 'game-fiction') add('PROVENANCE_TYPE', at, `${at} type must be real-dish or game-fiction`);
    if (!isText(entry?.claim)) add('PROVENANCE_CLAIM', at, `${at} needs a claim`);
    if (!Array.isArray(entry?.sourceIds) || entry.sourceIds.length === 0) return add('PROVENANCE_EMPTY', at, `${at} cites no source`);
    for (const id of entry.sourceIds) {
      const src = sources?.[id];
      if (!src) { add('PROVENANCE_UNKNOWN_SOURCE', at, `${at} cites unknown source "${id}"`); continue; }
      if (src.status === 'blocked') add('PROVENANCE_BLOCKED_SOURCE', at, `${at} cites "${id}", which could not be read`);
      if (entry.type === 'real-dish' && src.status !== 'read') add('PROVENANCE_KIND', at, `${at} is a real-dish claim but "${id}" is not a read external source`);
      if (entry.type === 'game-fiction' && src.status !== 'internal') add('PROVENANCE_KIND', at, `${at} is game fiction but cites external "${id}"; fictional rules cite project docs`);
    }
  });
}

function checkCatalog(catalog, limits, add) {
  const items = catalog?.items;
  if (!isRecord(items)) { add('CATALOG_SHAPE', 'catalog.items', 'catalog.items must be an object'); return; }
  for (const id of Object.keys(items)) if (!ITEM_IDS.includes(id)) add('ITEM_UNKNOWN', `catalog.items.${id}`, `"${id}" is not in contract ITEM_IDS`);
  for (const id of ITEM_IDS) {
    const item = items[id], at = `catalog.items.${id}`;
    if (!isRecord(item)) { add('ITEM_MISSING', at, `Catalog is missing "${id}"`); continue; }
    if (!isText(item.label) || item.label.length > 100) add('LABEL_EMPTY', `${at}.label`, `${at} label must be 1 to 100 characters`);
    if (id === COOKED) {
      if (item.price !== null || item.shopKind !== null || item.stock !== 0) add('COOKED_PURCHASABLE', at, 'Cooked mi_quang must not be sold: price null, shopKind null, stock 0');
      continue;
    }
    if (!SHOP_KINDS.includes(item.shopKind)) add('SHOPKIND_UNKNOWN', `${at}.shopKind`, `${id} has unknown shopKind ${item.shopKind}`);
    if (!Number.isSafeInteger(item.price) || item.price < 1 || item.price > limits.priceCeiling) add('PRICE_INVALID', `${at}.price`, `${id} price ${item.price} must be an integer from 1 to ${limits.priceCeiling}`);
    if (!Number.isSafeInteger(item.stock) || item.stock < 1 || item.stock > limits.stackCeiling) add('STOCK_INVALID', `${at}.stock`, `${id} stock ${item.stock} must be an integer from 1 to ${limits.stackCeiling}`);
  }
  const water = items[WATER], bun = items.banh_bao;
  if (water) {
    if (water.shopKind !== 'drinks') add('WATER_SHOPKIND', 'catalog.items.bottled_water.shopKind', 'Bottled water must be sold at drinks stalls');
    if (Number.isFinite(water.price)) {
      if (water.price > limits.waterPriceCeiling) add('WATER_PRICE_CEILING', 'catalog.items.bottled_water.price', `Water ${water.price} is above the ${limits.waterPriceCeiling} ceiling`);
      if (water.price >= limits.waterSaleFloor) add('WATER_NO_MARGIN', 'catalog.items.bottled_water.price', `Water ${water.price} leaves no margin at the ${limits.waterSaleFloor} sale floor`);
    }
  }
  if (bun && bun.shopKind !== 'vendor') add('VENDOR_SHOPKIND', 'catalog.items.banh_bao.shopKind', 'Banh bao can only come from the vendor');
}

function checkRecipe(recipe, detail, add) {
  if (!isRecord(recipe)) return add('RECIPE_SHAPE', 'recipe', 'recipe must be an object');
  for (const key of ['stockMs', 'assemblyMs', 'ritualMs']) {
    if (!Number.isSafeInteger(recipe[key]) || recipe[key] < 1000 || recipe[key] > 600000) add('RECIPE_DURATION', `recipe.${key}`, `${key} must be an integer from 1000 to 600000`);
  }
  for (const [key, expected] of [['stock', STOCK], ['garnish', GARNISH]]) {
    const list = recipe[key];
    if (!Array.isArray(list)) { add('RECIPE_MISMATCH', `recipe.${key}`, `recipe.${key} must be an array`); continue; }
    for (const id of list) if (!ITEM_IDS.includes(id)) add('RECIPE_UNKNOWN_ITEM', `recipe.${key}`, `recipe.${key} has unknown item "${id}"`);
    if (list.join() !== expected.join()) add('RECIPE_MISMATCH', `recipe.${key}`, `recipe.${key} must be exactly [${expected}] in this order, got [${list}]`);
  }
  if (!isRecord(detail)) return add('RECIPE_SHAPE', 'recipeDetail', 'recipeDetail must be an object');
  if (detail.servingStyle !== 'shallow-broth') add('RECIPE_STYLE', 'recipeDetail.servingStyle', 'Default mi Quang must stay a shallow-broth dish');
  const staged = (detail.stages ?? []).flatMap(stage => stage.items ?? []);
  for (const id of [...STOCK, ...GARNISH, 'bowl_set', 'stove_frame', 'pot', 'lighter']) {
    if (!staged.includes(id)) add('RECIPE_STAGE_MISSING', 'recipeDetail.stages', `No recipe stage uses "${id}"`);
  }
  for (const [i, variant] of (detail.optionalVariants ?? []).entries()) {
    const at = `recipeDetail.optionalVariants[${i}]`;
    if (variant.itemId !== null || ITEM_IDS.includes(variant.id)) add('VARIANT_HAS_ITEM', at, `${at} must be documentation only, with itemId null`);
    if (variant.gameplay !== 'none') add('VARIANT_HAS_GAMEPLAY', at, `${at} must have gameplay "none"`);
  }
}

function checkShopping(bundle, add) {
  const items = bundle.catalog?.items, limits = bundle.balance ?? {}, list = bundle.shoppingList;
  if (!isRecord(items) || !Array.isArray(list)) { add('SHOPPING_SHAPE', 'shoppingList', 'shoppingList must be an array over a valid catalog'); return null; }
  const covered = list.flatMap(row => row.itemId ?? row.anyOf ?? []);
  for (const id of ITEM_IDS) {
    if (id === COOKED) continue;
    const count = covered.filter(x => x === id).length;
    if (count !== 1) add('SHOPPING_COVERAGE', 'shoppingList', `"${id}" appears ${count} times in the team shopping list, expected 1`);
  }
  for (const id of covered) if (!ITEM_IDS.includes(id)) add('ITEM_UNKNOWN', 'shoppingList', `"${id}" is not in contract ITEM_IDS`);
  if (covered.includes(COOKED)) add('COOKED_PURCHASABLE', 'shoppingList', 'Cooked mi_quang cannot be on the shopping list');
  const buyable = (id, qty) => Boolean(items[id]?.shopKind && SHOP_KINDS.includes(items[id].shopKind) && Number.isSafeInteger(items[id].price) && items[id].price > 0 && items[id].stock >= qty);
  let low = 0, high = 0;
  for (const row of list) {
    const qty = row.qty ?? 0, options = row.anyOf ?? [row.itemId];
    if (!Number.isSafeInteger(qty) || qty < 1) { add('SHOPPING_SHAPE', 'shoppingList', `${options} needs a positive integer qty`); continue; }
    const usable = options.filter(id => buyable(id, qty));
    if (usable.length === 0) { add('NOT_PURCHASABLE', 'shoppingList', `None of [${options}] can be bought in quantity ${qty}; the team would be stuck`); continue; }
    if (row.itemId && usable.length && items[row.itemId].stock < qty) add('STOCK_BELOW_REQUIRED', 'shoppingList', `${row.itemId} stock is below the ${qty} required`);
    low += Math.min(...usable.map(id => items[id].price)) * qty;
    high += Math.max(...usable.map(id => items[id].price)) * qty;
  }
  const water = items[WATER]?.price;
  if (!Number.isFinite(water) || !Number.isFinite(limits.waterSaleFloor) || limits.waterSaleFloor <= water) return null;
  const floorMargin = limits.waterSaleFloor - water, typicalMargin = limits.waterSaleTypical - water;
  const summary = {
    teamRecipeCost: low, teamRecipeCostWithDearerFuel: high, waterPrice: water,
    waterSalesAtFloor: Math.ceil(low / floorMargin),
    waterSalesTypical: typicalMargin > 0 ? Math.ceil(low / typicalMargin) : null,
    maxWaterSalesForTeamRecipe: limits.maxWaterSalesForTeamRecipe,
  };
  if (!Number.isSafeInteger(limits.maxWaterSalesForTeamRecipe) || summary.waterSalesAtFloor > limits.maxWaterSalesForTeamRecipe) {
    add('BUDGET_EXCEEDED', 'balance', `Team recipe costs ${low}, which takes ${summary.waterSalesAtFloor} water sales at floor margin ${floorMargin}; limit is ${limits.maxWaterSalesForTeamRecipe}`);
  }
  return summary;
}

function checkShops(bundle, add) {
  const shops = bundle.shopTypes;
  if (!isRecord(shops)) return add('SHOP_MISSING', 'shopTypes', 'shopTypes must be an object');
  for (const kind of Object.keys(shops)) if (!SHOP_KINDS.includes(kind)) add('SHOPKIND_UNKNOWN', `shopTypes.${kind}`, `Unknown shop kind "${kind}"`);
  for (const kind of SHOP_KINDS) {
    const shop = shops[kind];
    if (!isRecord(shop)) { add('SHOP_MISSING', `shopTypes.${kind}`, `No shop definition for "${kind}"`); continue; }
    for (const key of SHOP_LINE_KEYS) if (shop.lines?.[key] === undefined) add('SHOP_LINE_MISSING', `shopTypes.${kind}.lines.${key}`, `Shop "${kind}" is missing line "${key}"`);
    const sold = Object.values(bundle.catalog?.items ?? {}).some(item => item?.shopKind === kind);
    if (!sold) add('SHOP_EMPTY', `shopTypes.${kind}`, `Shop kind "${kind}" sells nothing`);
  }
}

function checkInfo(bundle, add) {
  const info = bundle.itemInfo;
  if (!isRecord(info)) return add('INFO_MISSING', 'itemInfo', 'itemInfo must be an object');
  for (const id of Object.keys(info)) if (!ITEM_IDS.includes(id)) add('ITEM_UNKNOWN', `itemInfo.${id}`, `"${id}" is not in contract ITEM_IDS`);
  for (const id of ITEM_IDS) {
    const row = info[id], at = `itemInfo.${id}`;
    if (!isRecord(row)) { add('INFO_MISSING', at, `No item info for "${id}"`); continue; }
    for (const lang of ['vi', 'en']) {
      if (!isText(row.label?.[lang])) add('LABEL_EMPTY', `${at}.label.${lang}`, `${id} is missing its ${lang} label`);
      if (!isText(row.description?.[lang])) add('LABEL_EMPTY', `${at}.description.${lang}`, `${id} is missing its ${lang} description`);
    }
    checkProvenance(row.provenance, `${at}.provenance`, bundle.sources, add);
  }
}

function checkCopy(bundle, add) {
  const trees = { 'itemInfo': bundle.itemInfo, shopTypes: bundle.shopTypes, tourist: bundle.tourist, vendorCalls: bundle.vendorCalls,
    vendor: bundle.vendor, kitchen: bundle.kitchen, altar: bundle.altarLines, lives: bundle.lives };
  for (const [name, tree] of Object.entries(trees)) {
    if (tree === undefined) { add('COPY_MISSING', name, `Missing copy group "${name}"`); continue; }
    eachLine(name === 'itemInfo' ? Object.fromEntries(Object.entries(tree ?? {}).map(([k, v]) => [k, { label: v?.label, description: v?.description }])) : tree, name, (line, path) => checkLine(line, path, add));
  }
  for (const key of TOURIST_KEYS) if (bundle.tourist?.[key] === undefined) add('TOURIST_LINE_MISSING', `tourist.${key}`, `Tourist copy is missing "${key}"`);
  if (!Array.isArray(bundle.vendorCalls) || bundle.vendorCalls.length === 0) add('VENDOR_CALL_MISSING', 'vendorCalls', 'At least one vendor call is required');
  else if (!bundle.vendorCalls.some(call => /bánh bao/i.test(call?.vi ?? ''))) add('VENDOR_CALL_MISSING', 'vendorCalls', 'No vendor call names "bánh bao" in Vietnamese');
  const shared = [];
  eachLine({ risky: bundle.tourist?.riskyWarning, out: bundle.tourist?.outrageous, lives: bundle.lives }, 'lifeCopy', (line, path) => shared.push([line, path]));
  for (const [line, path] of shared) {
    if (isText(line.vi) && !/cả đội/i.test(line.vi)) add('SHARED_LIFE_WORDING', path, `${path} (vi) must say the whole team ("cả đội") pays`);
    if (isText(line.en) && !/\bteam\b/i.test(line.en)) add('SHARED_LIFE_WORDING', path, `${path} (en) must say the team pays`);
  }
  if (bundle.fictionNotice === undefined) add('COPY_MISSING', 'fictionNotice', 'A fiction notice is required');
  else {
    checkLine(bundle.fictionNotice, 'fictionNotice', add);
    if (!/hư cấu/i.test(bundle.fictionNotice.vi ?? '') || !/fiction/i.test(bundle.fictionNotice.en ?? '')) add('FICTION_NOTICE', 'fictionNotice', 'The notice must state the altar and rules are fiction');
  }
}

/** Validate the whole bundle. Returns {ok, errors:[{code,path,message}], summary}. */
export function validateCatalogBundle(bundle) {
  const errors = [];
  const add = (code, path, message) => errors.push({ code, path, message });
  if (!isRecord(bundle)) {
    add('BUNDLE_SHAPE', '', 'Bundle must be an object');
    return { ok: false, errors, summary: null };
  }
  const limits = bundle.balance ?? {};
  for (const key of ['waterSaleFloor', 'waterSaleTypical', 'maxWaterSalesForTeamRecipe', 'waterPriceCeiling', 'priceCeiling', 'stackCeiling']) {
    if (!Number.isSafeInteger(limits[key]) || limits[key] < 1) add('BALANCE_SHAPE', `balance.${key}`, `balance.${key} must be a positive integer`);
  }
  checkCatalog(bundle.catalog, limits, add);
  checkRecipe(bundle.recipe, bundle.recipeDetail, add);
  const summary = checkShopping(bundle, add);
  checkShops(bundle, add);
  checkInfo(bundle, add);
  checkCopy(bundle, add);
  if (isRecord(bundle.recipeDetail)) {
    checkProvenance(bundle.recipeDetail.realDishNotes, 'recipeDetail.realDishNotes', bundle.sources, add);
    checkProvenance(bundle.recipeDetail.gameAbstractions, 'recipeDetail.gameAbstractions', bundle.sources, add);
    for (const [i, variant] of (bundle.recipeDetail.optionalVariants ?? []).entries()) {
      for (const id of variant.sourceIds ?? []) if (bundle.sources?.[id]?.status !== 'read') add('PROVENANCE_KIND', `recipeDetail.optionalVariants[${i}]`, `Variant cites "${id}", which is not a read source`);
    }
  }
  for (const [id, source] of Object.entries(bundle.sources ?? {})) {
    if (!isText(source?.url) || !isText(source?.publisher)) add('SOURCE_SHAPE', `sources.${id}`, `Source "${id}" needs a url and publisher`);
    if (!['read', 'blocked', 'internal'].includes(source?.status)) add('SOURCE_SHAPE', `sources.${id}`, `Source "${id}" has invalid status`);
    if (source?.published !== null && !/^\d{4}-\d{2}-\d{2}$/.test(source?.published ?? '')) add('SOURCE_DATE', `sources.${id}`, `Source "${id}" published date must be YYYY-MM-DD or null`);
  }
  return { ok: errors.length === 0, errors, summary };
}

export function assertValidCatalogBundle(bundle) {
  const result = validateCatalogBundle(bundle);
  if (!result.ok) throw new TypeError(`Invalid C1 catalog bundle:\n${result.errors.map(e => `[${e.code}] ${e.message}`).join('\n')}`);
  return result;
}
