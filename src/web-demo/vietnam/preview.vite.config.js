import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
export default defineConfig({
  build: {
    outDir: 'raw/verification/S05-preview-build',
    rollupOptions: { input: fileURLToPath(new URL('./preview.html', import.meta.url)) },
  },
});
