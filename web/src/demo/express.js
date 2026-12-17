// Minimal in-browser stand-in for the parts of Express the API uses.
// Only loaded in the static (GitHub Pages) build.
const compile = (p) => {
  const keys = [];
  const re = new RegExp('^' + p.replace(/:([A-Za-z0-9_]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
  return { re, keys };
};

function Router() {
  const layers = [];
  const add = (method) => (path, ...fns) => { layers.push({ method, ...compile(path), fns }); return r; };
  const r = {
    get: add('GET'), post: add('POST'), patch: add('PATCH'), put: add('PUT'), delete: add('DELETE'),
    use(fn) { layers.push({ method: null, re: /.*/, keys: [], fns: [fn] }); return r; },
    async handle(req, res) {
      const flat = [];
      for (const l of layers) {
        if (l.method && l.method !== req.method) continue;
        const m = l.re.exec(req.path);
        if (!m) continue;
        const params = {}; l.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
        for (const fn of l.fns) flat.push({ fn, params });
      }
      let i = 0;
      const next = async () => {
        if (res.done) return;
        const step = flat[i++];
        if (!step) return res.status(404).json({ error: 'Not found.' });
        req.params = step.params;
        try { await step.fn(req, res, next); } catch (e) { console.error(e); if (!res.done) res.status(500).json({ error: 'Something went wrong on our side.' }); }
      };
      await next();
    },
  };
  return r;
}
const express = () => { throw new Error('not supported in the static build'); };
express.Router = Router;
export default express;
