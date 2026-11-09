import { ITEM_IDS } from '../contract.js';

// All amounts are game-balance VND units, never real-world price guidance.
export const LIMITS = Object.freeze({
  stack: 20, wallet: 10_000_000, price: 1_000_000, riskyAbove: 60_000,
  receiptCount: 128, replayCount: 256, actionBytes: 2048, batch: 128,
  cooldownMs: 250, tradeMs: 15_000, touristMs: 12_000, restockMs: 45_000,
  cashMs: 45_000, cashAmount: 5000, dropQuantity: 100_000, players: 8,
  totalCash: 80_000_000,
});

const rows = [
  ['bottled_water', 'Nước đóng chai', 'drinks', 5000, 12],
  ['rice_noodles', 'Sợi mì Quảng', 'ingredients', 12000, 4],
  ['pork', 'Thịt heo', 'ingredients', 20000, 4],
  ['shrimp', 'Tôm', 'ingredients', 20000, 4],
  ['seasoning', 'Gia vị', 'ingredients', 5000, 4],
  ['herbs', 'Rau sống', 'ingredients', 5000, 4],
  ['peanuts', 'Đậu phộng', 'ingredients', 5000, 4],
  ['sesame_cracker', 'Bánh tráng mè', 'ingredients', 5000, 4],
  ['pot', 'Nồi', 'kitchen', 20000, 2],
  ['bowl_set', 'Bộ tô', 'kitchen', 12000, 2],
  ['firewood', 'Củi', 'kitchen', 5000, 4],
  ['charcoal', 'Than', 'kitchen', 5000, 4],
  ['stove_frame', 'Bếp', 'kitchen', 20000, 2],
  ['lighter', 'Bật lửa', 'kitchen', 5000, 2],
  ['altar_table', 'Bàn thờ nhỏ', 'altar', 25000, 2],
  ['incense', 'Nhang', 'altar', 5000, 4],
  ['candles', 'Nến', 'altar', 5000, 4],
  ['flowers', 'Hoa', 'altar', 10000, 4],
  ['offering_plate', 'Đĩa cúng', 'altar', 5000, 2],
  ['banh_bao', 'Bánh bao', 'vendor', 10000, 4],
  ['mi_quang', 'Mì Quảng đã nấu', null, null, 0],
];

export const DEFAULT_CATALOG = Object.freeze({
  items: Object.freeze(Object.fromEntries(rows.map(([id, label, shopKind, price, stock]) =>
    [id, Object.freeze({ label, shopKind, price, stock })]))),
});

export const REQUIRED_PURCHASES = Object.freeze(ITEM_IDS.filter(id =>
  !['mi_quang', 'charcoal'].includes(id)));

const KINDS = ['drinks', 'ingredients', 'kitchen', 'altar', 'vendor'];
export function normalizeCatalog(input = DEFAULT_CATALOG) {
  if (!input || typeof input !== 'object' || !input.items ||
      Object.keys(input.items).some(id => !ITEM_IDS.includes(id))) throw new TypeError('Invalid catalog items');
  const items = {};
  for (const id of ITEM_IDS) {
    const item = input.items[id];
    if (!item || typeof item.label !== 'string' || !item.label.trim() || item.label.length > 100) {
      throw new TypeError(`Missing catalog item: ${id}`);
    }
    if (id === 'mi_quang') {
      if (item.price !== null || item.shopKind !== null || item.stock !== 0) throw new TypeError('Cooked meal cannot be bought');
    } else if (!KINDS.includes(item.shopKind) || !Number.isSafeInteger(item.price) || item.price < 1 ||
      item.price > LIMITS.price || !Number.isSafeInteger(item.stock) || item.stock < 1 || item.stock > LIMITS.stack) {
      throw new TypeError(`Invalid catalog item: ${id}`);
    }
    items[id] = { label: item.label, shopKind: item.shopKind, price: item.price, stock: item.stock };
  }
  // Keep a positive water-trade margin even with an injected data catalog.
  if (items.bottled_water.price > 7000 || items.bottled_water.shopKind !== 'drinks' ||
      items.banh_bao.shopKind !== 'vendor') throw new TypeError('Catalog breaks water/vendor progression');
  return { items };
}

export function seededNumber(seed, key) {
  let h = 2166136261;
  const s = `${seed}|${key}`;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
}

export function touristValuation(seed, touristId, window) {
  return 9000 + (seededNumber(seed, `${touristId}:${window}`) % 7) * 1000;
}

// IDs only: CPU fixtures have no guessed world positions. Runtime MUST inject S01 anchors.
export const FIXTURE_ANCHORS = Object.freeze({
  shops: KINDS.map(kind => ({ id: `fixture_${kind}`, kind })),
  cashSites: [1, 2, 3].map(n => ({ id: `fixture_cash_${n}` })),
  tourists: [1, 2, 3, 4].map(n => ({ id: `fixture_tourist_${n}` })),
});
