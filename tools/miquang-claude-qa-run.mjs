#!/usr/bin/env node
// Runs every C3 suite. Usage:
//   node tools/miquang-claude-qa-run.mjs [--only E07] [--out docs/miquang-v2/claude-qa/results/phase1.json]
//   QA_ROOT=/path/to/integrated/checkout node tools/miquang-claude-qa-run.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { provenance, STREAMS } from './miquang-claude-qa-lib.mjs';

const args = process.argv.slice(2), arg = name => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
const filter = arg('--only'), out = arg('--out');
const suites = ['economy', 'ritual', 'street', 'authority', 'network', 'world'];
const NOT_RUNNABLE = [
  ['V01', 'Closed building walls in every camera heading', 'scripted-browser', 'Needs S01 scene render; GPU queue owned by S01/S04 and C3 was told not to benchmark alongside them.'],
  ['V02', 'Flashlight readability at distance, on items and faces', 'scripted-browser', 'Needs integrated render plus S04 torch; S04 reports light probe pending visual measurement.'],
  ['V03', 'Item visuals (C2 adapter) under street light and torch', 'scripted-browser', 'Needs the integrated scene and S04 lights. Phase 2 reviewed C2 stills outside the game on a software rasteriser only (tools/miquang-claude-qa-c2.mjs).'],
  ['V04', 'Whole solo round played end to end in the browser, ghost live', 'scripted-browser', 'No integrated Game (S02 Game/main wiring not yet delivered).'],
  ['V05', 'Two-context co-op in one browser with real Net', 'scripted-browser', 'No integrated build.'],
  ['V06', 'Eight contexts, one machine: packet and economy regression', 'scripted-browser', 'No integrated build; one-machine contexts are not eight devices.'],
  ['M01', 'Voice across peers using scripted fake microphones', 'scripted-fake-microphones', 'No integrated build; fake microphones prove signalling only.'],
  ['P01', 'Physical phones: FPS, heat, touch', 'physical-device', 'Requires owner hardware.'],
  ['P02', 'Eight devices on different networks with relay and mic', 'physical-device', 'Requires owner hardware and networks.'],
  ['P03', 'Bánh bao call intelligibility by ear; ghost/convoy audio', 'physical-device', 'Requires listening on real speakers; S05 reports no approved voice asset.'],
  ['G01', 'Ghost pursuit progresses while culled; capture reaches loseTeamLife once', 'scripted-browser', 'No V2 AI integration delivered yet.'],
];

const all = [];
for (const name of suites) {
  const { suite } = await import(`./miquang-claude-qa-${name}.mjs`);
  for (const row of await suite.run(filter)) all.push({ suite: name, ...row });
}
if (!filter) for (const [id, title, evidence, why] of NOT_RUNNABLE) all.push({ suite: 'not-runnable-yet', id, title, evidence, status: 'BLOCKED', detail: why });

const counts = { PASS: 0, FAIL: 0, NOTE: 0, BLOCKED: 0 };
for (const r of all) counts[r.status]++;
for (const r of all) {
  const line = `${r.status.padEnd(7)} ${r.id.padEnd(5)} ${r.severity ? `[${r.severity}] ` : ''}${r.title}`;
  console.log(line);
  if (r.status !== 'PASS' || process.env.QA_VERBOSE) if (r.detail) console.log(`        ${r.detail}`);
}
const report = { generatedAt: new Date().toISOString(), node: process.version, qaRoot: process.env.QA_ROOT || null, counts, provenance: Object.fromEntries(Object.keys(STREAMS).map(k => [k, provenance(k)])), results: all };
if (out) { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, `${JSON.stringify(report, null, 1)}\n`); }
console.log(`\nPASS ${counts.PASS}  FAIL ${counts.FAIL}  NOTE ${counts.NOTE}  BLOCKED ${counts.BLOCKED}`);
process.exitCode = counts.FAIL ? 1 : 0;
