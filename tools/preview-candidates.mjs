// Renders every downloaded candidate model (tools/fetch-candidates.mjs) in the
// baseline studio — next to the object it would replace, at real size — and in
// the night scene at that object's spot. Writes previews + index.html so each
// candidate can be judged before any runtime change.
//
//   npm run dev -- --port 5179 --strictPort
//   PLAYWRIGHT_MODULE=/abs/playwright/index.mjs node tools/preview-candidates.mjs
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { browser, boot, JPEG } from './game-harness.mjs';

const ROOT = 'realism-upgrade/02-models/candidates';
const OUT = 'realism-upgrade/02-models/previews';
// What each subject replaces in the game, and how to scale files whose units are
// unknown (Sketchfab). Poly Haven assets are already in metres (fit: null).
const SUBJECTS = {
  'player-torch': { fit: null, scaleRef: true },
  incense: { fit: null, pairKind: 'shrine-incense' },
  ticket: { fit: null, pairKind: 'wet-bag' },
  'ferry-crate': { fit: null, pairKind: 'ferry-crate', scaleRef: true },
  'street-dressing': { fit: null, scaleRef: true },
  'player-reference': { fit: { axis: 'y', size: 1.75 }, scaleRef: true },
  'ghost-aodai-garment': { fit: { axis: 'y', size: 1.35 }, scaleRef: true },
  'water-bottle': { fit: { axis: 'y', size: 0.22 }, pairKind: 'drop-water' },
  'wet-bag': { fit: { axis: 'max', size: 0.4 }, pairKind: 'wet-bag' },
  lantern: { fit: { axis: 'max', size: 0.26 }, pairKind: 'paper-lantern' },
  'vending-machine': { fit: { axis: 'y', size: 1.83 }, pairKind: 'vending-machine', scaleRef: true },
  altar: { fit: { axis: 'y', size: 1.4 }, pairKind: 'shrine-incense', scaleRef: true },
  bicycle: { fit: { axis: 'y', size: 1.05 }, pairKind: 'rental-bike', scaleRef: true },
  boat: { fit: { axis: 'max', size: 4 }, pairKind: 'ferry-boat', scaleRef: true },
  'cash-reference': { fit: { axis: 'max', size: 0.16 }, pairKind: 'drop-cash' },
  'map-reference': { fit: { axis: 'max', size: 0.4 }, pairKind: 'drop-map' },
};

async function findModel(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      const hit = await findModel(p);
      if (hit) return hit;
    } else if (/\.(gltf|glb)$/i.test(e.name)) return p;
  }
  return null;
}

const items = [];
for (const subject of await readdir(ROOT).catch(() => [])) {
  if (subject.startsWith('.') || !SUBJECTS[subject]) continue;
  for (const asset of await readdir(join(ROOT, subject))) {
    const dir = join(ROOT, subject, asset);
    const model = await findModel(dir).catch(() => null);
    if (!model) continue;
    const licence = JSON.parse(await readFile(join(dir, 'LICENCE.json'), 'utf8').catch(() => '{}'));
    items.push({ subject, asset, model, licence, ...SUBJECTS[subject] });
  }
}
console.log(`${items.length} candidates`);

