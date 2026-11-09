// Fetch the baked local database once; keep its 1.8 MB out of the JS parser.
import { cleanBuilding } from './miquang/city/rings.js';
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
  return { ...data, buildings: [...streets.buildings, ...streets.infill].map(cleanBuilding), streets };
}
export default await loadMap();
