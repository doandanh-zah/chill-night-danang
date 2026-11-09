// Gallery for one capture made by capture-baseline.mjs, or a before/after
// comparison of two captures taken with the same shots.json.
//
//   node tools/baseline-report.mjs realism-upgrade/00-baseline
//   node tools/baseline-report.mjs realism-upgrade/00-baseline realism-upgrade/04-verification/after-2026-xx-xx
//
// Writes index.html (and perf.md) into the last directory given.
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { relative, join } from 'node:path';

const [beforeDir, afterDir] = process.argv.slice(2);
if (!beforeDir) throw new Error('usage: baseline-report.mjs <captureDir> [afterDir]');
const outDir = afterDir || beforeDir;
const load = async (d) => JSON.parse(await readFile(join(d, 'report.json'), 'utf8'));
const before = await load(beforeDir);
const after = afterDir ? await load(afterDir) : null;
const shots = JSON.parse(await readFile(join(beforeDir, 'shots.json'), 'utf8'));

async function walk(dir, base = dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p, base)));
    else if (e.name.endsWith('.jpg')) out.push(relative(base, p));
  }
  return out.sort();
}
const imgsBefore = await walk(beforeDir);
const imgsAfter = afterDir ? new Set(await walk(afterDir)) : null;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const rel = (dir, p) => relative(outDir, join(dir, p));

// ---- performance table
// Vietnamese number style throughout (1.234,5).
const fmt = (v, d = 1) => (v === null || v === undefined ? '—' : typeof v === 'number' ? v.toLocaleString('vi-VN', { maximumFractionDigits: d }) : v);
const delta = (a, b) => (typeof a === 'number' && typeof b === 'number' && a ? `${b >= a ? '+' : ''}${(((b - a) / a) * 100).toFixed(0)}%` : '');
const metrics = (q) => [
  ['Thời gian tới màn hình tiêu đề, bản build (ms)', q.prodLoad?.titleMs],
  ['Bấm Chơi đơn → vào game, bản build (ms)', q.prodLoad?.soloStartMs],
  ['Dung lượng tải, bản build (MB truyền / MB giải nén)', q.prodLoad ? `${fmt(q.prodLoad.transferMB, 2)} / ${fmt(q.prodLoad.decodedMB, 2)}` : null],
  ['Bộ nhớ JS heap sau khi vào game (MB)', q.env.heapMB],
  ['Bộ nhớ JS heap sau toàn bộ lượt chụp (MB)', q.envAfter?.heapMB],
  ['Geometry / texture trên GPU sau lượt chụp', q.envAfter ? `${q.envAfter.memory.geometries} / ${q.envAfter.memory.textures}` : null],
  ['Shader program', q.envAfter?.programs],
  ['Tuyến cố định: thời gian dựng khung p50 (ms)', q.route?.renderMs.p50],
  ['Tuyến cố định: p95 (ms)', q.route?.renderMs.p95],
  ['Tuyến cố định: p50 từng lượt (ms)', q.route?.runs ? q.route.runs.map((r) => fmt(r.p50)).join(' · ') : null],
  ['Tuyến cố định: p99 / max (ms)', q.route ? `${fmt(q.route.renderMs.p99)} / ${fmt(q.route.renderMs.max)}` : null],
  ['Tuyến cố định: draw call p50 / max', q.route ? `${q.route.calls.p50} / ${q.route.calls.max}` : null],
  ['Tuyến cố định: tam giác p50 / max', q.route ? `${fmt(q.route.triangles.p50, 0)} / ${fmt(q.route.triangles.max, 0)}` : null],
  ['Vòng lặp thật (giới hạn 60 fps): khung p50 / p95 (ms)', q.liveLoop ? `${fmt(q.liveLoop.frameMs.p50)} / ${fmt(q.liveLoop.frameMs.p95)}` : null],
];
let md = `# Hiệu năng${after ? ' trước–sau' : ''}\n\n${esc(before.conditions)}\n\n`;
for (const quality of Object.keys(before.qualities)) {
  const b = before.qualities[quality],
    a = after?.qualities[quality];
  md += `## ${quality === 'high' ? 'Chất lượng Cao' : 'Chất lượng Thấp'} — ${b.env.gpu}, canvas ${b.env.canvas.join('×')}\n\n`;
  md += after ? '| Chỉ số | Trước | Sau | Thay đổi |\n|---|---:|---:|---:|\n' : '| Chỉ số | Giá trị |\n|---|---:|\n';
  const mb = metrics(b),
    ma = a ? metrics(a) : null;
  mb.forEach(([k, v], i) => (md += after ? `| ${k} | ${fmt(v)} | ${fmt(ma[i][1])} | ${delta(v, ma[i][1])} |\n` : `| ${k} | ${fmt(v)} |\n`));
  // Heaviest cameras (render time), useful as the per-shot budget reference.
  const top = Object.entries(b.shots)
    .sort((x, y) => y[1].renderMs.p50 - x[1].renderMs.p50)
    .slice(0, 8);
  md += `\nGóc nặng nhất (p50 ms · draw call · tam giác):\n\n`;
  for (const [id, s] of top) md += `- \`${id}\`: ${s.renderMs.p50} ms · ${s.draw.calls} · ${fmt(s.draw.triangles, 0)}${a?.shots[id] ? ` → sau: ${a.shots[id].renderMs.p50} ms · ${a.shots[id].draw.calls} · ${fmt(a.shots[id].draw.triangles, 0)}` : ''}\n`;
  md += '\n';
}
await writeFile(join(outDir, 'perf.md'), md);