const { page, errors } = await boot('high');
const results = [];
for (const it of items) {
  const base = `${OUT}/${it.subject}`;
  await mkdir(base, { recursive: true });
  const r = { subject: it.subject, asset: it.asset, licence: it.licence, images: {} };
  try {
    r.stats = await page.evaluate((url) => __bl.loadCandidate(url), '/' + it.model.split('/').map(encodeURIComponent).join('/'));
    for (const view of ['detail', 'compare']) {
      await page.evaluate((o) => __bl.candidateStudio(o), { fit: it.fit, pairKind: it.pairKind, scaleRef: it.scaleRef, view });
      const path = `${base}/${it.asset}-studio-${view}.jpg`;
      await page.screenshot({ path, ...JPEG });
      await page.evaluate(() => __bl.cleanup());
      r.images[`studio-${view}`] = relative(OUT, path);
    }
    const night = await page.evaluate((o) => __bl.candidateNight(o), { fit: it.fit, pairKind: it.pairKind });
    if (night) {
      const path = `${base}/${it.asset}-night.jpg`;
      await page.screenshot({ path, ...JPEG });
      r.images.night = relative(OUT, path);
    }
    await page.evaluate(() => __bl.cleanup());
  } catch (e) {
    r.error = String(e.message || e).slice(0, 300);
    await page.evaluate(() => __bl.cleanup()).catch(() => {});
  }
  results.push(r);
  console.log(`${it.subject}/${it.asset}: ${r.error ? 'ERROR ' + r.error : `${r.stats.tris} tris, ${r.stats.textures} tex ≤${r.stats.maxTex}px`}`);
}
await page.close();
await browser.close();
await writeFile(`${OUT}/report.json`, JSON.stringify({ createdAt: new Date().toISOString(), errors, results }, null, 1));

// Review page
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const bySubject = {};
for (const r of results) (bySubject[r.subject] ||= []).push(r);
const html = `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Xem trước ứng viên</title>
<style>:root{--bg:#f3f2ee;--fg:#1c1e21;--mut:#60656c;--card:#fff;--line:#d8d5ce;--acc:#8a4b14;--bad:#b3261e}
@media (prefers-color-scheme:dark){:root{--bg:#121315;--fg:#e7e5e0;--mut:#9aa0a6;--card:#1c1e21;--line:#31343a;--acc:#e3a35f;--bad:#f2b8b5}}
*{box-sizing:border-box}body{margin:0;padding:20px 16px;background:var(--bg);color:var(--fg);font:14px/1.45 system-ui,sans-serif}
h1{font-size:22px;margin:0 0 6px}p{color:var(--mut);max-width:80ch}h2{font-size:17px;margin:28px 0 8px}
.c{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:10px;margin:10px 0}
.imgs{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:6px}img{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:4px;background:#000}
.m{color:var(--mut);font-size:12px}a{color:var(--acc)}.err{color:var(--bad)}</style>
<h1>Xem trước ứng viên model</h1><p>Ảnh 1: ứng viên cận cảnh, ánh sáng trung tính. Ảnh 2: trái = vật hiện tại trong game (cùng tỷ lệ), phải = ứng viên; người 1,75 m làm thước đo khi có. Đêm: ứng viên thay vào đúng chỗ vật hiện tại, đèn pin bật, tầm mắt 1,7 m. Ảnh baseline: <a href="../../00-baseline/index.html">00-baseline</a>.</p>
${Object.entries(bySubject)
  .map(
    ([s, list]) =>
      `<h2>${esc(s)}</h2>${list
        .map(
          (r) =>
            `<div class="c"><b>${esc(r.licence.name || r.asset)}</b> <span class="m">· ${esc(r.licence.licence)} · ${r.licence.source ? `<a href="${esc(r.licence.source)}" target="_blank" rel="noopener">nguồn</a>` : ''}${r.licence.author || r.licence.authors ? ` · ${esc(r.licence.author || r.licence.authors.join(', '))}` : ''}</span>
<div class="m">${r.stats ? `${r.stats.tris.toLocaleString('vi-VN')} tam giác · ${r.stats.meshes} mesh · ${r.stats.materials} vật liệu · ${r.stats.textures} texture (lớn nhất ${r.stats.maxTex}px)${r.stats.skinned ? ' · có rig' : ''}${r.stats.animations ? ` · ${r.stats.animations} animation` : ''} · kích thước gốc ${r.stats.size.join(' × ')}` : ''}</div>
${r.error ? `<div class="err">Lỗi: ${esc(r.error)}</div>` : ''}<div class="imgs">${Object.values(r.images)
              .map((p) => `<img loading="lazy" src="${esc(p)}" alt="">`)
              .join('')}</div></div>`,
        )
        .join('')}`,
  )
  .join('')}</html>`;
await writeFile(`${OUT}/index.html`, html);
console.log(`wrote ${OUT}/index.html; page errors: ${errors.length}`);
