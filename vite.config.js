import { defineConfig, loadEnv } from 'vite';
import ice from './api/ice.js';

export default defineConfig({
  base: './',
  plugins: [{
    name: 'android-download-directory',
    configureServer(server) {
      const env = loadEnv(server.config.mode, server.config.root, 'TURN_');
      for (const [key, value] of Object.entries(env)) process.env[key] = value;
      server.middlewares.use('/api/ice', (req, res) => {
        res.status = code => { res.statusCode = code; return res; };
        res.json = data => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(data)); };
        ice(req, res);
      });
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
