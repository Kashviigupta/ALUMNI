import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ALUMNIVERSE_DB = ':memory:';
const { createApp } = await import('../index.js');
const server = createApp({ fresh: true }).listen(0); const { db } = await import('../store.js'); const base = `http://localhost:${server.address().port}/api`; test.after(() => server.close());
const call = async (path, token, method = 'GET', body) => { const r = await fetch(base + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, body: await r.json().catch(() => null) }; };
const login = async (e) => { const b = (await call('/auth/login', null, 'POST', { email: `${e}.edu`, password: 'alumni123' })).body; return { t: b.token, id: b.user.id }; };
const S = await login('student@aurora'), A = await login('alumni@aurora'), X = await login('admin@aurora'), M = await login('student@meridian'); const raw = (id) => db.users.find((u) => u.id === id);

test('passport is private until shared, and respects each switch and hidden details', async () => {
  const p = (await call('/me/passport', A.t)).body; assert.ok(p.stamps.length >= 3 && p.journey.length && p.share.on === false);
  let pub = (await call(`/passport/${p.code.toLowerCase()}`)).body; assert.equal(pub.valid, true); ['stamps', 'journey', 'photo', 'company', 'title', 'since', 'email'].forEach((k) => assert.equal(pub[k], undefined, k));
  await call('/me/passport', A.t, 'PATCH', { on: true, stamps: false }); pub = (await call(`/passport/${p.code}`)).body; assert.ok(pub.shared && pub.journey.length && pub.company); assert.equal(pub.stamps, undefined);
  raw(A.id).hidden = ['company', 'batch']; pub = (await call(`/passport/${p.code}`)).body; ['company', 'journey', 'batch'].forEach((k) => assert.equal(pub[k], undefined, k)); raw(A.id).hidden = [];
  assert.doesNotMatch(JSON.stringify(pub), /@|phone|passwordHash/); raw(A.id).verified = false; pub = (await call(`/passport/${p.code}`)).body; assert.ok(!pub.valid && !pub.shared); raw(A.id).verified = true;
  assert.equal((await call('/passport/NOPE')).status, 404); assert.equal((await call('/me/passport')).status, 401);
});
test('check-in: host or admin only, right time, right college, gives one stamp', async () => {
  const e = db.events.find((x) => x.instId === raw(X.id).instId && x.start > Date.now()); e.host = A.id; const url = `/events/${e.id}/checkin`; const code = (await call('/me/passport', S.t)).body.code; const count = async () => (await call('/me/passport', S.t)).body.stamps.filter((s) => s.key === `event-${e.id}`).length;
  assert.equal((await call(url, A.t, 'POST', { code })).status, 409); e.start = Date.now() + 3600000;
  assert.equal((await call(url, S.t, 'POST', { code })).status, 403); assert.equal((await call(`/events/${e.id}/attendees`, S.t)).status, 403); assert.equal((await call(url, M.t, 'POST', { code })).status, 404);
  assert.equal((await call(url, A.t, 'POST', { code: (await call('/me/passport', M.t)).body.code })).status, 404); assert.equal((await call(url, A.t, 'POST', { code: 'BAD' })).status, 404);
  const r = await call(url, A.t, 'POST', { code: `https://x.example/#/passport/${code}` }); assert.equal(r.status, 200); assert.equal(await count(), 1); assert.ok(!JSON.stringify(r.body).includes('@'));
  assert.equal((await call(`/events/${e.id}/rsvp`, S.t, 'POST')).status, 409);
  await call(url, X.t, 'POST', { userId: S.id, present: false }); assert.equal(await count(), 0); await call(url, X.t, 'POST', { userId: S.id }); assert.equal(await count(), 1);
  assert.equal(db.notifications.filter((n) => n.userId === S.id && n.title === 'New passport stamp').length, 1);
});
test('journey steps are checked, added and removed; past events are closed', async () => {
  assert.equal((await call('/me/passport/steps', S.t, 'POST', { year: 1800, title: 'Old' })).status, 422); assert.equal((await call('/me/passport/steps', S.t, 'POST', { year: 2024, title: '' })).status, 422);
  const l = (await call('/me/passport/steps', S.t, 'POST', { year: 2024, title: 'Summer internship', org: 'Lab', type: 'intern' })).body; const s = l.find((x) => x.title === 'Summer internship'); assert.equal(s.label, 'Internship');
  assert.ok(!(await call(`/me/passport/steps/${s.i}`, S.t, 'DELETE')).body.some((x) => x.title === 'Summer internship')); assert.equal((await call('/me/passport/steps/99', S.t, 'DELETE')).status, 404);
  const past = db.events.find((x) => x.instId === raw(S.id).instId && x.start < Date.now() - 86400000); assert.equal((await call(`/events/${past.id}/rsvp`, S.t, 'POST')).status, 409);
});
