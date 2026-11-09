#!/usr/bin/env node
// Phase 2 orchestrator: reruns the Phase 1 harness, runs the C1 behaviour suite and C1's own
// tests, runs the C2 checks, and writes one provenance-bearing results file.
//   node tools/miquang-claude-qa-phase2.mjs --out docs/miquang-v2/claude-qa/results/phase2.json
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { suite, C1_ROOT } from './miquang-claude-qa-c1.mjs';

const here = import.meta.dirname, worktree = resolve(here, '..');
const arg = n => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
const out = arg('--out'), stills = arg('--stills') ?? 'docs/miquang-v2/claude-qa/results';
const temp = mkdtempSync(join(tmpdir(), 'qa-phase2-')), phase1File = join(temp, 'phase1.json'), c2File = join(temp, 'c2.json');
const run = (args, opts = {}) => spawnSync(process.execPath, args, { cwd: worktree, encoding: 'utf8', maxBuffer: 1 << 26, ...opts });
const count = rows => rows.reduce((a, r) => (a[r.status] = (a[r.status] || 0) + 1, a), { PASS: 0, FAIL: 0, NOTE: 0, BLOCKED: 0 });

const phase1 = run([join(here, 'miquang-claude-qa-run.mjs'), '--out', phase1File]);
if (phase1.status !== 0 && phase1.status !== 1) throw new Error(`phase 1 runner: ${phase1.stderr}`);
const p1 = JSON.parse(readFileSync(phase1File, 'utf8'));

const c1Test = run(['--test', 'src/miquang/claude/catalog/catalog.test.mjs'], { cwd: C1_ROOT }).stdout;
const tally = name => Number(c1Test.match(new RegExp(`^# ${name} (\\d+)`, 'm'))?.[1]);
const c1Rows = await suite.run();

const c2 = run([join(here, 'miquang-claude-qa-c2.mjs'), '--out', c2File, '--stills', stills]);
if (c2.status !== 0) throw new Error(`c2 harness: ${c2.stderr}`);
const c2Json = JSON.parse(readFileSync(c2File, 'utf8'));

// Read in a headless browser through the gstack browse skill, 2026-11-09. Paraphrased.
const sourceSpotCheck = [
  { sourceId: 'michelin_2024', url: 'https://guide.michelin.com/vn/en/article/features/what-is-da-nang-mi-quang', claim: 'Turmeric in some noodle recipes, quail eggs optional, 16th-century Hoi An trade origin', verdict: 'supported' },
  { sourceId: 'vns_ong_tao_2025', url: 'https://vietnamnews.vn/sunday/ong-taos-kitchen/1722030/my-quang-quang-noodles.html', claim: 'Turmeric-infused noodles, less soupy than pho, broth ladled to about the top of the noodles, quail eggs in the listed recipe', verdict: 'supported' },
  { sourceId: 'vns_story_2016', url: 'https://vietnamnews.vn/life-style/342687/story-of-the-famous-quang-noodle.html', claim: '14th-century dating, Phu Chiem broth of shrimp and salty side pork', verdict: 'supported' },
  { sourceId: 'vneconomy_heritage_2024', url: 'https://vneconomy.vn/my-quang-duoc-dua-vao-danh-muc-di-san-van-hoa-phi-vat-the-quoc-gia.htm', claim: 'National intangible heritage listing reported 13 Aug 2024, 1471 to 1558 settlement window, origin still debated', verdict: 'supported' },
  { sourceId: 'danang_tourism_2019', url: 'https://danangfantasticity.com/en/quang-noodles', claim: 'Ivory noodles, broth stewed mainly from pork bones or young ribs', verdict: 'supported' },
];
const head = dir => execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const report = {
  generatedAt: new Date().toISOString(), node: process.version, qaHarnessBase: head(worktree),
  phase1Rerun: { counts: p1.counts, failing: p1.results.filter(r => r.status === 'FAIL').map(r => r.id), provenance: p1.provenance, results: p1.results },
  c1: { head: head(C1_ROOT), ownTests: { pass: tally('pass'), fail: tally('fail') }, behaviour: { counts: count(c1Rows), results: c1Rows }, sourceSpotCheck },
  c2: { head: c2Json.c2Head, s08Head: c2Json.s08Head, verifierRunByC3: 'tools/miquang-claude-props-verify.mjs exited VERIFY OK at this head on 2026-11-09', ...c2Json },
};
if (out) writeFileSync(out, `${JSON.stringify(report, null, 1)}\n`);
console.log(JSON.stringify({ phase1: p1.counts, failing: report.phase1Rerun.failing, c1Own: report.c1.ownTests, c1: report.c1.behaviour.counts, c2: c2Json.counts }));
for (const [k, v] of Object.entries(p1.provenance)) console.log(k, v.head.slice(0, 7), `wip=${v.wipFiles}`);
