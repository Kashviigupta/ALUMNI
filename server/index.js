import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { load, connect, close, ready } from './store.js';
import { housekeeping } from './core.js';
import { router } from './routes.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const PROD = process.env.NODE_ENV === 'production';
const siteUrl = (req) => (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');

export function createApp({ fresh = false, wait = false } = {}) {
  if (!wait) load({ fresh });
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; script-src 'self'; connect-src 'self'; frame-ancestors 'none'");
    if (PROD) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    next();
  });
  app.use(express.json({ limit: '700kb' }));
  app.get('/api/health', (req, res) => res.json({ ok: true, ready, time: Date.now() }));
  app.use('/api', (req, res, next) => { res.setHeader('Cache-Control', 'no-store'); return ready ? next() : res.status(503).setHeader('Retry-After', '5').json({ error: 'Starting up. Try again in a few seconds.' }); });
  app.get('/robots.txt', (req, res) => res.type('text').send(`User-agent: *\nDisallow: /api/\nSitemap: ${siteUrl(req)}/sitemap.xml\n`));
  app.get('/sitemap.xml', (req, res) => res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${siteUrl(req).replace(/[<>&"']/g, '')}/</loc></url></urlset>`));
  app.use('/api', router);
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));
  const dist = path.join(root, 'dist');
  if (fs.existsSync(dist)) {
    app.use('/assets', express.static(path.join(dist, 'assets'), { maxAge: '1y', immutable: true, fallthrough: false }));
    app.use(express.static(dist, { maxAge: '1h', index: false, setHeaders: (res, f) => { if (f.endsWith('sw.js')) res.setHeader('Cache-Control', 'no-cache'); } }));
    app.get('*', (req, res) => { res.setHeader('Cache-Control', 'no-cache'); res.sendFile(path.join(dist, 'index.html')); });
  } else {
    app.get('/', (req, res) => res.type('text').send('API running. Run `npm run build` to build the web app, or `npm run dev` for development.'));
  }
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That upload is too large.' });
    if (err instanceof SyntaxError) return res.status(400).json({ error: 'Malformed request.' });
    if (err.status === 404) return res.status(404).type('text').send('Not found');
    console.error(err); res.status(500).json({ error: 'Something went wrong on our side.' });
  });
  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3001; const pg = !!process.env.DATABASE_URL;
  if (PROD && !process.env.ALUMNIVERSE_SECRET && pg) { console.error('Set ALUMNIVERSE_SECRET to a long random value, or everyone is signed out at each restart.'); process.exit(1); }
  const server = createApp({ fresh: !PROD && process.env.RESET === '1', wait: pg }).listen(port, () => console.log(`ALUMNI ONE on http://localhost:${port}`));
  if (pg) connect().then(() => console.log('Database ready')).catch((e) => { console.error('Database failed:', e.message); process.exit(1); });
  const t = setInterval(() => ready && housekeeping(), 15 * 60 * 1000); t.unref(); setTimeout(() => ready && housekeeping(), 20000).unref();
  let closing = false; const stop = async () => { if (closing) return; closing = true; server.close(); server.closeIdleConnections?.(); await close(); process.exit(0); };
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
}
