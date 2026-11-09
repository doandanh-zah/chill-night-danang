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
  ['V01', 'Closed building walls in every camera heading', 'scripted-browser', 'This CPU runner does not capture the combined scene; inspect separately source-pinned city/game browser evidence.'],
  ['V02', 'Flashlight readability at distance, on items and faces', 'scripted-browser', 'This CPU runner does not measure readability; inspect source-pinned S04 and combined-game render evidence.'],
  ['V03', 'Item visuals (C2 adapter) under street light and torch', 'scripted-browser', 'C2 is integrated; this CPU runner does not render props in the actual Game scene.'],
  ['V04', 'Whole solo round played end to end in the browser, ghost live', 'scripted-browser', 'Game is integrated; this CPU runner does not perform a live browser playthrough.'],
  ['V05', 'Two-context co-op in one browser with real Net', 'scripted-browser', 'Requires separately recorded real-Net browser verification; not executed by this CPU runner.'],
  ['V06', 'Eight contexts, one machine: packet and economy regression', 'scripted-browser', 'Requires a separate eight-context run; one-machine contexts are not eight devices.'],
  ['M01', 'Voice across peers using scripted fake microphones', 'scripted-fake-microphones', 'Requires separate browser verification; scripted fake microphones cannot prove human voice clarity.'],
  ['P01', 'Physical phones: FPS, heat, touch', 'physical-device', 'Requires owner hardware.'],
  ['P02', 'Eight devices on different networks with relay and mic', 'physical-device', 'Requires owner hardware and networks.'],
  ['P03', 'Bánh bao call intelligibility by ear; ghost/convoy audio', 'physical-device', 'Requires listening on real speakers; S05 reports no approved voice asset.'],
  ['G01', 'Ghost pursuit progresses while culled; capture reaches loseTeamLife once', 'scripted-browser', 'AI is integrated; this CPU runner does not drive the combined browser scene with live culling.'],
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
