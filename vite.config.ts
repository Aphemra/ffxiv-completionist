import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import { readCachedImage } from './scripts/data/gameImages.js';
import { remoteAssetUrl } from './src/images/gameAsset.js';

export default defineConfig({
  base: './',
  plugins: [react(), {
    name: 'local-xivapi-image-cache',
    configureServer(server) {
      server.middlewares.use('/@game-image', async (request, response, next) => {
        try {
          const params = new URL(request.url ?? '/', 'http://localhost').searchParams;
          const path = params.get('path') ?? '';
          const version = params.get('version') ?? '';
          if (!/^ui\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.tex$/i.test(path) || !/^[a-f0-9]+$/.test(version)) {
            response.writeHead(400).end();
            return;
          }
          const bytes = await readCachedImage({ path, version });
          if (bytes) response.writeHead(200, { 'Content-Type': 'image/png' }).end(bytes);
          else response.writeHead(307, { Location: remoteAssetUrl({ path, version }) }).end();
        } catch (error) { next(error); }
      });
    },
  }],
});
