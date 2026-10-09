import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [{
    name: 'android-download-directory',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        // Public HTML directory indexes are not resolved by Vite's dev server.
        if (/^\/android\/?(?:\?|$)/.test(req.url)) req.url = req.url.replace(/^\/android\/?/, '/android/index.html');
        next();
      });
    },
  }],
  build: {
    chunkSizeWarningLimit: 1200,
  },
});