// ---- gallery
const byId = Object.fromEntries(shots.map((s) => [s.id, s]));
const caption = (p) => {
  const id = p.split('/').pop().replace(/\.jpg$/, '');
  const s = byId[id];
  const q = Object.values(before.qualities).find((q) => q.shots?.[id]);
  const m = q?.shots[id];
  const sv = s?.latLon ? ` · <a href="https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${s.latLon.join(',')}&heading=${s.heading}&pitch=5&fov=80" target="_blank" rel="noopener">Street View</a>` : '';
  return `<b>${esc(s?.street || s?.label || id)}</b><span>${esc(p)}${m ? ` · ${m.renderMs.p50} ms · ${m.draw.calls} draw` : ''}${sv}</span>`;
};
const groups = new Map();
for (const p of imgsBefore) {
  const parts = p.split('/');
  const key = parts.slice(0, -1).join('/');
  (groups.get(key) || groups.set(key, []).get(key)).push(p);
}
const order = (k) => ['zones', 'streets', 'landmarks', 'characters', 'items'].findIndex((x) => k.startsWith(x));
const sections = [...groups]
  .sort((a, b) => order(a[0]) - order(b[0]) || a[0].localeCompare(b[0]))
  .map(([k, list]) => {
    const cards = list
      .map((p) => {
        const b = `<img loading="lazy" src="${esc(rel(beforeDir, p))}" alt="">`;
        const a = imgsAfter ? (imgsAfter.has(p) ? `<img loading="lazy" src="${esc(rel(afterDir, p))}" alt="">` : '<div class="miss">Không có ảnh sau</div>') : '';
        return `<figure class="${imgsAfter ? 'pair' : ''}">${imgsAfter ? `<div class="two">${b}${a}</div>` : b}<figcaption>${caption(p)}</figcaption></figure>`;
      })
      .join('');
    return `<section id="${esc(k)}"><h2>${esc(k)} <small>${list.length}</small></h2><div class="grid">${cards}</div></section>`;
  });
const nav = [...groups.keys()].sort((a, b) => order(a) - order(b) || a.localeCompare(b)).map((k) => `<a href="#${esc(k)}">${esc(k)}</a>`).join('');
const html = `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${after ? 'So sánh trước sau' : 'Baseline hình ảnh'}</title>
<style>:root{--bg:#f3f2ee;--fg:#1c1e21;--mut:#60656c;--card:#fff;--line:#d8d5ce;--acc:#8a4b14}
@media (prefers-color-scheme:dark){:root{--bg:#121315;--fg:#e7e5e0;--mut:#9aa0a6;--card:#1c1e21;--line:#31343a;--acc:#e3a35f}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.45 system-ui,sans-serif}
header{padding:20px 16px 8px}h1{font-size:22px;margin:0}header p{color:var(--mut);margin:6px 0;max-width:80ch}
nav{position:sticky;top:0;z-index:2;background:var(--bg);border-bottom:1px solid var(--line);padding:8px 16px;display:flex;gap:6px;overflow-x:auto;white-space:nowrap}
nav a{color:var(--acc);text-decoration:none;padding:2px 8px;border:1px solid var(--line);border-radius:99px;font-size:12px}
section{padding:8px 16px 20px}h2{font-size:16px;margin:16px 0 8px}h2 small{color:var(--mut);font-weight:400}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:10px}.pair{grid-column:span 2}@media (max-width:700px){.pair{grid-column:span 1}}
figure{margin:0;background:var(--card);border:1px solid var(--line);border-radius:8px;overflow:hidden}img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;background:#000}
.two{display:grid;grid-template-columns:1fr 1fr;gap:2px}.miss{display:grid;place-items:center;color:var(--mut);aspect-ratio:16/9}
figcaption{padding:6px 8px;display:flex;flex-direction:column;gap:2px}figcaption span{color:var(--mut);font-size:12px;word-break:break-all}figcaption a{color:var(--acc)}
pre{white-space:pre-wrap;background:var(--card);border:1px solid var(--line);border-radius:8px;padding:12px;font-size:12px;overflow-x:auto}</style>
<header><h1>${after ? 'So sánh trước–sau cùng góc máy' : 'Baseline hình ảnh trước nâng cấp'}</h1><p>Seed ${before.seed}, map ${esc(Object.values(before.qualities)[0].env.mapVersion)}, chụp ${esc(before.createdAt.slice(0, 16).replace('T', ' '))} UTC${after ? ` · sau: ${esc(after.createdAt.slice(0, 16).replace('T', ' '))} UTC` : ''}. ${imgsBefore.length} ảnh. Ảnh phố/landmark: ban đêm như trong game, đèn pin tắt. Studio: ánh sáng trung tính để đánh giá model. Night: đèn pin bật, tầm mắt người chơi.${after ? ' Mỗi cặp: trái = trước, phải = sau.' : ''}</p></header>
<nav>${nav}<a href="#perf">hiệu năng</a></nav>${sections.join('')}
<section id="perf"><h2>Hiệu năng</h2><pre>${esc(md)}</pre></section></html>`;
await writeFile(join(outDir, 'index.html'), html);
console.log(`wrote ${join(outDir, 'index.html')} and perf.md (${imgsBefore.length} images)`);
