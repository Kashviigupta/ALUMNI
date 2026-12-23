// Developer platform: scoped, revocable API keys for ERP / LMS / recruitment integrations, plus webhooks.
import { db, save } from './store.js';
import { sha256, randomToken } from './auth.js';
import { hookUrlOk, emitWebhook } from './webhooks.js';
import { nid } from './core.js';
const bad = (res, c, m) => res.status(c).json({ error: m });
export const EVENTS = ['member.verified', 'intro.requested', 'intro.accepted', 'announcement.published', 'item.created', 'ping'];
const SAMPLE = { members: [{ id: 'sample1', name: 'Sample Member', role: 'alumni', branch: 'CSE', batch: 2015, city: 'Pune', skills: ['Python'] }], events: [{ id: 'sample2', title: 'Sample reunion', start: 1900000000000, city: 'Pune' }], jobs: [{ id: 'sample3', title: 'Sample internship', company: 'Example Ltd', type: 'internship' }], announcements: [{ id: 'sample4', title: 'Sample notice', body: 'Hello', at: 1900000000000 }] };
export function devPublicRoutes(router, { limiter }) {
  router.get('/v1/:resource', limiter(120, 60000), (req, res) => {
    const raw = String(req.headers['x-api-key'] || ''); const k = raw && db.apiKeys.find((x) => x.hash === sha256(raw)); if (!k) return bad(res, 401, 'Send a valid key in the X-Api-Key header.');
    const r = req.params.resource; if (!SAMPLE[r]) return bad(res, 404, `Unknown resource. Use one of: ${Object.keys(SAMPLE).join(', ')}.`); k.lastUsed = Date.now(); k.calls = (k.calls || 0) + 1;
    if (k.sandbox) return res.json({ sandbox: true, data: SAMPLE[r] });
    const lim = Math.min(200, Math.max(1, +req.query.limit || 50)), off = Math.max(0, +req.query.offset || 0); const mine = (x) => x.instId === k.instId; let l;
    if (r === 'members') l = db.users.filter((u) => mine(u) && u.verified && !u.invited && u.role !== 'admin' && u.consent?.directory !== false).map((u) => { const h = u.hidden || []; const g = (f) => (h.includes(f) ? undefined : u[f]); return { id: u.id, name: u.name, role: u.role, branch: u.branch, batch: g('batch'), city: g('city'), company: g('company'), title: g('title'), industry: g('industry'), skills: g('skills') }; });
    else if (r === 'events') l = db.events.filter(mine).map((e) => ({ id: e.id, title: e.title, kind: e.kind, start: e.start, city: e.city })); else if (r === 'jobs') l = db.jobs.filter(mine).map((j) => ({ id: j.id, title: j.title, type: j.type, company: j.company, city: j.city, skills: j.skills, createdAt: j.createdAt }));
    else l = db.announcements.filter((a) => mine(a) && !a.audience?.roles?.length && !a.audience?.branch && !a.audience?.batch).map((a) => ({ id: a.id, title: a.title, body: a.body, at: a.at }));
    res.json({ total: l.length, data: l.slice(off, off + lim) });
  });
}
export function devAdminRoutes(router, { role, audit }) {
  const mine = (req) => (x) => x.instId === req.user.instId;
  router.get('/admin/dev', role('admin'), (req, res) => res.json({ events: EVENTS.filter((e) => e !== 'ping'), keys: db.apiKeys.filter(mine(req)).map(({ hash, ...k }) => k), hooks: db.webhooks.filter(mine(req)).map(({ secret, ...w }) => w) }));
  router.post('/admin/dev/keys', role('admin'), (req, res) => { const name = String(req.body?.name || '').trim().slice(0, 60); if (name.length < 2) return bad(res, 422, 'Name the key after the system that will use it.'); if (db.apiKeys.filter(mine(req)).length >= 10) return bad(res, 409, 'Ten keys is the limit. Revoke one first.'); const raw = `a1_${req.body?.sandbox ? 'test' : 'live'}_${randomToken()}`; db.apiKeys.push({ id: nid('ak'), instId: req.user.instId, name, sandbox: !!req.body?.sandbox, hint: raw.slice(-4), hash: sha256(raw), createdAt: Date.now() }); audit(req, 'apikey.create', name); save(); res.status(201).json({ key: raw }); });
  router.delete('/admin/dev/keys/:id', role('admin'), (req, res) => { db.apiKeys = db.apiKeys.filter((k) => !(k.id === req.params.id && k.instId === req.user.instId)); audit(req, 'apikey.revoke', req.params.id); save(); res.json({ ok: true }); });
  router.post('/admin/dev/hooks', role('admin'), (req, res) => { const url = String(req.body?.url || '').trim().slice(0, 300); if (!hookUrlOk(url)) return bad(res, 422, 'Use a public https address.'); if (db.webhooks.filter(mine(req)).length >= 5) return bad(res, 409, 'Five webhooks is the limit.'); const events = (Array.isArray(req.body?.events) ? req.body.events : []).filter((e) => EVENTS.includes(e)); if (!events.length) return bad(res, 422, 'Pick at least one event.'); const secret = randomToken(); db.webhooks.push({ id: nid('wh'), instId: req.user.instId, url, events, secret, createdAt: Date.now() }); audit(req, 'webhook.create', url); save(); res.status(201).json({ secret }); });
  router.post('/admin/dev/hooks/:id/test', role('admin'), (req, res) => { const w = db.webhooks.find((x) => x.id === req.params.id && x.instId === req.user.instId); if (!w) return bad(res, 404, 'Not found.'); emitWebhook(req.user.instId, 'ping', { hello: true }); res.json({ ok: true }); });
  router.delete('/admin/dev/hooks/:id', role('admin'), (req, res) => { db.webhooks = db.webhooks.filter((w) => !(w.id === req.params.id && w.instId === req.user.instId)); audit(req, 'webhook.delete', req.params.id); save(); res.json({ ok: true }); });
}
