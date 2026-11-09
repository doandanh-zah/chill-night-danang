import {fileURLToPath} from 'node:url';
export default {
  base:'./',
  publicDir:false,
  cacheDir:fileURLToPath(new URL('../../../../raw/verification/s05-vite-cache',import.meta.url)),
  build:{outDir:fileURLToPath(new URL('../../../../raw/verification/s05-module-build',import.meta.url)),rollupOptions:{input:'src/miquang/audio/verification/fixture.html'}},
};
