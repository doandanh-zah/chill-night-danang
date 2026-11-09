// C1 data entry point. Plain data and pure helpers; no Three, DOM or network.
// Inject into S07/S08. This module does not implement economy or ritual rules.

import { ACCESS_DATE, SOURCES } from './sources.js';
import { ALTAR_ITEM_IDS, BALANCE_ASSUMPTIONS, CLAUDE_CATALOG, ITEM_INFO, TEAM_SHOPPING_LIST, buildEconomyCatalog } from './items.js';
import { CLAUDE_RECIPE, FICTION_NOTICE, RECIPE_DETAIL } from './recipe.js';
import { ALTAR_LINES, KITCHEN_LINES, SHARED_LIFE_LINES, SHOP_KIND_IDS, SHOP_TYPES, TOURIST_LINES, VENDOR_CALLS, VENDOR_LINES, formatLine, pickLine } from './dialogue.js';
import { assertValidCatalogBundle, validateCatalogBundle } from './validate.js';

export const CATALOG_SCHEMA_VERSION = 1;
export const CATALOG_CONTRACT_REVISION = 1;

export const CATALOG_BUNDLE = Object.freeze({
  schemaVersion: CATALOG_SCHEMA_VERSION,
  catalog: CLAUDE_CATALOG,
  itemInfo: ITEM_INFO,
  shoppingList: TEAM_SHOPPING_LIST,
  altarItems: ALTAR_ITEM_IDS,
  balance: BALANCE_ASSUMPTIONS,
  shopTypes: SHOP_TYPES,
  recipe: CLAUDE_RECIPE,
  recipeDetail: RECIPE_DETAIL,
  tourist: TOURIST_LINES,
  vendorCalls: VENDOR_CALLS,
  vendor: VENDOR_LINES,
  kitchen: KITCHEN_LINES,
  altarLines: ALTAR_LINES,
  lives: SHARED_LIFE_LINES,
  fictionNotice: FICTION_NOTICE,
  sources: SOURCES,
});

export {
  ACCESS_DATE, SOURCES, ALTAR_ITEM_IDS, BALANCE_ASSUMPTIONS, CLAUDE_CATALOG, ITEM_INFO, TEAM_SHOPPING_LIST, buildEconomyCatalog,
  CLAUDE_RECIPE, FICTION_NOTICE, RECIPE_DETAIL,
  ALTAR_LINES, KITCHEN_LINES, SHARED_LIFE_LINES, SHOP_KIND_IDS, SHOP_TYPES, TOURIST_LINES, VENDOR_CALLS, VENDOR_LINES, formatLine, pickLine,
  assertValidCatalogBundle, validateCatalogBundle,
};
