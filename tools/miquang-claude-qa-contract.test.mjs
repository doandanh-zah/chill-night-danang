// CPU controls for this QA-fixture correction. Source/runtime files are read-only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const tools = dirname(fileURLToPath(import.meta.url)), root = process.env.QA_ROOT || resolve(tools, '..');
function runCase(modulePath, id) {
  const script = `const {suite}=await import(${JSON.stringify(pathToFileURL(modulePath).href)}); console.log(JSON.stringify(await suite.run(${JSON.stringify(id)})));`;
  return JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', script], { env: { ...process.env, QA_ROOT: root }, encoding: 'utf8', timeout: 30000 }))[0];
}
for (const [name, id, mutate, expected] of [
  ['authority', 'A05', s => s.replace("const { MIQUANG_VERSION: VERSION } = await load('game', 'src/miquang/contract.js');", "const VERSION = 'cnd-mi-quang-1';"), /incompatible_version/],
  ['network', 'N01', s => s.replace("const { MIQUANG_VERSION: VERSION } = await load('network', 'src/miquang/contract.js');", "const VERSION = 'cnd-mi-quang-1';"), /gameplay-version-mismatch/],
  ['network', 'N04', s => s.replace('elapsed: 0, lifeEvents: [], ', ''), /invalid-snapshot-envelope/],
]) test(`${id}: current fixture passes; obsolete ${name} fixture is detected`, () => {
  const filename = `miquang-claude-qa-${name}.mjs`, source = readFileSync(join(tools, filename), 'utf8'), changed = mutate(source);
  assert.notEqual(changed, source, 'mutation must actually change the fixture');
  assert.equal(runCase(join(tools, filename), id).status, 'PASS', 'unmodified QA must pass first');
  // Temp copies stay on the same SSD as the harness; only QA source is mutated.
  const temp = mkdtempSync(join(tools, '.miquang-claude-qa-control-'));
  try {
    writeFileSync(join(temp, 'miquang-claude-qa-lib.mjs'), readFileSync(join(tools, 'miquang-claude-qa-lib.mjs')));
    writeFileSync(join(temp, filename), changed);
    const row = runCase(join(temp, filename), id);
    assert.equal(row.status, 'FAIL', 'obsolete fixture must turn the correctness case red');
    assert.match(row.detail, expected);
  } finally { rmSync(temp, { recursive: true, force: true }); }
});
