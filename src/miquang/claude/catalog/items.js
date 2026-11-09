// Item catalog for S07 injection plus bilingual item info.
//
// Every price and stock below is GAME BALANCE in integer game units. None of them
// is a real-world market price or a shopping guide.

import { ITEM_IDS } from '../../contract.js';

const SHARED = ['michelin_2024', 'vns_ong_tao_2025'];

const real = (claim, ...sourceIds) => Object.freeze({ type: 'real-dish', claim, sourceIds: Object.freeze(sourceIds) });
const game = (claim, ...sourceIds) => Object.freeze({ type: 'game-fiction', claim, sourceIds: Object.freeze(sourceIds) });

// id, shopKind, price, stock, group, vi label, en label, vi description, en description, provenance
const ROWS = [
  ['bottled_water', 'drinks', 4000, 12, 'trade',
    'Nước đóng chai', 'Bottled water',
    'Bán lại cho ma du khách, hoặc đổ vào nồi để nấu nước dùng.',
    'Resell it to ghost tourists, or pour it into the pot for the broth.',
    [game('Bottled water as trade good and cooking water is a game abstraction; real broth is usually stewed from bones.', 'project_brief', 'project_contract'),
      real('Real broth is commonly stewed from pork bones or young ribs.', 'danang_tourism_2019')]],
  ['rice_noodles', 'ingredients', 8000, 4, 'ingredient',
    'Sợi mì Quảng', 'Mì Quảng noodles',
    'Mì gạo bản rộng, ánh vàng màu nghệ.',
    'Wide rice noodles with a turmeric-gold tint.',
    [real('Noodles are made from rice flour; some recipes tint them with turmeric, others stay ivory.', 'michelin_2024', 'danang_tourism_2019')]],
  ['pork', 'ingredients', 12000, 4, 'ingredient',
    'Thịt heo', 'Pork',
    'Thịt ba chỉ để nấu phần nhưn đậm vị.',
    'Pork belly for the savoury topping.',
    [real('Pork is a standard protein alongside shrimp.', ...SHARED),
      real('Phu Chiem style simmers shrimp with salty side pork.', 'vns_story_2016')]],
  ['shrimp', 'ingredients', 12000, 4, 'ingredient',
    'Tôm', 'Shrimp',
    'Tôm tươi nấu chung với thịt, cho nước dùng màu đỏ cam.',
    'Fresh shrimp cooked with the pork for a red-orange broth.',
    [real('Shrimp is a standard protein.', ...SHARED),
      real('Shrimp-infused broth with a red-orange colour is documented.', 'michelin_2024', 'vns_story_2016')]],
  ['seasoning', 'ingredients', 3000, 4, 'ingredient',
    'Gói gia vị', 'Seasoning pack',
    'Nước mắm, nghệ, hành, tỏi gói sẵn.',
    'Fish sauce, turmeric, shallot and garlic, ready to use.',
    [real('Chef recipe seasons with fish sauce, turmeric, garlic and shallot.', 'vns_ong_tao_2025'),
      game('Grouping seasonings into one pack is a game simplification.', 'project_contract')]],
  ['herbs', 'ingredients', 3000, 4, 'ingredient',
    'Rau sống', 'Fresh herbs',
    'Rau thơm, giá và hoa chuối bào để ăn kèm.',
    'Herbs, bean sprouts and shredded banana blossom on the side.',
    [real('Served with fresh herbs and vegetables, banana flower prominent.', 'michelin_2024', 'danang_tourism_2019', 'vns_ong_tao_2025')]],
  ['peanuts', 'ingredients', 3000, 4, 'ingredient',
    'Đậu phộng rang', 'Roasted peanuts',
    'Rắc lên tô cho bùi và giòn.',
    'Sprinkled over the bowl for crunch.',
    [real('Roasted peanuts are a standard topping.', 'michelin_2024', 'vneconomy_heritage_2024')]],
  ['sesame_cracker', 'ingredients', 3000, 4, 'ingredient',
    'Bánh tráng mè', 'Sesame rice cracker',
    'Nướng giòn, bẻ vụn lên tô.',
    'Toasted crisp and broken over the bowl.',
    [real('Toasted sesame rice crackers accompany the dish.', 'michelin_2024', 'danang_tourism_2019', 'vneconomy_heritage_2024')]],
  ['pot', 'kitchen', 10000, 2, 'cookware',
    'Nồi', 'Cooking pot',
    'Nồi có nắp, đủ nấu phần cho cả đội.',
    'A lidded pot, big enough for the whole team.',
    [game('Required cookware for the fixed team recipe.', 'project_brief', 'project_contract')]],
  ['bowl_set', 'kitchen', 6000, 2, 'cookware',
    'Bộ tô', 'Bowl set',
    'Múc mì ra tô là xong món.',
    'Needed to plate the finished noodles.',
    [game('Required to serve the fixed team recipe.', 'project_brief', 'project_contract')]],
  ['firewood', 'kitchen', 3000, 4, 'fuel',
    'Củi', 'Firewood',
    'Bó củi khô. Có củi thì không cần than.',
    'A bundle of dry wood. Use this or charcoal, not both.',
    [game('Firewood OR charcoal fuels the stove; both are never required.', 'project_contract')]],
  ['charcoal', 'kitchen', 4000, 4, 'fuel',
    'Than', 'Charcoal',
    'Bao than nhỏ. Có than thì không cần củi.',
    'A small sack of charcoal. Use this or firewood, not both.',
    [game('Firewood OR charcoal fuels the stove; both are never required.', 'project_contract')]],
  ['stove_frame', 'kitchen', 10000, 2, 'cookware',
    'Kiềng bếp', 'Stove frame',
    'Kiềng sắt để bắc nồi lên lửa.',
    'An iron frame that holds the pot over the fire.',
    [game('Required station piece for the fixed team recipe.', 'project_brief', 'project_contract')]],
  ['lighter', 'kitchen', 2000, 2, 'cookware',
    'Bật lửa', 'Lighter',
    'Dùng để nhóm bếp.',
    'For lighting the stove.',
    [game('Required ignition item.', 'project_contract')]],
  ['altar_table', 'altar', 15000, 2, 'altar',
    'Bàn thờ nhỏ', 'Small altar table',
    'Dựng trước Cầu Rồng.',
    'To be set up in front of Dragon Bridge.',
    [game('Fictional game altar; not a prescribed real ritual.', 'project_brief')]],
  ['incense', 'altar', 3000, 4, 'altar',
    'Nhang', 'Incense sticks',
    'Một bó nhang cho bàn thờ.',
    'A bundle of incense for the altar.',
    [game('Fictional game altar piece.', 'project_brief')]],
  ['candles', 'altar', 3000, 4, 'altar',
    'Nến', 'Candles',
    'Một đôi nến đỏ.',
    'A pair of red candles.',
    [game('Fictional game altar piece.', 'project_brief')]],
  ['flowers', 'altar', 5000, 4, 'altar',
    'Hoa', 'Flowers',
    'Bó hoa tươi đặt bên bàn thờ.',
    'Fresh flowers for the altar.',
    [game('Fictional game altar piece.', 'project_brief')]],
  ['offering_plate', 'altar', 4000, 2, 'altar',
    'Đĩa cúng', 'Offering plate',
    'Đĩa để bày đồ dâng.',
    'A plate to hold the offerings.',
    [game('Fictional game altar piece.', 'project_brief')]],
  ['banh_bao', 'vendor', 6000, 4, 'offering',
    'Bánh bao', 'Bánh bao (steamed bun)',
    'Chỉ mua được khi chặn xe của chú bán bánh bao.',
    'Sold only when you stop the bánh bao rider.',
    [real('"Banh bao, banh bao day" is a familiar street call.', 'znews_banh_bao_2026'),
      game('Banh bao as a required offering is a game rule.', 'project_brief')]],
  ['mi_quang', null, null, 0, 'offering',
    'Mì Quảng đã nấu', 'Cooked mì Quảng',
    'Tô mì tôm thịt, nước dùng xâm xấp. Mang đến bàn thờ trước Cầu Rồng.',
    'Pork-and-shrimp noodles in a shallow broth. Bring it to the altar in front of Dragon Bridge.',
    [real('Shallow, concentrated broth compared with pho.', 'vns_ong_tao_2025'),
      game('Offering the bowl is a fictional win condition, not a real ritual.', 'project_brief')]],
];

