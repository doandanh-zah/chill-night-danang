// Fetch the baked local database once; keep its 2.7 MB out of the JS parser.
// Node verification reads the same file, without making a network request.
async function loadMap() {
  if (typeof document === 'undefined') {
    const nodeModule = 'node:fs/promises';
    const { readFile } = await import(/* @vite-ignore */ nodeModule);
    const path = '../public/assets/data/danang-map.json';
    return JSON.parse(await readFile(new URL(/* @vite-ignore */ path, import.meta.url), 'utf8'));
  }
  const url = `${import.meta.env.BASE_URL}assets/data/danang-map.json`;
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Map HTTP ${response.status}`);
    const data = await response.json();
    if (!data.roads?.length || !data.buildings?.length || !data.streetNodes || !data.places) throw new Error('Invalid Da Nang database');
    return data;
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
// Expand invented infill rows into lot footprints. They join `buildings` so that
// collision, minimap and prop clearance treat them as solid; OSM records keep
// their ids and `heightSource`, and every lot is marked `kind: 'infill'`.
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
export default expandInfill(await loadMap());
