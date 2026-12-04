import { defineConfig } from 'vite';
import { pwa } from './build/pwa-plugin';

// Base path: BASE_PATH env or `vite build --base=/play/smelt/`. Defaults to "/".
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [pwa('word-search')],
  server: { host: '127.0.0.1', port: 5551, strictPort: true },
  preview: { host: '127.0.0.1', port: 5552, strictPort: true },
});
