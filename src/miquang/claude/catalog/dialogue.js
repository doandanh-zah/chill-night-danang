// Player-facing VI/EN copy. Placeholders: {price} {counter} {item} {lives} {max} {seconds}.
// Vietnamese leans lightly on central speech (mô, chi, rứa); a native Quang reader
// should still review it before release.

const l = (vi, en) => Object.freeze({ vi, en });
const lines = (...rows) => Object.freeze(rows.map(([vi, en]) => l(vi, en)));

const SHOP_COMMON = {
  noCash: l('Thiếu tiền rồi. Cần {price}đ.', 'Not enough cash. You need {price}đ.'),
  outOfStock: l('{item} hết hàng. Lát nữa ghé lại.', '{item} is out of stock. Check back soon.'),
  inventoryFull: l('Túi đầy rồi. Bỏ bớt đồ đã.', 'Your bag is full. Drop something first.'),
  tooFar: l('Lại gần quầy hơn đi.', 'Move closer to the counter.'),
};

export const SHOP_KIND_IDS = Object.freeze(['drinks', 'ingredients', 'kitchen', 'altar', 'vendor']);

export const SHOP_TYPES = Object.freeze({
  drinks: Object.freeze({
    name: l('Quầy nước', 'Drink stall'),
    sign: l('Nước suối', 'Bottled water'),
    keeper: l('Bà chủ quầy không có bóng', 'A stall owner with no shadow'),
    lines: Object.freeze({
      greet: lines(['Mua nước hả con? Đêm ni khát lắm.', 'Water, child? It is a thirsty night.'],
        ['Tiền rơi quanh đây đó, nhặt đi rồi mua.', 'There is money on the ground around here. Pick it up, then buy.']),
      bought: lines(['Cầm lấy. Bán cho khách du lịch thì đừng hét giá quá.', 'Here. When you sell to the tourists, do not get greedy.']),
      ghostNear: lines(['Có cái chi đang tới. Đi lẹ đi con.', 'Something is coming. Go, quickly.']),
      ...SHOP_COMMON,
    }),
  }),
  ingredients: Object.freeze({
    name: l('Quán nguyên liệu người âm', 'Shop of the dead: ingredients'),
    sign: l('Đồ nấu mì Quảng', 'Mì Quảng ingredients'),
    keeper: l('Ông chủ quán tóc ướt', 'A shopkeeper with wet hair'),
    lines: Object.freeze({
      greet: lines(['Nấu mì Quảng hả? Tôm với thịt đây, tươi từ đời nào không biết.', 'Cooking mì Quảng? Shrimp and pork here. Fresh since who knows when.'],
        ['Mua chi thì mua lẹ, tui không đứng đây hoài.', 'Buy what you need. I will not stand here forever.']),
      bought: lines(['Rau với đậu phộng nhớ đừng quên nghe.', 'Do not forget the herbs and peanuts.']),
      ghostNear: lines(['Nó ngửi thấy mùi người rồi. Đi đi.', 'It can smell the living now. Go.']),
      ...SHOP_COMMON,
    }),
  }),
  kitchen: Object.freeze({
    name: l('Tiệm nồi niêu người âm', 'Shop of the dead: cookware'),
    sign: l('Nồi, tô, bếp, củi, than', 'Pots, bowls, stoves, fuel'),
    keeper: l('Chú thợ rèn không ngẩng đầu', 'A smith who never looks up'),
    lines: Object.freeze({
      greet: lines(['Củi hay than cũng được, một thứ là đủ.', 'Wood or charcoal, one of them is enough.'],
        ['Có kiềng, có nồi, có lửa mới nấu được nghe.', 'A frame, a pot and fire, or there is no cooking.']),
      bought: lines(['Đồ nặng đó, đừng làm rớt giữa đường.', 'It is heavy. Do not drop it on the road.']),
      ghostNear: lines(['Tiệm đóng đây. Chạy đi.', 'Shop is closing. Run.']),
      ...SHOP_COMMON,
    }),
  }),
  altar: Object.freeze({
    name: l('Tiệm đồ thờ người âm', 'Shop of the dead: altar goods'),
    sign: l('Nhang, nến, hoa', 'Incense, candles, flowers'),
    keeper: l('Bà cụ đếm nhang mãi không xong', 'An old woman forever counting incense'),
    lines: Object.freeze({
      greet: lines(['Dựng bàn thờ trước Cầu Rồng hả? Mua đủ rồi hãy đi.', 'An altar in front of Dragon Bridge? Buy it all before you go.'],
        ['Thiếu một món là chưa xong đâu.', 'Miss one piece and it is not finished.']),
      bought: lines(['Đặt cho ngay ngắn nghe con.', 'Set it down neatly, child.']),
      ghostNear: lines(['Con ma đó không thích đồ này đâu. Đi đi.', 'That ghost does not like these things. Go.']),
      ...SHOP_COMMON,
    }),
  }),
  vendor: Object.freeze({
    name: l('Xe bánh bao', 'Bánh bao motorbike'),
    sign: l('Bánh bao nóng', 'Hot bánh bao'),
    keeper: l('Chú bán bánh bao', 'The bánh bao rider'),
    lines: Object.freeze({
      greet: lines(['Mấy cái? Lẹ lên, chú còn chạy.', 'How many? Quick, I have to keep moving.']),
      bought: lines(['Bánh còn nóng đó. Giữ cho kỹ.', 'Still hot. Hold on to it.']),
      ghostNear: lines(['Thôi chú đi đây!', 'I am out of here!']),
      ...SHOP_COMMON,
    }),
  }),
});

