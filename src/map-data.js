// Fetch the baked local database once; keep its 1.8 MB out of the JS parser.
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
export default await loadMap();
