// Shortlist of downloadable models for each character/item, from the public
// Sketchfab search API (licence, polycount, thumbnail) and the Poly Haven CC0
// catalogue. Nothing is downloaded: the output is a board to review before any
// asset is fetched or integrated.
//
//   node tools/model-candidates.mjs [outDir]
import { writeFile, mkdir } from 'node:fs/promises';

const OUT = process.argv[2] || 'realism-upgrade/02-models';
const UA = 'noclip-backrooms-model-shortlist/1.0 (local game-art research)';
// Licences that allow use in a commercial game build (NC/ND excluded).
const OK_LICENCES = /^(CC0|CC Attribution|CC Attribution-ShareAlike|Free Standard)$/i;

const SUBJECTS = [
  { id: 'player', label: 'Người chơi (người Việt, đồ thường ngày, rig)', queries: ['asian man casual', 'asian woman casual', 'man casual animated', 'male full body scan', 'female full body scan'], maxFaces: 80000 },
  { id: 'ghost', label: 'Ma nữ áo dài trắng (tóc dài, rig)', queries: ['ao dai', 'vietnamese woman ao dai', 'female ghost long hair white dress rigged'], maxFaces: 120000 },
  { id: 'water-bottle', label: 'Chai nước nhựa', queries: ['plastic water bottle', 'pet bottle water label'], maxFaces: 20000 },
  { id: 'cash', label: 'Tiền giấy (polymer, mệnh giá nhỏ)', queries: ['banknote', 'paper money bill', 'folded banknote'], maxFaces: 10000 },
  { id: 'map', label: 'Bản đồ giấy gấp', queries: ['folded paper map', 'old folded map'], maxFaces: 20000 },
  { id: 'wet-bag', label: 'Túi vải/ba lô ướt', queries: ['canvas tote bag', 'small backpack low poly pbr', 'shoulder bag'], maxFaces: 30000 },
  { id: 'ticket', label: 'Vé giấy', queries: ['paper ticket', 'ferry ticket', 'ticket stub'], maxFaces: 5000 },
  { id: 'hairpin', label: 'Kẹp tóc bạc có hoa', queries: ['hairpin', 'hair clip', 'kanzashi', 'hair stick'], maxFaces: 20000 },
  { id: 'lantern', label: 'Đèn hoa đăng (hoa sen giấy)', queries: ['lotus lantern', 'floating lotus lantern', 'paper lantern candle'], maxFaces: 20000 },
  { id: 'incense', label: 'Nhang/bát hương', queries: ['incense sticks burner', 'incense pot'], maxFaces: 20000 },
  { id: 'bicycle', label: 'Xe đạp thuê (city bike có giỏ)', queries: ['city bicycle basket', 'dutch bike'], maxFaces: 80000 },
  { id: 'vending-machine', label: 'Máy bán nước', queries: ['vending machine drinks'], maxFaces: 40000 },
  { id: 'altar', label: 'Am thờ/miếu nhỏ ven đường', queries: ['vietnamese altar', 'street shrine asia', 'spirit house shrine'], maxFaces: 60000 },
  { id: 'boat', label: 'Thuyền gỗ bến đò', queries: ['wooden boat', 'rowing boat', 'basket boat'], maxFaces: 60000 },
  { id: 'scooter', label: 'Xe máy tay ga', queries: ['scooter', 'underbone motorbike', 'honda wave'], maxFaces: 80000 },
];
// Poly Haven CC0 assets that fit Đà Nẵng street dressing (verified names in the API).
const POLYHAVEN = {
  'street-dressing': [
    'plastic_monobloc_chair_01',
    'plastic_crate_01',
    'plastic_crate_02',
    'rollershutter_door',
    'rollershutter_window_01',
    'modular_electricity_poles',
    'modular_electric_cables',
    'utility_box_01',
    'power_box_01',
    'metal_trash_can',
    'trashbag',
    'water_manhole_cover',
    'potted_plant_01',
    'planter_pot_clay',
    'street_lamp_01',
    'concrete_road_barrier',
    'security_camera_01',
  ],
  'player-torch': ['small_plastic_torch', 'pastic_torch_6v', 'vintage_flashlight', 'signal_flashlight'],
  boat: ['ship_pinnace'],
  'ferry-crate': ['wooden_crate_01', 'old_military_crate', 'wooden_military_crate'],
  incense: ['brass_pot_01', 'ceramic_pot', 'brass_candleholders'],
  ticket: ['postcard_set_01'],
};

const get = async (url) => {
  for (let i = 0; i < 5; i++) {
    const r = await fetch(url, { headers: { 'User-Agent': UA } });
    if (r.ok) return r.json();
    await new Promise((s) => setTimeout(s, 3000 * (i + 1)));
  }
  throw new Error(`fetch failed ${url}`);
};

