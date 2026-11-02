// Reference index for the realism upgrade: for every street camera in shots.json,
// list geotagged Wikimedia Commons photos nearby (date, author, licence), the
// Google Street View link at the same position/heading, and how much of the
// street's frontage is OSM-mapped vs procedural infill in the current layout.
// Survey columns (Street View date, storeys, roof, facade, setback) start empty
// and are marked THIẾU until someone fills them from the photos.
//
//   node tools/reference-index.mjs [shots.json] [outDir]
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const SHOTS = process.argv[2] || 'realism-upgrade/00-baseline/shots.json';
const OUT = process.argv[3] || 'realism-upgrade/01-references';
const RADIUS = 120;
const PACE_MS = 1500;
const UA = 'noclip-backrooms-reference-index/1.0 (local game-art research)';

const shots = JSON.parse(await readFile(SHOTS, 'utf8'));
const layout = JSON.parse(await readFile('public/assets/data/danang-streets.json', 'utf8'));
const map = JSON.parse(await readFile('public/assets/data/danang-map.json', 'utf8'));
await mkdir(OUT, { recursive: true });

const api = async (params) => {
  const url = `https://commons.wikimedia.org/w/api.php?format=json&formatversion=2&${new URLSearchParams(params)}`;
  // Commons rate-limits anonymous clients: one request at a time, backing off on 429.
  for (let attempt = 0; attempt < 8; attempt++) {
    await new Promise((s) => setTimeout(s, PACE_MS));
    const r = await fetch(url, { headers: { 'User-Agent': UA } });
    if (r.ok) return r.json();
    const wait = (+r.headers.get('retry-after') || 20 * (attempt + 1)) * 1000;
    await new Promise((s) => setTimeout(s, wait));
  }
  throw new Error(`Commons API failed: ${url}`);
};

// ---- Commons: a few bounding-box searches (subdivided when a box hits the 500
// result cap) instead of one request per camera; distances are computed locally.
const O = map.origin,
  rDeg = (6378137 * Math.PI) / 180;
const toLatLon = (x, z) => [O.lat - (z - O.z) / rDeg, O.lon + (x - O.x) / (rDeg * Math.cos((O.lat * Math.PI) / 180))];
const files = new Map(); // title -> { lat, lon, meta }
async function box(x0, z0, x1, z1, depth = 0) {
  const [top, left] = toLatLon(x0, z0),
    [bottom, right] = toLatLon(x1, z1);
  const j = await api({ action: 'query', list: 'geosearch', gsbbox: `${top}|${left}|${bottom}|${right}`, gsnamespace: 6, gslimit: 500 });
  const list = j.query?.geosearch || [];
  if (list.length >= 500 && depth < 4) {
    const mx = (x0 + x1) / 2,
      mz = (z0 + z1) / 2;
    for (const [a, b, c, d] of [[x0, z0, mx, mz], [mx, z0, x1, mz], [x0, mz, mx, z1], [mx, mz, x1, z1]]) await box(a, b, c, d, depth + 1);
    return;
  }
  for (const g of list) if (!files.has(g.title)) files.set(g.title, { lat: g.lat, lon: g.lon, meta: null });
}
// The play area plus a margin, and the scenery landmarks outside it.
const pts = shots.map((s) => s.target || s.pos).concat(shots.map((s) => s.pos));
const xs = pts.map((p) => p[0]),
  zs = pts.map((p) => p[2]);
const [bx0, bx1, bz0, bz1] = [Math.min(...xs) - 200, Math.max(...xs) + 200, Math.min(...zs) - 200, Math.max(...zs) + 200];
const step = 800;
for (let x = bx0; x < bx1; x += step) for (let z = bz0; z < bz1; z += step) await box(x, z, Math.min(bx1, x + step), Math.min(bz1, z + step));
const project = (lat, lon) => [O.x + (lon - O.lon) * rDeg * Math.cos((O.lat * Math.PI) / 180), O.z + (O.lat - lat) * rDeg];
const nearby = (x, z, radius) =>
  [...files]
    .map(([title, f]) => {
      const [fx, fz] = project(f.lat, f.lon);
      return { title, dist: Math.round(Math.hypot(fx - x, fz - z)) };
    })
    .filter((f) => f.dist <= radius)
    .sort((a, b) => a.dist - b.dist);
