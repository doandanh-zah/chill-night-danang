// Claude C3 independent QA library. Read-only against Codex module trees.
//
// Module resolution:
//   QA_ROOT=/path/to/checkout       every stream resolved from one integrated tree
//   QA_WIP_BASE=/private/tmp/...    per-stream worktrees s01..s08 (default, moving WIP)
// Every result records root path, git HEAD, dirty flag and sha256 of loaded files.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const WIP_BASE = process.env.QA_WIP_BASE || '/private/tmp/chillnight-miquang-v2-20261109';
export const STREAMS = Object.freeze({
  city: { stream: 's01', files: ['src/miquang/city/anchors.js', 'src/level.js', 'src/street-space.js', 'src/miquang/city/queries.js'] },
  game: { stream: 's02', files: ['src/miquang/gameplay/authority.js', 'src/miquang/gameplay/adapters.js', 'src/miquang/gameplay/validation.js', 'src/config.js', 'src/miquang/contract.js'] },
  network: { stream: 's03', files: ['src/miquang/network/index.js', 'src/miquang/network/authority.js', 'src/miquang/network/validation.js', 'src/miquang/network/snapshots.js', 'src/miquang/network/payloads.js', 'src/miquang/contract.js'] },
  street: { stream: 's05', files: ['src/miquang/street/index.js', 'src/miquang/street/simulation.js', 'src/miquang/street/routes.js', 'src/miquang/street/copy.js'] },
  economy: { stream: 's07', files: ['src/miquang/economy/index.js', 'src/miquang/economy/catalog.js', 'src/miquang/economy/inventory.js', 'src/miquang/economy/ui.js'] },
  ritual: { stream: 's08', files: ['src/miquang/ritual/index.js', 'src/miquang/ritual/state.js'] },
});
const rootFor = key => process.env.QA_ROOT || join(WIP_BASE, STREAMS[key].stream);

function git(root, ...args) {
  try { return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
  catch { return null; }
}
const provenanceCache = new Map();
export function provenance(key) {
  if (provenanceCache.has(key)) return provenanceCache.get(key);
  const root = rootFor(key), head = git(root, 'rev-parse', 'HEAD');
  const files = {};
  for (const rel of STREAMS[key].files) {
    const path = join(root, rel);
    files[rel] = existsSync(path) ? createHash('sha256').update(readFileSync(path)).digest('hex') : null;
  }
  const dirty = STREAMS[key].files.map(rel => git(root, 'status', '--porcelain', '--', rel)).filter(Boolean);
  const entry = { stream: STREAMS[key].stream, root, head, wipFiles: dirty.length, files, mode: process.env.QA_ROOT ? 'QA_ROOT' : 'moving-WIP-worktree' };
  provenanceCache.set(key, entry);
  return entry;
}

export class Blocked extends Error {}
export const blocked = reason => { throw new Blocked(reason); };

const loaded = new Map();
export async function load(key, rel = STREAMS[key].files[0]) {
  const path = join(rootFor(key), rel), id = `${key}:${rel}`;
  if (loaded.has(id)) return loaded.get(id);
  if (!existsSync(path)) blocked(`module missing: ${path}`);
  provenance(key);
  let mod;
  try { mod = await import(pathToFileURL(path).href); }
  catch (error) { blocked(`module failed to import (${rel}): ${error.message}`); }
  loaded.set(id, mod);
  return mod;
}

export function assert(condition, message, detail) {
  if (!condition) { const e = new Error(message + (detail === undefined ? '' : ` | actual: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`)); e.qaAssert = true; throw e; }
}
export const eq = (actual, expected, message) => assert(Object.is(actual, expected) || JSON.stringify(actual) === JSON.stringify(expected), `${message} (expected ${JSON.stringify(expected)})`, actual);
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const clone = value => structuredClone(value);
export function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.freeze(value); Object.values(value).forEach(deepFreeze); }
  return value;
}
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
export const pick = (r, list) => list[Math.floor(r() * list.length)];

