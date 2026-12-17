// Runs the real API router (server/routes.js) inside the browser and answers /api calls from it.
import { load } from './store.js';
import { router } from '../../../server/routes.js';

let ready;
export async function demoFetch(path, { method = 'GET', body, token, headers: extra = {} } = {}) {
  ready ||= load();
  const [p, qs] = path.split('?');
  const query = Object.fromEntries(new URLSearchParams(qs || ''));
  const headers = {};
  const req = { method, path: p, baseUrl: '/api', query, body: body ?? {}, params: {}, ip: 'local', headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k.toLowerCase(), v])) } };
  return new Promise((resolve) => {
    const res = {
      done: false, code: 200,
      status(c) { this.code = c; return this; },
      setHeader(k, v) { headers[k.toLowerCase()] = v; },
      json(o) { this.finish(JSON.stringify(o), 'application/json'); },
      send(t) { this.finish(String(t), headers['content-type'] || 'text/plain'); },
      finish(text, type) { if (this.done) return; this.done = true; resolve(new Response(text, { status: this.code, headers: { 'Content-Type': type } })); },
    };
    if (p === '/health') return res.json({ ok: true, static: true });
    router.handle(req, res); // the shim answers 404 itself when nothing matches
  });
}
