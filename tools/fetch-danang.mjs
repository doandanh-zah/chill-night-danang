// Owner authorised this OSM download on 2026-10-08. Never called by the game.
// node tools/fetch-danang.mjs [--offline | --api [--refresh]] — raw is local; derived database is ODbL.
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { lookup } from 'node:dns/promises';
import { buildInfill } from './infill.mjs';
const run = promisify(execFile);
const bbox = [16.035, 108.205, 16.085, 108.25];
const query = `[out:json][timeout:180];(way[highway](${bbox});way[building](${bbox});relation[building](${bbox});way[natural=water](${bbox});relation[natural=water](${bbox});way[waterway=riverbank](${bbox});way[leisure=park](${bbox});way[landuse](${bbox});way[man_made=pier](${bbox});nwr[tourism](${bbox});nwr[amenity=place_of_worship](${bbox});nwr[man_made=bridge](${bbox}););out geom;`;
await mkdir('raw', { recursive: true });
await mkdir('public/assets/data', { recursive: true });
if (process.argv.includes('--api')) {
  // Official OSM API fallback when Overpass is unavailable. Fetch only once,
  // followed by the complete river relation (the bbox has incomplete members).
  let address;
  try {
    address = (await lookup('api.openstreetmap.org', { family: 4 })).address;
  } catch {
    const res = await fetch('https://dns.google/resolve?name=api.openstreetmap.org&type=A');
    address = (await res.json()).Answer?.find((a) => a.type === 1)?.data;
  }
  if (!address || !/^[\d.]+$/.test(address)) throw new Error('Cannot resolve the official OSM API');
  // Existing raw files are kept (pass --refresh to re-download them). The
  // north strip was authorised on 2026-10-09 for the Novotel / Han towers area.
  const files = [
    ['map?bbox=108.216,16.044,108.241,16.077', 'raw/danang-osm.xml'],
    ['relation/1891359/full', 'raw/han-river.xml'],
    ['map?bbox=108.216,16.077,108.241,16.085', 'raw/danang-osm-north.xml'],
  ];
  for (const [path, file] of files) {
    const exists = await access(file).then(
      () => true,
      () => false,
    );
    if (exists && !process.argv.includes('--refresh')) continue;
    console.log(`Downloading https://api.openstreetmap.org/api/0.6/${path}`);
    await run('curl', [
      '--fail',
      '--silent',
      '--show-error',
      '--max-time',
      '60',
      '--resolve',
      `api.openstreetmap.org:443:${address}`,
      '--user-agent',
      'ChillNightDanang-map-builder/1.0 (https://chillnight.thezah.space; offline scenery)',
      `https://api.openstreetmap.org/api/0.6/${path}`,
      '--output',
      file,
    ]);
  }
  await run('python3', ['tools/osm-xml-to-json.py', ...files.map(([, file]) => file)]);
} else if (!process.argv.includes('--offline')) {
  const endpoint = process.env.DANANG_OVERPASS_URL || 'https://overpass-api.de/api/interpreter';
  console.log(`Fetching OSM from ${endpoint} within ${bbox.join(', ')}…`);
  const res = await fetch(`${endpoint}?${new URLSearchParams({ data: query })}`, {
    headers: { 'User-Agent': 'ChillNightDanang-map-builder/1.0 (https://chillnight.thezah.space; offline OSM game scenery)' },
    signal: AbortSignal.timeout(240000),
  });
  if (!res.ok) throw new Error(`Overpass ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const body = await res.text();
  const check = JSON.parse(body);
  if (check.remark) throw new Error(check.remark);
  if (!check.elements?.length) throw new Error('Empty OSM extract');
  await writeFile('raw/danang-osm.json', body);
}
const raw = await readFile('raw/danang-osm.json', 'utf8');
const osm = JSON.parse(raw);
// Tangent-plane projection around Dragon Bridge. x=east, z=south, metres.
const origin = { lat: 16.0611, lon: 108.22735, x: 800, z: 600 };
const r = 6378137,
  rad = Math.PI / 180;
const project = (p) => [
  Math.round((p.lon - origin.lon) * rad * r * Math.cos(origin.lat * rad) * 10) / 10 + origin.x,
  Math.round((origin.lat - p.lat) * rad * r * 10) / 10 + origin.z,
];
const ring = (g) => (g || []).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon)).map(project);
const closed = (p) => p.length >= 4 && Math.hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]) < 0.5;
function polygons(e, role = 'outer') {
  if (e.type === 'way') {
    const p = ring(e.geometry);
    return closed(p) ? [p] : [];
  }
  const chains = (e.members || [])
    .filter((m) => m.type === 'way' && (role === 'inner' ? m.role === 'inner' : m.role !== 'inner'))
    .map((m) => ring(m.geometry))
    .filter((p) => p.length > 1);
  const out = [];
  const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.5;
  while (chains.length) {
    const p = chains.shift();
    while (!closed(p)) {
      let i = chains.findIndex((q) => same(p.at(-1), q[0]) || same(p.at(-1), q.at(-1)));
      if (i < 0) break;
      const q = chains.splice(i, 1)[0];
      if (!same(p.at(-1), q[0])) q.reverse();
      p.push(...q.slice(1));
    }
    if (closed(p)) out.push(p);
  }
  return out;
}
const roads = [],
  buildings = [],
  waters = [],
  parks = [],
  landmarks = [],
  piers = [],
  streetNodes = [],
  places = [],
  buildingParts = [];
const highwayWidth = {
  motorway: 14,
  trunk: 14,
  primary: 12,
  secondary: 10,
  tertiary: 8,
  residential: 6,
  unclassified: 6,
  service: 4,
  living_street: 4,
  footway: 2.5,
  pedestrian: 5,
  path: 2,
  cycleway: 2,
  steps: 2,
};
for (const e of osm.elements) {
  const t = e.tags || {},
    id = `${e.type}/${e.id}`;
  if(t.name && (t.shop || ['restaurant','cafe','fast_food','pharmacy','bank'].includes(t.amenity) || ['hotel','guest_house','hostel'].includes(t.tourism))) {
    const point=e.type==='node'?project(e):ring(e.geometry)[0];
    if(point)places.push({id,name:t['name:vi']||t.name,kind:t.shop||t.amenity||t.tourism,point});
  }
  if (e.type === 'node' && ['traffic_signals', 'crossing'].includes(t.highway))
    streetNodes.push({ id, kind: t.highway, point: project(e), crossing: t.crossing || '', direction: t.direction || '' });
  if (e.type === 'way' && t.highway && highwayWidth[t.highway]) {
    const points = ring(e.geometry);
    if (points.length < 2) continue;
    roads.push({
      id,
      name: t.name || '',
      kind: t.highway,
      points,
      width: Number.parseFloat(t.width) || Math.max(highwayWidth[t.highway], (Number(t.lanes) || 0) * 3.4),
      bridge: !!t.bridge && t.bridge !== 'no',
      surface: t.surface || '',
      lanes: Number(t.lanes) || null,
    });
  }
  if (t.building && t.building !== 'no')
    for (const points of polygons(e)) {
      const levels = Number.parseFloat(t['building:levels']);
      const height = Number.parseFloat(t.height);
      buildings.push({
        id,
        name: t.name || '',
        kind: t.building,
        points,
        height: height || (levels ? levels * 3.3 : null),
        heightSource: height ? 'height' : levels ? 'building:levels' : 'estimated',
      });
    }
  // Parts with their own height (e.g. the Administrative Centre tower over its podium).
  if (t['building:part'] && t['building:part'] !== 'no' && (t.height || t['building:levels']))
    for (const points of polygons(e)) {
      const levels = Number.parseFloat(t['building:levels']);
      const height = Number.parseFloat(t.height);
      buildingParts.push({
        id,
        points,
        height: height || levels * 3.3,
        minHeight: Number.parseFloat(t.min_height) || 0,
        levels: levels || null,
        heightSource: height ? 'height' : 'building:levels',
      });
    }
  if (t.natural === 'water' || t.waterway === 'riverbank')
    for (const points of polygons(e))
      waters.push({ id, name: t.name || '', points, holes: e.type === 'relation' ? polygons(e, 'inner') : [] });
  if (t.man_made === 'pier') for (const points of polygons(e)) piers.push({ id, name: t.name || '', points });
  if (t.leisure === 'park' || ['grass', 'recreation_ground', 'village_green'].includes(t.landuse))
    for (const points of polygons(e)) parks.push({ id, name: t.name || '', points });
  if (t.name && (t.tourism || t.amenity === 'place_of_worship' || t.man_made === 'bridge')) {
    const p = e.type === 'node' ? project(e) : ring(e.geometry)[0] || ring(e.members?.find((m) => m.geometry)?.geometry)[0];
    if (p) landmarks.push({ id, name: t.name, kind: t.tourism || t.amenity || t.man_made, point: p });
  }
}
// Curated scenery that must stay open: museum volumes (landmark-data.js MUSEUM)
// and the carp statue plaza. Infill is generated last, from everything above.
const carp = landmarks.find((l) => /Cá Chép|Ca Chep/i.test(l.name));
const infill = buildInfill({
  elements: osm.elements,
  project,
  ring,
  polygons,
  roads,
  buildings,
  waters,
  parks,
  piers,
  bboxLatLon: osm.bbox || bbox,
  keepOut: [{ x: 366, z: 675, r: 42 }, ...(carp ? [{ x: carp.point[0], z: carp.point[1], r: 14 }] : [])],
});
const data = {
  version: 2,
  source: 'OpenStreetMap',
  sourceUrl: osm.sourceUrl || 'https://overpass-api.de/api/interpreter',
  licence: 'ODbL-1.0',
  attribution: '© OpenStreetMap contributors',
  licenceUrl: 'https://www.openstreetmap.org/copyright',
  timestamp: osm.osm3s.timestamp_osm_base,
  downloadedAt: osm.downloadedAt,
  sourceSha256: createHash('sha256').update(raw).digest('hex'),
  bbox: osm.bbox || bbox,
  origin,
  playable: { width: 1600, depth: 1200 },
  roads,
  buildings,
  waters,
  parks,
  landmarks,
  piers,
  streetNodes,
  places,
  buildingParts,
  // Invented tube-house rows for unmapped frontage; see tools/infill.mjs.
  infill: { generator: 'tools/infill.mjs', note: 'procedural, not OSM survey data', rows: infill.rows },
};
await writeFile('public/assets/data/danang-map.json', JSON.stringify(data));
console.log(
  JSON.stringify(
    {
      timestamp: data.timestamp,
      roads: roads.length,
      buildings: buildings.length,
      waters: waters.length,
      parks: parks.length,
      landmarks: landmarks.length,
      buildingParts: buildingParts.length,
      infill: infill.stats,
      rawMB: raw.length / 1e6,
      derivedMB: JSON.stringify(data).length / 1e6,
    },
    null,
    2,
  ),
);
console.log(
  'Bridges:',
  roads
    .filter((r) => r.bridge && r.name)
    .map((r) => ({ name: r.name, start: r.points[0], end: r.points.at(-1), width: r.width })),
);
console.log(
  'Landmarks:',
  landmarks.filter((l) => /Rồng|Rong|Tình|Love|Chăm|Cham|APEC|Novotel|Wyndham|Sun Wheel|Vòng|Hàn|Han|Trần Thị Lý/.test(l.name)),
);
