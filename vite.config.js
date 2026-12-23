import { defineConfig } from 'vite';
import path from 'node:path';

// `STATIC=1 vite build` makes a backend-free build for GitHub Pages: the same API router
// runs in the browser (see web/src/demo). Normal builds talk to the Express server.
const STATIC = process.env.STATIC === '1';
const demo = (f) => path.resolve('web/src/demo', f);
const swap = {
  name: 'static-demo-swap',
  enforce: 'pre',
  resolveId(src, importer) {
    if (!STATIC || !importer || !importer.includes('/server/')) return null;
    if (src === 'express') return demo('express.js');
    if (/\/auth\.js$/.test(src)) return demo('auth.js');
    if (/\/store\.js$/.test(src)) return demo('store.js');
    if (/\/mail\.js$/.test(src)) return demo('mail.js');
    if (/\/webhooks\.js$/.test(src)) return demo('webhooks.js');
    return null;
  },
};

export default defineConfig({
  root: 'web',
  base: STATIC ? './' : '/',
  plugins: [swap],
  define: { 'import.meta.env.VITE_STATIC': JSON.stringify(STATIC) },
  build: { outDir: '../dist', emptyOutDir: true, chunkSizeWarningLimit: 1200 },
  server: { port: 5173, proxy: { '/api': 'http://localhost:3001' } },
});