const near = new Map(shots.filter((s) => s.kind === 'street').map((s) => [s.id, nearby(s.pos[0], s.pos[2], RADIUS)]));
// Metadata only for files that end up near a camera or landmark.
const wanted = new Set([...near.values()].flat().map((n) => n.title));
for (const s of shots.filter((s) => s.kind === 'landmark' && s.id.endsWith('-wide'))) for (const n of nearby(s.target[0], s.target[2], 300)) wanted.add(n.title);
const titles = [...wanted];
for (let i = 0; i < titles.length; i += 50) {
  const j = await api({ action: 'query', prop: 'imageinfo', iiprop: 'url|extmetadata|size', iiextmetadatafilter: 'DateTimeOriginal|DateTime|LicenseShortName|Artist|ImageDescription', titles: titles.slice(i, i + 50).join('|') });
  for (const p of j.query?.pages || []) {
    const ii = p.imageinfo?.[0];
    const m = ii?.extmetadata || {};
    const strip = (v) => (v?.value || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    const f = files.get(p.title);
    if (f)
      f.meta = {
        title: p.title,
        page: ii?.descriptionurl,
        date: strip(m.DateTimeOriginal).slice(0, 19) || null,
        uploaded: strip(m.DateTime).slice(0, 10) || null,
        licence: strip(m.LicenseShortName) || null,
        author: strip(m.Artist).slice(0, 80) || null,
        description: strip(m.ImageDescription).slice(0, 160) || null,
        size: ii ? [ii.width, ii.height] : null,
      };
  }
}
const yearOf = (f) => +(f?.date || f?.uploaded || '').match(/(19|20)\d\d/)?.[0] || null;

// ---- Frontage composition per street: OSM-mapped vs infill, and known heights.
const roadsByName = new Map();
for (const r of map.roads) if (r.name && !r.bridge) (roadsByName.get(r.name) || roadsByName.set(r.name, []).get(r.name)).push(r);
const segDist = (p, a, b) => {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
};
const all = [...layout.buildings.map((b) => ({ ...b, src: 'osm' })), ...layout.infill.map((b) => ({ ...b, src: 'infill' }))];
const grid = new Map();
for (const b of all) {
  const [x, z] = b.points[0];
  const k = `${Math.floor(x / 50)},${Math.floor(z / 50)}`;
  (grid.get(k) || grid.set(k, []).get(k)).push(b);
}
const frontCache = new Map();
function frontage(street, names = [street]) {
  if (frontCache.has(street)) return frontCache.get(street);
  const roads = names.flatMap((n) => roadsByName.get(n) || []);
  const seen = new Set();
  const out = { osm: 0, infill: 0, levelsTagged: 0, heightTagged: 0, gameStoreys: [] };
  for (const r of roads) {
    const reach = (r.width || 6) / 2 + 9; // half road + sidewalk + setback + slack
    for (let i = 1; i < r.points.length; i++) {
      const a = r.points[i - 1],
        b = r.points[i];
      for (let gx = Math.floor((Math.min(a[0], b[0]) - reach) / 50); gx <= Math.floor((Math.max(a[0], b[0]) + reach) / 50); gx++)
        for (let gz = Math.floor((Math.min(a[1], b[1]) - reach) / 50); gz <= Math.floor((Math.max(a[1], b[1]) + reach) / 50); gz++)
          for (const bd of grid.get(`${gx},${gz}`) || []) {
            if (seen.has(bd.id) || !bd.points.some((p) => segDist(p, a, b) <= reach)) continue;
            seen.add(bd.id);
            out[bd.src]++;
            if (bd.heightSource === 'building:levels') out.levelsTagged++;
            if (bd.heightSource === 'height') out.heightTagged++;
            // Same rule as building-massing.js (3.3 m storeys; hash fallback 3–6 storeys).
            if (bd.height) out.gameStoreys.push(bd.height / 3.3);
          }
    }
  }
  frontCache.set(street, out);
  return out;
}

// ---- Street View capture dates read off the viewer (streetview-dates.json, optional):
// { shotId: { date: 'thg M YYYY', pano, offset_m } } — offset = distance from the camera to the pano.
const sv = await readFile(`${OUT}/streetview-dates.json`, 'utf8').then(JSON.parse, () => ({}));
const svDate = (d) => {
  const m = d?.match(/thg (\d+) (\d{4})/);
  return m ? `${m[2]}-${m[1].padStart(2, '0')}` : null;
};
// ---- Rows
const svUrl = (s) => `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${s.latLon.join(',')}&heading=${s.heading}&pitch=5&fov=80`;
const rows = [];
for (const s of shots.filter((s) => s.kind === 'street')) {
  const f = frontage(s.street, s.streetNames);
  const ph = (near.get(s.id) || []).map((n) => ({ ...n, ...files.get(n.title)?.meta })).sort((a, b) => (yearOf(b) || 0) - (yearOf(a) || 0));
  const years = ph.map(yearOf).filter(Boolean);
  const total = f.osm + f.infill;
  rows.push({
    zone: s.zone,
    street: s.street,
    shot_id: s.id,
    baseline_image: `../00-baseline/streets/${s.zone}/high/${s.id}.jpg`,
    lat: s.latLon[0],
    lon: s.latLon[1],
    heading: s.heading,
    street_view_url: svUrl(s),
    commons_within_120m: ph.length,
    commons_newest_year: years.length ? Math.max(...years) : '',
    commons_oldest_year: years.length ? Math.min(...years) : '',
    commons_top: ph
      .slice(0, 3)
      .map((p) => `${p.page || p.title} (${p.date?.slice(0, 10) || p.uploaded || '?'}; ${p.licence || '?'}; ${p.dist} m)`)
      .join(' | '),
    fronting_buildings: total,
    fronting_osm: f.osm,
    fronting_infill: f.infill,
    infill_share: total ? +(f.infill / total).toFixed(2) : '',
    osm_levels_or_height_tagged: f.levelsTagged + f.heightTagged,
    sv_capture_date: svDate(sv[s.id]?.date) || (sv[s.id] ? 'không có Street View' : 'THIẾU'),
    sv_offset_m: sv[s.id]?.offset_m ?? '',
    sv_pano: sv[s.id]?.pano ?? '',
    // 'user' = photo sphere uploaded by a user, not Google's car; check quality before relying on it.
    sv_source: sv[s.id]?.pano_kind ?? '',
    storeys_observed: 'THIẾU',
    roof: 'THIẾU',
    facade: 'THIẾU',
    setback_m: 'THIẾU',
    confidence: 'chưa có nguồn',
    notes: '',
  });
}
const csv = (rows) => {
  const cols = Object.keys(rows[0]);
  const esc = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  return '﻿' + [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c] ?? '')).join(','))].join('\n') + '\n';
};
await writeFile(`${OUT}/street-catalog.csv`, csv(rows));

