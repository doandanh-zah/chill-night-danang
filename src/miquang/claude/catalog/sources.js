// Provenance registry for the C1 catalog. Access date for every web row is 2026-11-09.
//
// status:
//   'read'     rendered in a headless browser and the article text was read.
//   'blocked'  the page refused the fetch. Listed so nobody re-cites it as verified.
//   'internal' a project document, the authority for fictional game rules.
//
// Claims are paraphrased. No article text is reproduced here or shipped in the game.

export const ACCESS_DATE = '2026-11-09';

export const SOURCES = Object.freeze({
  michelin_2024: Object.freeze({
    url: 'https://guide.michelin.com/vn/en/article/features/what-is-da-nang-mi-quang',
    publisher: 'MICHELIN Guide (Vietnam, English)',
    author: "Pruepat 'Maprang' Songtieng",
    published: '2024-06-30',
    status: 'read',
    supports: 'Rice-flour noodles, turmeric in some recipes; proteins include shrimp and pork; herbs, banana flower, peanuts, toasted sesame crackers, lime, chilli; quail eggs optional; origin story placed around 16th-century Hoi An trade.',
  }),
  vns_ong_tao_2025: Object.freeze({
    url: 'https://vietnamnews.vn/sunday/ong-taos-kitchen/1722030/my-quang-quang-noodles.html',
    publisher: 'Viet Nam News, Ong Tao\'s Kitchen',
    author: 'Recipe credited to Executive Chef Le Vien, Fusion Resort and Villas Da Nang',
    published: '2025-07-27',
    status: 'read',
    supports: 'Chef recipe with pork, shrimp, garlic, shallot, fish sauce, turmeric; broth ladled just to the top of the noodles; less soupy than pho; herbs, peanut and sesame rice cracker; quail eggs in this version.',
  }),
  vns_story_2016: Object.freeze({
    url: 'https://vietnamnews.vn/life-style/342687/story-of-the-famous-quang-noodle.html',
    publisher: 'Viet Nam News',
    author: 'Ha Nguyen',
    published: '2016-09-13',
    status: 'read',
    supports: 'Phu Chiem broth from shrimp and salty side pork; stock from chicken or pig bones varies by cook; a 14th-century dating, which conflicts with other sources.',
  }),
  danang_tourism_2019: Object.freeze({
    url: 'https://danangfantasticity.com/en/quang-noodles',
    publisher: 'Danang Fantasticity (Da Nang tourism portal), archived content',
    author: null,
    published: '2019-12-08',
    status: 'read',
    supports: 'Rice-flour noodles; simple broth stewed from pork bones or young ribs; vegetable plate led by banana flower; grilled sesame rice paper, roasted peanuts, green chilli. Published date shown as 08/12/2019, read as day/month.',
  }),
  vneconomy_heritage_2024: Object.freeze({
    url: 'https://vneconomy.vn/my-quang-duoc-dua-vao-danh-muc-di-san-van-hoa-phi-vat-the-quoc-gia.htm',
    publisher: 'VnEconomy',
    author: 'Ngo Anh Van',
    published: '2024-08-13',
    status: 'read',
    supports: 'Reported listing of mi Quang in the national intangible heritage list; the preparation stages (rice, noodle sheets, "nhun" topping, sides including raw vegetables, fish sauce, peanuts, grilled rice paper, chilli); origin tied to 1471 to 1558 settlement and described as still debated.',
  }),
  sggp_heritage_2024: Object.freeze({
    url: 'https://www.sggp.org.vn/my-quang-tro-thanh-di-san-van-hoa-phi-vat-the-quoc-gia-post753709.html',
    publisher: 'Sai Gon Giai Phong',
    author: null,
    published: '2024-08-12',
    status: 'read',
    supports: 'Second report of the 2024 national heritage listing and the Quang Nam provincial proposal.',
  }),
  laodong_2024: Object.freeze({
    url: 'https://news.laodong.vn/du-lich/am-thuc/ly-ky-mi-quang-di-tim-to-mi-quang-chinh-tong-1438358.html',
    publisher: 'Lao Dong (English edition, machine-translated from Vietnamese per the page)',
    author: 'Hai An',
    published: '2024-12-22',
    status: 'read',
    supports: 'Shrimp, pork and quail eggs as common fillings; wide local variation of toppings. Machine translation, so used only for broad claims.',
  }),
  znews_banh_bao_2026: Object.freeze({
    url: 'https://znews.vn/khach-tay-khoc-nac-tim-nguoi-ban-banh-bao-o-tphcm-post1644985.html',
    publisher: 'Znews',
    author: null,
    published: '2026-04-20',
    status: 'read',
    supports: 'The street cry "Banh bao, banh bao day" as a familiar, widely recognised seller call. Text pattern only; no recording or person is reused.',
  }),
  visitquangnam_unverified: Object.freeze({
    url: 'https://www.visitquangnam.com/experiences/food/discover-quang-nams-delicious-mi-quang/',
    publisher: 'Visit Quang Nam',
    author: null,
    published: null,
    status: 'blocked',
    supports: 'Nothing. HTTP 403 from Cloudflare on 2026-11-09 in a headless browser, matching the BRIEF note. Do not cite.',
  }),
  project_brief: Object.freeze({
    url: 'docs/miquang-v2/BRIEF.md',
    publisher: 'Chill Night Da Nang project, owner direction',
    author: null,
    published: '2026-11-09',
    status: 'internal',
    supports: 'All fictional rules: shared three lives, ghost tourists, shops of the dead, altar at Cau Rong, offering win condition.',
  }),
  project_contract: Object.freeze({
    url: 'docs/miquang-v2/CONTRACT.md',
    publisher: 'Chill Night Da Nang project, contract revision 1',
    author: null,
    published: '2026-11-09',
    status: 'internal',
    supports: 'Item IDs, shop and cooking authority boundaries, fuel alternatives.',
  }),
});
