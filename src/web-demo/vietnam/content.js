import base from './night1-base.json' with { type: 'json' };

// IDs survive saved name-books and quest/network choices. They are not names.
export const CONTENT_VERSION = 'vietnam-night1-v1';
export const VONGS = Object.freeze([
  { id: 'hanh', name: 'Trần Thị Hạnh', food: 'bánh tráng cuốn', occupation: 'người tráng bánh đầu chợ' },
  { id: 'loc', name: 'Lê Văn Lộc', food: 'bún chả cá', occupation: 'người chở đò sông Hàn' },
  { id: 'sunja', name: 'Nguyễn Thị Sương', food: 'mì Quảng', occupation: 'người vá áo dưới hiên chợ' },
  { id: 'donghyun', name: 'Phạm Minh Đông', food: 'cà phê sữa đá', occupation: 'thợ sửa radio' },
]);

export const NIGHT1_STRINGS = base;

export const STREET_LINES = {
  vi: {
    bao_call: 'Người bán bánh bao: “Bánh bao nóng đây… bánh bao!”',
    bao_reply: '“Đợi xem rồng xong con ghé!” — “Nhớ ghé lúc bánh còn nóng nghe.”',
    bao_seek: 'Người bán bánh bao: “Bánh bao nóng đây… Đi sát chỗ sáng nghe mấy đứa.”',
    bao_seek_reply: '“Cúp điện mà chú vẫn bán hả?” — “Bánh chờ nguội được, bụng thì không.”',
    bao_dawn: 'Người bán bánh bao: “Sáng rồi. Bánh còn nóng, ai ăn không?”',
    rowdy_pose: '“Quay cho tao ngầu chút coi!” [Ba cậu trai tạo dáng với đạo cụ đầu bọc vải.]',
    rowdy_bonk: '[Cán đạo cụ mắc dây mái hiên. Cả ba khựng lại.]',
    rowdy_aunt: 'Cô bán nước: “Ngầu chi thì ngầu, xếp ghế giùm cô cái đã.”',
    rowdy_help: '[Cả ba lặng lẽ xếp ghế. Một cậu vẫn cố vuốt tóc.]',
    rest: 'Cô Ba: “Ngồi sát vô. Ghế thấp mà tình đồng đội cao ha.”',
    rest_answer: '“Đứa nào run thì nhận đi.” [Hai chiếc ghế cùng rung khe khẽ.]',
  },
  en: {
    bao_call: 'Bun seller: “Steaming hot buns… hot buns!”',
    bao_reply: '“After the dragon show!” — “Come while they are still hot!”',
    bao_seek: 'Bun seller: “Hot buns… Stay near the light, you lot.”',
    bao_seek_reply: '“Still selling in a blackout?” — “Buns can wait to cool. Hungry bellies cannot.”',
    bao_dawn: 'Bun seller: “Morning already. Still hot. Anyone hungry?”',
    rowdy_pose: '“Make me look cool!” [Three lads pose with cloth-capped stage props.]',
    rowdy_bonk: '[A prop shaft snags the awning cord. All three freeze.]',
    rowdy_aunt: 'Stall keeper: “Looking cool? Stack these stools for me first.”',
    rowdy_help: '[They quietly stack the stools. One still fixes his hair.]',
    rest: 'Cô Ba: “Scoot closer. Low stools, high team spirit.”',
    rest_answer: '“Who is shaking? Own up.” [Both stools tremble a little.]',
  },
};

export function streetText(key, lang = 'vi') { return STREET_LINES[lang]?.[key] ?? STREET_LINES.vi[key] ?? ''; }

// Segments respect punctuation/words; journal retains the original full text.
export function subtitlePages(text, max = 112) {
  const words = String(text).split(/\s+/), pages = [];
  let line = '';
  for (const word of words) {
    if (line && line.length + word.length + 1 > max) { pages.push(line); line = ''; }
    line += (line ? ' ' : '') + word;
  }
  if (line) pages.push(line);
  return pages;
}
