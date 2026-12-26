import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import playgamaBridge from '@playgama/bridge/vite';
import path from 'path';

/**
 * Dedicated Playgama HTML5 Archive build configuration.
 * Keeps `vite.config.ts` and the standalone Netlify deployment completely intact.
 *
 * - `base: './'`: relative asset URLs for nested iframe/CDN hosting.
 * - `playgamaBridge({ mode: 'local' })`: bundles `playgama-bridge.js` locally inside the ZIP
 *   so zero external CDN script fetches are required.
 * - `VITE_ROUTER_MODE='hash'`: uses HashRouter so route reloads never 404 inside subpaths.
 */
export default defineConfig({
  base: './',
  plugins: [react(), playgamaBridge({ mode: 'local' })],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  define: {
    'import.meta.env.VITE_ROUTER_MODE': JSON.stringify('hash'),
  },
  build: {
    outDir: 'dist-playgama',
    emptyOutDir: true,
    sourcemap: false,
  },
});
