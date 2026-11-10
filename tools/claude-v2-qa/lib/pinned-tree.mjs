// Extracts a pinned commit outside the repository for historical characterization.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, realpathSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from './harness.mjs';

export const TMP = process.env.C4_TMP || '/Volumes/ChillNightDev/tmp/c4';

export function pinnedTree(sha, paths = ['src', 'public/assets/data', 'package.json']) {
  const dir = join(TMP, `tree-${sha.slice(0, 7)}`);
  if (!paths.every((path) => existsSync(join(dir, path)))) {
    mkdirSync(dir, { recursive: true });
    const tar = execFileSync('git', ['-C', REPO_ROOT, 'archive', sha, ...paths], { maxBuffer: 1 << 30 });
    execFileSync('tar', ['-x', '-C', dir], { input: tar, maxBuffer: 1 << 30 });
  }
  if (!existsSync(join(dir, 'node_modules'))) symlinkSync(realpathSync(join(REPO_ROOT, 'node_modules')), join(dir, 'node_modules'));
  return dir;
}
