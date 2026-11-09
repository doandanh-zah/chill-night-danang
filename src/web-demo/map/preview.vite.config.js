import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Keep Vite's derived dependency cache inside this worktree. node_modules is
// a shared read-only symlink in the review setup, so its .vite cache is off limits.
export default defineConfig({
  cacheDir: resolve(process.cwd(), 'raw/verification/s01-vite-cache'),
  server: { hmr: false, watch: { ignored: ['**/raw/**'] } },
});