// Shape S07 normalizeCatalog expects. Extra data lives in ITEM_INFO.
export function buildEconomyCatalog({ lang = 'vi' } = {}) {
  if (lang !== 'vi' && lang !== 'en') throw new TypeError(`Unsupported language: ${lang}`);
  const items = {};
  for (const [id, shopKind, price, stock, , vi, en] of ROWS) {
    items[id] = { label: lang === 'vi' ? vi : en, shopKind, price, stock };
  }
  return { items };
}

export const CLAUDE_CATALOG = Object.freeze({
  items: Object.freeze(Object.fromEntries(Object.entries(buildEconomyCatalog().items)
    .map(([id, item]) => [id, Object.freeze(item)]))),
});

export const ITEM_INFO = Object.freeze(Object.fromEntries(ROWS.map(
  ([id, , , , group, vi, en, descVi, descEn, provenance]) => [id, Object.freeze({
    group,
    label: Object.freeze({ vi, en }),
    description: Object.freeze({ vi: descVi, en: descEn }),
    provenance: Object.freeze(provenance),
  })],
)));

// One complete team recipe, fixed regardless of party size.
export const TEAM_SHOPPING_LIST = Object.freeze([
  ...ITEM_IDS.filter(id => id !== 'mi_quang' && id !== 'firewood' && id !== 'charcoal')
    .map(itemId => Object.freeze({ itemId, qty: 1 })),
  Object.freeze({ anyOf: Object.freeze(['firewood', 'charcoal']), qty: 1 }),
]);

export const ALTAR_ITEM_IDS = Object.freeze(['altar_table', 'incense', 'candles', 'flowers', 'offering_plate']);

// Inputs to the affordability check. waterSaleFloor and waterSaleTypical mirror the
// S07 WIP tourist valuation (9000 to 15000). S07 owns valuation and its balance
// simulation decides the real number; update these if it moves.
export const BALANCE_ASSUMPTIONS = Object.freeze({
  waterSaleFloor: 9000,
  waterSaleTypical: 12000,
  maxWaterSalesForTeamRecipe: 24,
  waterPriceCeiling: 7000,
  priceCeiling: 1_000_000,
  stackCeiling: 20,
});
