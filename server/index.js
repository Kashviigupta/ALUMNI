import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { load } from './store.js';
import { router } from './routes.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

export function createApp({ fresh = false } = {}) {
  load({ fresh });
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; script-src 'self'; connect-src 'self'; frame-ancestors 'none'");
    next();
  });
  app.use(express.json({ limit: '700kb' }));
  app.get('/api/health', (req, res) => res.json({ ok: true, time: Date.now() }));
  app.use('/api', router);
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));
  const dist = path.join(root, 'dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist, { maxAge: '1h', index: false }));
    app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));
  } else {
    app.get('/', (req, res) => res.type('text').send('API running. Run `npm run build` to build the web app, or `npm run dev` for development.'));
  }
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That upload is too large.' });
    if (err instanceof SyntaxError) return res.status(400).json({ error: 'Malformed request.' });
    console.error(err); res.status(500).json({ error: 'Something went wrong on our side.' });
  });
  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3001;
  createApp({ fresh: process.env.RESET === '1' }).listen(port, () => console.log(`Alumniverse API on http://localhost:${port}`));
}
