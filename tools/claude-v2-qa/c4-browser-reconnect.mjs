// C4 actual-Game browser pass: capture, natural ICE rotation, resume and final life.
// PREPARED ONLY. Never executed by C4, which holds no GPU slot. Default mode opens
// no browser, server or HTTP connection. --run is refused without an exact-SHA grant.
// Exit 0 passed, 3 inconclusive (silent history, no defect), 1 anything else.
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { C4_BROWSER_PLAN as plan, requireBrowserGrant, validateBrowserFixture } from './c4-browser-policy.mjs';
import { runBrowserPass } from './c4-browser-pass.mjs';

const sha256 = (data) => createHash('sha256').update(data).digest('hex');
if (!process.argv.includes('--run')) {
  console.log(JSON.stringify({ prepared: true, executed: false, gpuLaunched: false, serversStarted: false, plan,
    pending: ['exact-SHA GPU grant from root', 'S03-owned loopback service with TURN TTL 120 s and reviewed fixture JSON', 'one native two-context attempt', 'human review of continuous video and of audio'] }, null, 2));
  process.exit(0);
}

const sourceRef = requireBrowserGrant(process.env), sourceRoot = resolve(process.env.C4_BROWSER_SOURCE_ROOT), out = resolve(process.env.C4_BROWSER_OUT);
// Synchronous, so it cannot be raced; the child timeout is its bound.
const git = (...args) => execFileSync('git', args, { cwd: sourceRoot, encoding: 'utf8', timeout: 10000 });
function assertFrozen() {
  if (git('rev-parse', 'HEAD').trim() !== sourceRef) throw Error('Source HEAD changed');
  git('diff', '--exit-code', 'HEAD', '--');
}
assertFrozen();
if (out.startsWith(`${sourceRoot}/`)) throw Error('Evidence must be written outside the served source');
const fixtureBytes = await readFile(process.env.C4_BROWSER_FIXTURE);
if (sha256(fixtureBytes) !== process.env.C4_BROWSER_FIXTURE_SHA256) throw Error('Fixture hash mismatch');
const network = validateBrowserFixture(JSON.parse(fixtureBytes));

const { exitCode } = await runBrowserPass({ plan, sourceRef, sourceRoot, out, network, fixtureSha256: sha256(fixtureBytes), assertFrozen,
  loadVite: () => import('vite'), loadPlaywright: () => import('playwright'),
  loadObserver: () => import(resolve(sourceRoot, 'tools/s04-render/capture-game-observer.mjs')) });
process.exit(exitCode);
