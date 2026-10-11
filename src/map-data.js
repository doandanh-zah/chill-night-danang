// Fetch the baked local database once; keep the source and street layout out of the JS parser.
// Node verification reads the same file, without making a network request.
async function loadMap() {
  if (typeof document === 'undefined') {
    const nodeModule = 'node:fs/promises';
    const { readFile } = await import(/* @vite-ignore */ nodeModule);
    const path = '../public/assets/data/danang-map.json';
    const streetsPath = '../public/assets/data/danang-streets.json';
    const [data, streets] = await Promise.all([
      readFile(new URL(/* @vite-ignore */ path, import.meta.url), 'utf8').then(JSON.parse),
      readFile(new URL(/* @vite-ignore */ streetsPath, import.meta.url), 'utf8').then(JSON.parse),
    ]);
    return withStreets(data, streets);
  }
  const url = `${import.meta.env.BASE_URL}assets/data/danang-map.json`;
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Map HTTP ${response.status}`);
    const data = await response.json();
    if (!data.roads?.length || !data.buildings?.length || !data.streetNodes || !data.places) throw new Error('Invalid Da Nang database');
    const streetsResponse = await fetch(`${import.meta.env.BASE_URL}assets/data/danang-streets.json`);
    if (!streetsResponse.ok) throw new Error(`Street layout HTTP ${streetsResponse.status}`);
    return withStreets(data, await streetsResponse.json());
  } catch (error) {
    const boot = document.querySelector('#boot');
    if (boot) {
      const message = document.createElement('p');
      message.textContent = 'Không tải được bản đồ Đà Nẵng. Hãy tải lại trang. / Map unavailable. Please reload.';
      boot.append(message);
    }
    throw error;
  }
}
function withStreets(data, streets) {
  if (streets.sourceSha256 !== data.sourceSha256 || streets.version !== 1 || !streets.infill?.length)
    throw new Error('Street layout does not match the OSM map; run npm run bake:streets');
  // Retain established scenery outside the new playable-block bake. Avoid
  // adding a legacy rectangle on top of a newly partitioned frontage.
  const legacy = expandInfill({ ...data, buildings: [...data.buildings] }).infillLots.filter((b) => {
    const xs = b.points.map((p) => p[0]), zs = b.points.map((p) => p[1]);
    return Math.max(...xs) < -160 || Math.min(...xs) > 1760 || Math.max(...zs) < -160 || Math.min(...zs) > 1360;
  });
  return { ...data, osmBuildingCount: data.buildings.length, infillLots: [...legacy, ...streets.infill], buildings: [...streets.buildings, ...legacy, ...streets.infill], streets };
}
export const FLOOR = { ground: 3.8, upper: 3.4, parapet: 0.6 };
function expandInfill(data) {
  data.infillLots = [];
  data.osmBuildingCount = data.buildings.length;
  for (const [r, row] of (data.infill?.rows || []).entries()) {
    const [ax, az] = row.a,
      [ux, uz] = row.u,
      [nx, nz] = row.n;
    for (const [l, [u, width, depth, floors, style]] of row.lots.entries()) {
      const f0 = [ax + ux * u, az + uz * u],
        f1 = [f0[0] + ux * width, f0[1] + uz * width];
      const points = [f0, f1, [f1[0] - nx * depth, f1[1] - nz * depth], [f0[0] - nx * depth, f0[1] - nz * depth], f0];
      const lot = {
        id: `infill/${r}/${l}`,
        name: '',
        kind: 'infill',
        points,
        height: FLOOR.ground + (floors - 1) * FLOOR.upper,
        heightSource: 'infill',
        infill: { row: r, lot: l, width, depth, floors, style, u: [ux, uz], n: [nx, nz], road: row.road },
      };
      data.infillLots.push(lot);
      data.buildings.push(lot);
    }
  }
  return data;
}
export default await loadMap();