export class Suite {
  constructor(name) { this.name = name; this.cases = []; }
  case(id, title, opts, fn) { this.cases.push({ id, title, ...opts, fn }); }
  async run(filter) {
    const out = [];
    for (const c of this.cases) {
      if (filter && !c.id.startsWith(filter)) continue;
      const row = { id: c.id, title: c.title, evidence: c.evidence || 'cpu-fixture', fixture: c.fixture || null, severity: c.severity || null, requires: c.requires || [] };
      const started = performance.now();
      try {
        for (const key of c.requires || []) for (const rel of STREAMS[key].files.slice(0, 1)) await load(key, rel);
        const result = await c.fn();
        if (result?.status === 'NOTE') { row.status = 'NOTE'; row.detail = result.detail; row.metrics = result.metrics; }
        else { row.status = 'PASS'; if (result) { row.detail = result.detail; row.metrics = result.metrics; } }
      } catch (error) {
        if (error instanceof Blocked) { row.status = 'BLOCKED'; row.detail = error.message; }
        else if (error.qaAssert) { row.status = 'FAIL'; row.detail = error.message; if (error.metrics) row.metrics = error.metrics; }
        else { row.status = 'FAIL'; row.detail = `uncaught ${error.name}: ${error.message}`; row.crash = (error.stack || '').split('\n').slice(0, 4).join(' <- '); }
      }
      row.ms = Math.round(performance.now() - started);
      out.push(row);
    }
    return out;
  }
}

// ---- Labelled fixtures. These are QA inventions, not S01 anchors. ----
export const FIXTURE_LABEL = 'QA fixture anchors (invented coordinates, not S01 data)';
export function fixtureAnchors() {
  const shop = (id, kind, x, z) => ({ id, kind, x, z, approach: { x: x + 1, z } });
  return {
    shops: [shop('shop_drinks', 'drinks', 10, 0), shop('shop_drinks_b', 'drinks', 12, 0), shop('shop_ingredients', 'ingredients', 20, 0),
      shop('shop_kitchen', 'kitchen', 30, 0), shop('shop_altar', 'altar', 40, 0), shop('shop_vendor', 'vendor', 50, 0)],
    cashSites: [{ id: 'cash_a', x: 60, z: 0 }, { id: 'cash_b', x: 62, z: 0 }, { id: 'cash_c', x: 64, z: 0 }],
    tourists: [1, 2, 3, 4].map(n => ({ id: `tourist_${n}`, x: 70 + n * 3, z: 0 })),
    kitchenSites: [{ id: 'kitchen_a', x: 100, z: 0, approach: { x: 100, z: 1 } }, { id: 'kitchen_b', x: 110, z: 0, approach: { x: 110, z: 1 } }],
    altar: { x: 120, z: 0, heading: 0, approach: { x: 120, z: 2 } },
    vendorRoute: [{ id: 'v0', x: 0, z: 50 }, { id: 'v1', x: 120, z: 50 }, { id: 'v2', x: 240, z: 50 }],
    convoyRoutes: [[{ id: 'c0', x: 0, z: 90 }, { id: 'c1', x: 200, z: 90 }]],
    safeRespawns: [{ id: 'safe_a', x: 5, z: 5 }, { id: 'safe_b', x: 15, z: 5 }],
  };
}

// S01 shop kinds differ from S07's enum. This remap is a QA adapter so the rest
// of the composite can be exercised; it does not make the mismatch acceptable.
export const QA_KIND_REMAP = Object.freeze({ water: 'drinks', ingredients: 'ingredients', cookware: 'kitchen', fuel: 'kitchen', altar: 'altar', vendor: 'vendor' });
export async function realCity(seed = 48271) {
  const L = await load('city', 'src/level.js');
  const A = await load('city', 'src/miquang/city/anchors.js');
  const S = await load('city', 'src/street-space.js');
  if (typeof L.generateMiquangLevel !== 'function') blocked('generateMiquangLevel missing from level.js');
  if (typeof A.buildMiquangAnchors !== 'function') blocked('buildMiquangAnchors missing');
  const level = L.generateMiquangLevel(seed);
  return { level, anchors: A.buildMiquangAnchors(level), inCarriageway: S.inCarriageway, geography: await load('city', 'src/geography.js') };
}
export async function playerSpeeds() {
  const c = await load('game', 'src/config.js');
  if (!Number.isFinite(c.PLAYER?.walk) || !Number.isFinite(c.PLAYER?.sprint)) blocked('PLAYER.walk/sprint unavailable');
  return { walk: c.PLAYER.walk, sprint: c.PLAYER.sprint };
}