// Shared-life wording is enforced by the validator: never one player's life.
export const TOURIST_LINES = Object.freeze({
  approach: lines(['Khát quá… cháu có nước không?', 'So thirsty… do you have water?'],
    ['Nước đó bán bao nhiêu vậy?', 'How much for that water?']),
  offerPrompt: l('Nhập giá bán cho một chai nước (tối đa {max}đ).', 'Enter a price for one bottle of water (up to {max}đ).'),
  invalidPrice: l('Giá phải là số nguyên dương, tối đa {max}đ.', 'The price must be a positive whole number, up to {max}đ.'),
  noWater: l('Bạn không có nước để bán.', 'You have no water to sell.'),
  accept: lines(['{price}đ à? Được. Đưa đây.', '{price}đ? Fine. Hand it over.'],
    ['Ngày xưa rẻ hơn, nhưng thôi lấy.', 'It was cheaper in my day, but I will take it.'],
    ['Chai mát ghê. Cảm ơn nghe.', 'Nice and cold. Thank you.']),
  counter: lines(['{price}đ thì cao. {counter}đ thôi, chịu không?', '{price}đ is high. {counter}đ, deal?'],
    ['Tui có {counter}đ à. Bán không?', 'All I have is {counter}đ. Will you sell?'],
    ['Trả {counter}đ. Không thì tui đi.', '{counter}đ. Or I walk away.']),
  counterAccepted: lines(['Được, {counter}đ. Nước đây.', 'Done, {counter}đ. Here is the water.']),
  reject: lines(['Giá đó thì tui nhịn khát.', 'At that price I will stay thirsty.'],
    ['Thôi, để tui đi chỗ khác.', 'Never mind, I will go elsewhere.']),
  walkAway: lines(['Không bán thì thôi.', 'If you will not sell, so be it.']),
  riskyWarning: l(
    'Cảnh báo: {price}đ là giá quá đáng. Nếu ma du khách nổi giận, cả đội mất 1 mạng chung (còn {lives}). Vẫn chào giá này?',
    'Warning: {price}đ is an outrageous price. If the ghost tourist snaps, the whole team loses 1 shared life ({lives} left). Offer it anyway?',
  ),
  outrageous: lines(
    ['Dám chặt chém người chết hả? Cả đội mất 1 mạng chung. Còn {lives} mạng chung.', 'You would gouge the dead? The whole team loses 1 shared life. {lives} shared lives left.'],
  ),
});

// Text only. S05 owns the actual recording; it must be licensed or newly recorded.
export const VENDOR_CALLS = lines(
  ['Bánh bao đây! Bánh bao nóng đây!', 'Bánh bao here! Hot bánh bao!'],
  ['Bánh bao, bánh bao đây…', 'Bánh bao, bánh bao here…'],
  ['Ai bánh bao nóng hông?', 'Who wants hot bánh bao?'],
);

