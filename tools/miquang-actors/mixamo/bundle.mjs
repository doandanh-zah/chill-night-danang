import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
// Run from the repo root. Raw Mixamo FBX files stay outside the repo; point MIXAMO_RAW at them.
export const WT = process.cwd(), RAW = process.env.MIXAMO_RAW;
if (!RAW) throw Error('Set MIXAMO_RAW to the folder holding character-zombiegirl.fbx and clip-*.fbx');
export const req = createRequire(join(WT, 'package.json'));
export async function bundle(entry) {
  const { build } = await import(pathToFileURL(req.resolve('vite').replace(/dist\/node\/index\.cjs$/, 'dist/node/index.js')).href);
  const three = join(WT, 'node_modules/three');
  const out = await build({ configFile: false, logLevel: 'error', root: import.meta.dirname, resolve: { preserveSymlinks: true, alias: [{ find: /^three\/addons\/(.*)/, replacement: `${three}/examples/jsm/$1` }, { find: /^three$/, replacement: `${three}/build/three.module.js` }] }, build: { write: false, minify: false, lib: { entry, formats: ['iife'], name: 'ghostpage', fileName: 'x' } } });
  return [].concat(out)[0].output[0].code;
}