await mkdir(OUT, { recursive: true });
const out = { createdAt: new Date().toISOString(), note: 'Not downloaded. Licence and polycount from the Sketchfab search API; verify on each page before use.', subjects: [] };
for (const s of SUBJECTS) {
  const seen = new Map();
  for (const q of s.queries) {
    const j = await get(`https://api.sketchfab.com/v3/search?type=models&downloadable=true&count=24&sort_by=-likeCount&q=${encodeURIComponent(q)}`);
    for (const r of j.results || []) {
      const lic = r.license?.label || '';
      // Scans far over budget stay as references (flagged); only absurd sizes are dropped.
      if (seen.has(r.uid) || !OK_LICENCES.test(lic) || r.faceCount > s.maxFaces * 30) continue;
      const thumb = [...(r.thumbnails?.images || [])].sort((a, b) => Math.abs(a.width - 480) - Math.abs(b.width - 480))[0]?.url;
      seen.set(r.uid, {
        name: r.name,
        url: r.viewerUrl,
        author: r.user?.username,
        licence: lic,
        faces: r.faceCount,
        animations: r.animationCount,
        likes: r.likeCount,
        gltfMB: r.archives?.gltf?.size ? +(r.archives.gltf.size / 1048576).toFixed(1) : null,
        thumb,
        overBudget: r.faceCount > s.maxFaces,
        query: q,
      });
    }
    await new Promise((x) => setTimeout(x, 800));
  }
  const list = [...seen.values()].sort((a, b) => a.overBudget - b.overBudget || b.likes - a.likes).slice(0, 10);
  out.subjects.push({ id: s.id, label: s.label, faceBudget: s.maxFaces, sketchfab: list, polyhaven: [] });
  console.log(`${s.id}: ${list.length}`);
}
const ph = await get('https://api.polyhaven.com/assets?t=models');
for (const [id, names] of Object.entries(POLYHAVEN)) {
  let subj = out.subjects.find((x) => x.id === id);
  if (!subj) out.subjects.push((subj = { id, label: id === 'street-dressing' ? 'Đồ phố (ghế nhựa, cửa cuốn, cột điện, dây điện…)' : 'Đèn pin cầm tay', faceBudget: null, sketchfab: [], polyhaven: [] }));
  for (const n of names) {
    const a = ph[n];
    if (!a) continue;
    subj.polyhaven.push({ name: a.name, url: `https://polyhaven.com/a/${n}`, licence: 'CC0', faces: a.polycount ?? null, thumb: `https://cdn.polyhaven.com/asset_img/thumbs/${n}.png?width=480`, authors: Object.keys(a.authors || {}).join(', ') });
  }
}
await writeFile(`${OUT}/candidates.json`, JSON.stringify(out, null, 1));

// Review board: one row per subject, thumbnails link to the source page.
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const card = (c) =>
  `<a class="card${c.overBudget ? ' over' : ''}" href="${esc(c.url)}" target="_blank" rel="noopener"><img loading="lazy" src="${esc(c.thumb)}" alt=""><b>${esc(c.name)}</b><span>${esc(c.licence)} · ${c.faces ? `${(c.faces / 1000).toFixed(1)}k tam giác` : '? tam giác'}${c.animations ? ` · ${c.animations} anim` : ''}${c.gltfMB ? ` · ${c.gltfMB} MB` : ''}</span><span>${esc(c.author || c.authors || '')}</span></a>`;
const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ứng viên model</title>
<style>:root{--bg:#f4f3ef;--fg:#1d1f22;--mut:#5f646b;--card:#fff;--line:#d9d6cf;--warn:#a1461a}
@media (prefers-color-scheme:dark){:root{--bg:#141517;--fg:#e8e6e1;--mut:#9aa0a6;--card:#1e2023;--line:#33363a;--warn:#f0a070}}
body{margin:0;padding:24px 16px;background:var(--bg);color:var(--fg);font:14px/1.45 system-ui,sans-serif}h1{font-size:22px;margin:0 0 4px}p{color:var(--mut);max-width:70ch}
section{margin:28px 0}h2{font-size:17px;margin:0 0 8px}.row{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px}
.card{display:flex;flex-direction:column;gap:3px;background:var(--card);border:1px solid var(--line);border-radius:8px;padding:8px;color:inherit;text-decoration:none}
.card img{width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:5px;background:var(--line)}.card span{color:var(--mut);font-size:12px}.card.over{border-color:var(--warn)}.card.over b::after{content:" · vượt ngân sách";color:var(--warn);font-weight:400;font-size:12px}</style>
<h1>Ứng viên model nhân vật và item</h1><p>Tạo ${esc(out.createdAt.slice(0, 10))}. Chưa tải model nào. Giấy phép/số tam giác lấy từ API công khai; phải đọc lại trang gốc trước khi tải. Viền cam: vượt ngân sách tam giác của mục đó.</p>
${out.subjects.map((s) => `<section><h2>${esc(s.label)}${s.faceBudget ? ` <small style="color:var(--mut);font-weight:400">ngân sách ≤ ${s.faceBudget / 1000}k tam giác</small>` : ''}</h2><div class="row">${[...s.sketchfab, ...s.polyhaven].map(card).join('') || '<p>Không có ứng viên phù hợp giấy phép.</p>'}</div></section>`).join('')}`;
await writeFile(`${OUT}/board.html`, html);
console.log('done');