export const VENDOR_LINES = Object.freeze({
  heard: l('Tiếng loa bánh bao đang đến gần.', 'The bánh bao loudspeaker is getting closer.'),
  hint: l('Đứng chắn phía trước xe, trong làn đường, để chú dừng lại.', 'Stand in front of the bike, on the road, to make him stop.'),
  promptStop: l('Giơ tay chặn xe', 'Flag down the bike'),
  tooLate: l('Xe chạy mất rồi. Chờ vòng sau.', 'He got away. Catch him on the next lap.'),
  braking: l('Chú đang thắng xe!', 'He is braking!'),
  stopped: l('Xe dừng rồi. Mua lẹ, còn {seconds} giây.', 'He has stopped. Buy quickly, {seconds} seconds left.'),
  departing: l('Chú nổ máy đi tiếp.', 'He is riding off.'),
  soldOut: l('Hết bánh rồi, vòng sau có.', 'Sold out. More on the next lap.'),
});

export const KITCHEN_LINES = Object.freeze({
  place_stove: l('Đặt kiềng bếp ở đây', 'Set the stove frame here'),
  add_fuel: l('Thêm {item} vào bếp', 'Add {item} to the stove'),
  place_pot: l('Bắc nồi lên bếp', 'Put the pot on the stove'),
  add_ingredient: l('Cho {item} vào nồi', 'Add {item} to the pot'),
  light_stove: l('Nhóm lửa', 'Light the stove'),
  cook_stock: l('Bắt đầu nấu nước dùng', 'Start cooking the broth'),
  cook_assembly: l('Chan nước, thêm mì và rau', 'Add broth, noodles and herbs'),
  serve: l('Múc mì ra tô', 'Serve the noodles'),
  cooking: l('Nồi đang sôi, còn {seconds} giây. Không cần đứng canh.', 'The pot is simmering, {seconds} seconds left. Nobody has to stay and watch.'),
  needFuel: l('Cần củi hoặc than, một thứ là đủ.', 'You need firewood or charcoal. One is enough.'),
  needLighter: l('Cần bật lửa để nhóm bếp.', 'You need a lighter to start the fire.'),
  missingItem: l('Còn thiếu {item}.', 'Still missing {item}.'),
  ready: l('Mì Quảng đã xong. Mang đến bàn thờ trước Cầu Rồng.', 'The mì Quảng is ready. Take it to the altar in front of Dragon Bridge.'),
});

export const ALTAR_LINES = Object.freeze({
  place_altar: l('Đặt {item} lên bàn thờ', 'Place {item} on the altar'),
  place_table: l('Dựng bàn thờ ở đây', 'Set up the altar here'),
  place_offering: l('Dâng {item}', 'Offer {item}'),
  missingItem: l('Bàn thờ còn thiếu {item}.', 'The altar still needs {item}.'),
  ritual_start: l('Giữ để khấn', 'Hold to pray'),
  holding: l('Đang khấn. Giữ yên, còn {seconds} giây.', 'Praying. Hold still, {seconds} seconds left.'),
  holdBroken: l('Bị ngắt rồi. Phải khấn lại từ đầu.', 'Interrupted. Start the prayer again.'),
  won: l('Con ma đã được giải oan. Thành phố dần sáng lại.', 'The ghost is at peace. The city slowly brightens.'),
});

export const SHARED_LIFE_LINES = Object.freeze({
  lostLife: l('Cả đội mất 1 mạng chung. Còn {lives} mạng chung.', 'The team lost 1 shared life. {lives} shared lives left.'),
  lastLife: l('Mạng chung cuối cùng của cả đội!', 'The team is on its last shared life!'),
  gameOver: l('Cả đội đã hết mạng chung.', 'The team is out of shared lives.'),
});

const NUMBER_SEP = Object.freeze({ vi: '.', en: ',' });

/** Render one {vi,en} line. Numbers get thousands separators. Missing vars render empty. */
export function formatLine(entry, { lang = 'vi', vars = {} } = {}) {
  const template = entry?.[lang] ?? entry?.vi;
  if (typeof template !== 'string') throw new TypeError('formatLine needs a {vi,en} line');
  const sep = NUMBER_SEP[lang] ?? NUMBER_SEP.vi;
  return template.replace(/\{(\w+)\}/g, (_, key) => {
    const value = vars[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      return String(Math.trunc(value)).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
    }
    return value == null ? '' : String(value);
  });
}

/** Deterministic variant pick; callers pass a host-derived index so peers agree. */
export function pickLine(variants, index = 0) {
  if (!Array.isArray(variants) || !variants.length) throw new TypeError('pickLine needs variants');
  const i = Number.isSafeInteger(index) ? index : 0;
  return variants[((i % variants.length) + variants.length) % variants.length];
}
