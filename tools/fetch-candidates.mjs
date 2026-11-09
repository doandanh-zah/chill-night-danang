// Downloads the shortlisted candidate models (realism-upgrade/02-models/README.md)
// into realism-upgrade/02-models/candidates/<subject>/<asset>/, each with a
// LICENCE.json. Nothing here is copied into public/ or loaded by the game.
//
//   node tools/fetch-candidates.mjs                 # Poly Haven (CC0, no account)
//   SKETCHFAB_API_TOKEN=... node tools/fetch-candidates.mjs   # + Sketchfab (needs your account token)
//
// Poly Haven files are checked against the md5 the API publishes. Sketchfab
// archives are unzipped into their own empty folder and never executed.
import { mkdir, writeFile, readFile, stat, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const OUT = process.env.OUT || 'realism-upgrade/02-models/candidates';
const UA = 'noclip-backrooms-model-shortlist/1.0 (local game-art research)';
const TOKEN = process.env.SKETCHFAB_API_TOKEN;

const POLYHAVEN = {
  'player-torch': ['small_plastic_torch', 'pastic_torch_6v'],
  incense: ['ceramic_pot', 'brass_pot_01'],
  ticket: ['postcard_set_01'],
  'ferry-crate': ['wooden_crate_01'],
  'street-dressing': ['plastic_monobloc_chair_01', 'plastic_crate_01', 'rollershutter_door', 'utility_box_01', 'water_manhole_cover', 'trashbag', 'modular_electric_cables', 'modular_electricity_poles'],
};
// Sketchfab uids from the shortlist table (candidates.json).
const SKETCHFAB = {
  'player-reference': ['143a2b1ea5eb4385ae90a73657aca3bc', 'bfbb95c3cb2b4e89a20d3d201b05045f', '9059744bb38d4a63be24f2f4d8080208'],
  'ghost-aodai-garment': ['88015bd2f553451b8a6e4fb694b1ee14', '743af3a409d347b6b69ce6c2adfe9342'],
  'water-bottle': ['efa1c4c1f2a947659ded2e61e20eff31', '8c86a495c46c4b30b0ea42a61b417d05'],
  'wet-bag': ['186925376343478298c554a4ca650064', '17c402499b1142b984514e7d46c2a635'],
  lantern: ['4c0c3ac973ad4fd08d1587ad091c5fe0', 'b3ea87b3a81b438ca7d2c7d429cc2335'],
  'vending-machine': ['2b3638c2c2a64633a3e11d473152c909', '242eaa6efeb3457a96a5086039583966'],
  altar: ['5d65b1d0919c4394808727f461773c11'],
  bicycle: ['1967bfe65c164c589351985e7becc8b8'],
  boat: ['748e9f5262a24a489d10af0d87e0e9f7', 'f4b38ccf5ffb46018aa7931c0e106654'],
  'cash-reference': ['19c1558f1bbb403b943f338a9a70da89'],
  'map-reference': ['a1a33c127a0b4564888d9db8674d73fb'],
  ticket: ['3ccf55052173471b981a8efd45330841'],
};

const getJson = async (url, headers = {}) => {
  const r = await fetch(url, { headers: { 'User-Agent': UA, ...headers } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
};
const getFile = async (url, path, md5) => {
  const r = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (md5 && createHash('md5').update(buf).digest('hex') !== md5) throw new Error(`md5 mismatch ${url}`);
  await writeFile(path, buf);
  return buf.length;
};

const log = [];
for (const [subject, ids] of Object.entries(POLYHAVEN)) {
  for (const id of ids) {
    const dir = join(OUT, subject, `polyhaven-${id}`);
    if (existsSync(join(dir, 'LICENCE.json'))) continue;
    const [info, files] = await Promise.all([getJson(`https://api.polyhaven.com/info/${id}`), getJson(`https://api.polyhaven.com/files/${id}`)]);
    const g = files.gltf?.['1k']?.gltf;
    if (!g) throw new Error(`no 1k glTF for ${id}`);
    await mkdir(join(dir, 'textures'), { recursive: true });
    let bytes = await getFile(g.url, join(dir, `${id}.gltf`), g.md5);
    for (const [rel, f] of Object.entries(g.include || {})) {
      await mkdir(join(dir, rel, '..'), { recursive: true });
      bytes += await getFile(f.url, join(dir, rel), f.md5);
    }
    await writeFile(join(dir, 'LICENCE.json'), JSON.stringify({ source: `https://polyhaven.com/a/${id}`, name: info.name, licence: 'CC0 1.0', authors: Object.keys(info.authors || {}), polycount: info.polycount ?? null, resolution: '1k', downloadedAt: new Date().toISOString(), bytes }, null, 1));
    log.push(`${subject}/${id}: ${(bytes / 1048576).toFixed(1)} MB (CC0)`);
    console.log(log.at(-1));
  }
}

if (!TOKEN) {
  console.log('\nSketchfab skipped: set SKETCHFAB_API_TOKEN (your account token, sketchfab.com → Settings → Password & API) to download:');
  for (const [subject, uids] of Object.entries(SKETCHFAB)) for (const u of uids) console.log(`  ${subject}: https://sketchfab.com/3d-models/${u}`);
} else {
  const tmp = join(OUT, '.zips');
  await mkdir(tmp, { recursive: true });
  for (const [subject, uids] of Object.entries(SKETCHFAB)) {
    for (const uid of uids) {
      const dir = join(OUT, subject, `sketchfab-${uid}`);
      if (existsSync(join(dir, 'LICENCE.json'))) continue;
      const meta = await getJson(`https://api.sketchfab.com/v3/models/${uid}`);
      const lic = meta.license?.label || '';
      if (!/^(CC0|CC Attribution|CC Attribution-ShareAlike|Free Standard)$/i.test(lic)) {
        console.log(`skip ${uid}: licence "${lic}"`);
        continue;
      }
      const dl = await getJson(`https://api.sketchfab.com/v3/models/${uid}/download`, { Authorization: `Token ${TOKEN}` });
      const g = dl.gltf || dl.glb;
      if (!g?.url) {
        console.log(`skip ${uid}: no glTF archive`);
        continue;
      }
      const zip = join(tmp, `${uid}.zip`);
      const bytes = await getFile(g.url, zip);
      await mkdir(dir, { recursive: true });
      execFileSync('unzip', ['-q', '-o', zip, '-d', dir]);
      await rm(zip);
      await writeFile(
        join(dir, 'LICENCE.json'),
        JSON.stringify({ source: meta.viewerUrl, name: meta.name, licence: lic, licenceUrl: meta.license?.url, author: meta.user?.displayName || meta.user?.username, authorUrl: meta.user?.profileUrl, faces: meta.faceCount, attribution: `"${meta.name}" by ${meta.user?.displayName || meta.user?.username} (${meta.viewerUrl}), ${lic}`, downloadedAt: new Date().toISOString(), bytes }, null, 1),
      );
      log.push(`${subject}/${uid}: ${(bytes / 1048576).toFixed(1)} MB (${lic})`);
      console.log(log.at(-1));
    }
  }
  await rm(tmp, { recursive: true, force: true });
}
await writeFile(join(OUT, 'DOWNLOADS.md'), `# Tải về\n\n${(await readFile(join(OUT, 'DOWNLOADS.md'), 'utf8').catch(() => '')).replace(/^# Tải về\n\n/, '')}${log.map((l) => `- ${new Date().toLocaleDateString('sv-SE')} ${l}`).join('\n')}${log.length ? '\n' : ''}`);