// Landmarks: Commons photos around the landmark camera targets.
const lmRows = [];
for (const s of shots.filter((s) => s.kind === 'landmark' && s.id.endsWith('-wide'))) {
  const [lat, lon] = toLatLon(s.target[0], s.target[2]);
  const list = nearby(s.target[0], s.target[2], 300).map((n) => ({ ...n, ...files.get(n.title)?.meta }));
  const years = list.map(yearOf).filter(Boolean);
  lmRows.push({
    id: s.id.replace(/-wide$/, ''),
    label: s.label,
    lat: +lat.toFixed(6),
    lon: +lon.toFixed(6),
    baseline_images: `../00-baseline/landmarks/high/${s.id}.jpg ; ../00-baseline/landmarks/high/${s.id.replace(/-wide$/, '-eye')}.jpg`,
    commons_within_300m: list.length,
    commons_newest_year: years.length ? Math.max(...years) : '',
    commons_top: list.slice(0, 4).map((p) => `${p.page || p.title} (${p.date?.slice(0, 10) || p.uploaded || '?'}; ${p.licence || '?'}; ${p.dist} m)`).join(' | '),
    dimensions_source: 'THIẾU',
    notes: '',
  });
}
await writeFile(`${OUT}/landmark-catalog.csv`, csv(lmRows));

// Zone summary
const zones = {};
for (const r of rows) {
  const z = (zones[r.zone] ||= { streets: new Set(), shots: 0, withCommons: 0, photos: 0, newest: 0, fronting: 0, infill: 0, tagged: 0 });
  z.streets.add(r.street);
  z.shots++;
  if (r.commons_within_120m) z.withCommons++;
  z.photos += r.commons_within_120m;
  z.newest = Math.max(z.newest, +r.commons_newest_year || 0);
}
for (const [street] of frontCache) {
  const r = rows.find((x) => x.street === street);
  if (!r) continue;
  const f = frontCache.get(street),
    z = zones[r.zone];
  z.fronting += f.osm + f.infill;
  z.infill += f.infill;
  z.tagged += f.levelsTagged + f.heightTagged;
}
const summary = Object.fromEntries(Object.entries(zones).map(([k, z]) => [k, { ...z, streets: z.streets.size }]));
await writeFile(`${OUT}/commons-index.json`, JSON.stringify({ radiusM: RADIUS, createdAt: new Date().toISOString(), filesInArea: files.size, files: [...files.values()].filter((f) => f.meta).map((f) => ({ ...f.meta, lat: f.lat, lon: f.lon })), near: Object.fromEntries(near) }, null, 1));
await writeFile(`${OUT}/zone-summary.json`, JSON.stringify(summary, null, 1));
console.log(JSON.stringify(summary, null, 1));
console.log(`${rows.length} street rows, ${lmRows.length} landmarks, ${files.size} Commons files`);
