import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ALUMNIVERSE_DB = ':memory:';
const { createApp } = await import('../index.js');  const { publicIp, hookUrlOk } = await import('../webhooks.js'); const { housekeeping } = await import('../core.js');
const server = createApp({ fresh: true }).listen(0); const { db } = await import('../store.js'); const base = `http://localhost:${server.address().port}/api`; test.after(() => server.close());
const call = async (path, { token, method = 'GET', body, headers = {} } = {}) => { const r = await fetch(base + path, { method, headers: { ...headers, ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => null) }; };
const T = {}; for (const c of ['aurora', 'meridian']) for (const r of ['student', 'alumni', 'faculty', 'admin']) { const x = (await call('/auth/login', { method: 'POST', body: { email: `${r}@${c}.edu`, password: 'alumni123' } })).body; T[`${r}@${c}`] = { token: x.token, id: x.user.id }; }
const S = T['student@aurora'], A = T['alumni@aurora'], F = T['faculty@aurora'], X = T['admin@aurora'], M = T['student@meridian'];
const as = (u, path, method, body) => call(path, { token: u.token, method, body }); const raw = (id) => db.users.find((u) => u.id === id);

test('introductions: request, duplicate, accept with chosen contact details, complete, feedback', async () => {
  const msg = 'I study computer science and would like your advice on choosing a first team.';
  assert.equal((await as(S, '/intros', 'POST', { toId: A.id, message: 'hi' })).status, 422);
  const r = await as(S, '/intros', 'POST', { toId: A.id, kind: 'career', message: msg, shareEmail: true }); assert.equal(r.status, 201); const id = r.body.id;
  assert.equal((await as(S, '/intros', 'POST', { toId: A.id, message: msg })).status, 409);
  assert.equal((await as(F, `/intros/${id}`, 'PATCH', { status: 'accepted' })).status, 404); // not theirs
  assert.equal((await as(S, `/intros/${id}`, 'PATCH', { status: 'accepted' })).status, 409); // sender cannot accept
  let seen = (await as(A, '/intros')).body.find((i) => i.id === id); assert.equal(seen.contact.email, undefined); // nothing shared before acceptance
  await as(A, `/intros/${id}`, 'PATCH', { status: 'accepted', response: 'Happy to talk', shareEmail: false });
  seen = (await as(A, '/intros')).body.find((i) => i.id === id); assert.equal(seen.contact.email, 'student@aurora.edu');
  const mine = (await as(S, '/intros')).body.find((i) => i.id === id); assert.equal(mine.contact.email, undefined); assert.equal(mine.status, 'accepted');
  assert.equal((await as(S, `/intros/${id}`, 'PATCH', { feedback: { useful: true, note: 'Great' } })).status, 200); assert.equal((await as(S, `/intros/${id}`, 'PATCH', { status: 'completed' })).body.status, 'completed');
  assert.ok((await as(S, '/notifications')).body.items.some((n) => /accepted your request/.test(n.title)));
  assert.equal((await as(S, `/members/${A.id}/endorse`, 'POST', { skill: raw(A.id).skills[0] })).body.endorsed, true);
});
test('introductions: receiver settings and blocks are respected everywhere', async () => {
  const al = db.users.filter((u) => u.instId === raw(S.id).instId && u.role === 'alumni' && u.verified && !u.demo); const t = al[9]; t.introFrom = 'alumni-faculty';
  assert.equal((await as(S, '/intros', 'POST', { toId: t.id, message: 'I would like to learn how you started in this field.' })).status, 403);
  db.blocks.push({ id: 'b1', by: t.id, target: S.id }); assert.equal((await as(S, `/members/${t.id}`)).status, 404); assert.equal((await as(S, `/alumni/${t.id}`)).status, 404); assert.equal((await as(S, '/messages', 'POST', { to: t.id, body: 'Hello there' })).status, 404); assert.ok(!(await as(S, '/members?limit=60&role=alumni')).body.items.some((x) => x.id === t.id)); db.blocks.pop();
});
test('hidden fields never leave the server, and cannot be found by searching', async () => {
  await as(A, '/me/profile', 'PUT', { hidden: ['company', 'city'] }); const u = raw(A.id);
  for (const p of [`/members/${A.id}`, `/alumni/${A.id}`]) { const b = (await as(S, p)).body; assert.equal(b.company, undefined, p); assert.equal(b.city, undefined, p); assert.equal(b.lat, undefined, p); assert.equal(b.passwordHash, undefined); assert.equal(b.hidden, undefined); }
  assert.ok(!(await as(S, `/directory?company=${encodeURIComponent(u.company)}&limit=100`)).body.items.some((x) => x.id === A.id)); assert.ok(!(await as(S, `/members?city=${u.city}&limit=60`)).body.items.some((x) => x.id === A.id));
  assert.ok(!(await as(S, '/search/smart', 'POST', { q: `alumni in ${u.city}` })).body.items.some((x) => x.id === A.id)); await as(A, '/me/profile', 'PUT', { hidden: [] });
});
test('smart search filters on place and role, and explains each result', async () => {
  const r = (await as(S, '/search/smart', 'POST', { q: 'alumni in Bengaluru with skills in system design' })).body; assert.equal(r.understood.role, 'alumni'); assert.deepEqual(r.understood.cities, ['Bengaluru']);
  assert.ok(r.items.every((x) => x.city === 'Bengaluru' && x.role === 'alumni' && x.reasons.length)); const none = (await as(S, '/search/smart', 'POST', { q: 'zzqx underwater basket' })).body; assert.equal(none.items.length, 0);
});
test('cross-college: only opted-in members, no messages before an introduction', async () => {
  const other = db.users.filter((u) => u.instId === raw(M.id).instId && u.role === 'alumni' && u.verified); const yes = other.find((u) => u.consent.crossCollege), no = other.find((u) => !u.consent.crossCollege);
  assert.equal((await as(S, `/members/${yes.id}`)).status, 200); assert.equal((await as(S, `/members/${no.id}`)).status, 404); assert.equal((await as(S, '/messages', 'POST', { to: yes.id, body: 'Hello' })).status, 404);
  assert.ok((await as(S, '/members?limit=60')).body.items.every((x) => !x.college)); await as(X, '/admin/network', 'PATCH', { crossNetwork: false }); assert.equal((await as(S, `/members/${yes.id}`)).status, 404); await as(X, '/admin/network', 'PATCH', { crossNetwork: true });
});
test('exchange: business enquiry, review rules, proposals and private replies', async () => {
  const b = { title: 'Test Works', body: 'We test things carefully.', category: 'Consulting', services: ['Testing'] }; assert.equal((await as(S, '/hub/business', 'POST', b)).status, 403); assert.equal((await as(A, '/hub/business', 'POST', { ...b, url: 'javascript:alert(1)' })).status, 422);
  const it = (await as(A, '/hub/business', 'POST', b)).body; assert.equal(it.checked, false); assert.equal((await as(A, `/items/${it.id}`, 'PATCH', { checked: true })).status, 403); assert.equal((await as(X, `/items/${it.id}`, 'PATCH', { checked: true })).body.checked, true);
  assert.equal((await as(F, `/items/${it.id}/review`, 'POST', { rating: 5 })).status, 403); assert.equal((await as(F, `/items/${it.id}/respond`, 'POST', { body: 'Could you test our lab equipment?' })).status, 201);
  assert.equal((await as(S, `/items/${it.id}`)).body.responseList.length, 0); assert.equal((await as(X, `/items/${it.id}`)).body.responseList.length, 0); const rs = (await as(A, `/items/${it.id}`)).body.responseList[0]; assert.equal((await as(F, `/responses/${rs.id}`, 'PATCH', { status: 'accepted' })).status, 409);
  await as(A, `/responses/${rs.id}`, 'PATCH', { status: 'accepted' }); assert.equal((await as(F, `/items/${it.id}/review`, 'POST', { rating: 4, body: 'Good work' })).status, 201); await as(A, `/items/${it.id}`, 'PATCH', { ...b, title: 'Renamed' }); assert.equal(db.items.find((x) => x.id === it.id).checked, false); // edits need a new check
  assert.equal((await as(F, `/items/${it.id}`, 'DELETE')).status, 403); assert.equal((await as(A, `/items/${it.id}`, 'DELETE')).status, 200);
});
test('every exchange type can be created, listed, opened and removed', async () => {
  const types = (await as(X, '/hub')).body; for (const [k, d] of Object.entries(types)) { const who = d.create.includes('alumni') ? A : X; const body = Object.fromEntries(d.fields.filter((f) => f.req).map((f) => [f.k, f.type === 'lessons' ? [{ title: 'One', body: 'x' }] : f.type === 'list' ? ['a'] : `Sample ${f.k}`])); const r = await as(who, `/hub/${k}`, 'POST', body); assert.equal(r.status, 201, k); assert.equal((await as(who, `/items/${r.body.id}`)).status, 200, k); assert.ok((await as(who, `/hub/${k}`)).body.items.some((x) => x.id === r.body.id), k); if (d.needsApproval) assert.equal((await as(S, `/items/${r.body.id}`)).status, 404); assert.equal((await as(who, `/items/${r.body.id}`, 'DELETE')).status, 200, k); }
});
test('courses: locked until joined, progress, certificate can be checked', async () => {
  const c = db.items.find((x) => x.type === 'course' && x.instId === raw(F.id).instId); assert.ok((await as(F, `/items/${c.id}`)).body.lessons[1].locked || c.ownerId === F.id); await as(F, `/items/${c.id}/enrol`, 'POST'); let r; for (const l of c.lessons) r = await as(F, `/items/${c.id}/lesson`, 'POST', { lessonId: l.id });
  const code = r.body.enrolled.certificate.code; assert.equal((await as(S, `/certificates/${code}`)).body.course, c.title); assert.equal((await as(S, '/certificates/NOPE')).status, 404);
});
test('privileges: codes are stable, membership card verifies publicly', async () => {
  const o = db.items.find((x) => x.type === 'offer' && x.instId === raw(S.id).instId); const a = (await as(S, `/items/${o.id}/redeem`, 'POST')).body.code; assert.equal((await as(S, `/items/${o.id}/redeem`, 'POST')).body.code, a); const c = (await as(S, '/me/card')).body.code; const v = (await call(`/card/${c}`)).body; assert.equal(v.valid, true); assert.equal(v.email, undefined);
});
test('announcements reach only their audience, with view counts', async () => {
  const r = await as(X, '/admin/announcements', 'POST', { title: 'For faculty', body: 'Hello', roles: ['faculty'] }); assert.equal(r.status, 201); assert.ok(!(await as(S, '/announcements')).body.some((a) => a.title === 'For faculty')); assert.ok(!(await as(S, '/dashboard')).body.announcements.some((a) => a.title === 'For faculty')); const f = (await as(F, '/announcements')).body.find((a) => a.title === 'For faculty'); assert.ok(f); assert.equal(f.seen, undefined); assert.equal((await as(X, '/announcements')).body.find((a) => a.title === 'For faculty').views, 1);
});
test('admin: import, roles, suspend, audit and pilot numbers; not open to others', async () => {
  const csv = 'Name,Email,Role,Branch,Batch\n"Rao, Asha",asha@example.org,alumni,CSE,2011\nBad,notanemail,alumni,,\nStudent,student@aurora.edu,student,CSE,2\n'; assert.equal((await as(S, '/admin/import', 'POST', { csv })).status, 403); const r = (await as(X, '/admin/import', 'POST', { csv })).body; assert.equal(r.added, 1); assert.equal(r.skipped, 1); assert.equal(r.errors.length, 1);
  const u = db.users.find((x) => x.email === 'asha@example.org'); assert.equal((await as(S, `/members/${u.id}`)).status, 404); assert.ok(!(await as(S, '/directory?limit=100')).body.items.some((x) => x.id === u.id)); // hidden until they join
  const link = (await as(X, `/admin/members/${u.id}/link`, 'POST')).body.path; const token = link.split('token=')[1]; assert.equal((await call('/auth/reset', { method: 'POST', body: { token, password: 'longenough1' } })).status, 200); assert.equal((await call('/auth/reset', { method: 'POST', body: { token, password: 'longenough1' } })).status, 400); const lg = await call('/auth/login', { method: 'POST', body: { email: u.email, password: 'longenough1' } }); assert.equal(lg.status, 200);
  assert.equal((await call('/admin/audit', { token: lg.body.token })).status, 403); await as(X, `/admin/members/${u.id}`, 'PATCH', { extraRoles: ['admin'] }); assert.equal((await call('/admin/audit', { token: lg.body.token })).status, 200); await as(X, `/admin/members/${u.id}`, 'PATCH', { verified: false }); assert.equal((await call('/me', { token: lg.body.token })).status, 401);
  assert.equal((await as(X, `/admin/members/${M.id}`, 'PATCH', { extraRoles: ['admin'] })).status, 404); const p = (await as(X, '/admin/pilot?days=30')).body; assert.ok(p.intros > 0 && p.searches > 0 && p.roles.length === 3 && p.benchmark.colleges === 3); assert.ok((await as(X, '/admin/audit')).body.some((a) => a.action === 'members.import'));
});
test('admins cannot read private messages, introductions or mentoring requests', async () => {
  assert.equal((await as(X, '/intros')).body.length, 0); assert.equal((await as(X, '/mentorships')).body.length, 0); const m = db.messages.find((x) => x.instId === raw(X.id).instId && ![x.from, x.to].includes(X.id)); const seen = (await as(X, `/messages/${m.to}`)).body; assert.equal(seen.messages.length, 0);
});
test('developer API: scoped keys, sandbox, revocation; webhook addresses are screened', async () => {
  const k = (await as(X, '/admin/dev/keys', 'POST', { name: 'ERP' })).body.key; const h = { 'X-Api-Key': k }; const r = await call('/v1/members', { headers: h }); assert.equal(r.status, 200); assert.ok(r.body.data.length > 10 && r.body.data.every((x) => !x.email && !x.phone && raw(x.id).instId === raw(X.id).instId)); assert.equal((await call('/v1/members')).status, 401);
  const list = (await as(X, '/admin/dev')).body; assert.equal(list.keys[0].hash, undefined); await as(X, `/admin/dev/keys/${list.keys[0].id}`, 'DELETE'); assert.equal((await call('/v1/members', { headers: h })).status, 401); const sb = (await as(X, '/admin/dev/keys', 'POST', { name: 'Test', sandbox: true })).body.key; assert.equal((await call('/v1/members', { headers: { 'X-Api-Key': sb } })).body.sandbox, true);
  for (const u of ['http://example.com/x', 'https://127.0.0.1/', 'https://localhost/', 'https://a:b@example.com/', 'https://[::1]/']) assert.equal(hookUrlOk(u), false, u); for (const ip of ['10.0.0.1', '169.254.169.254', '127.0.0.1', '::1', '::ffff:10.0.0.1', 'fd00::1', '192.168.1.1', '64:ff9b::a00:1']) assert.equal(publicIp(ip), false, ip); assert.equal(publicIp('8.8.8.8'), true);
});
test('jobs: fit explains itself, alumni can apply to executive roles', async () => { const l = (await as(S, '/jobs')).body; assert.ok(l.every((j) => Array.isArray(j.reasons) && Array.isArray(j.missing))); const e = (await as(A, '/jobs?type=executive')).body[0]; assert.equal((await as(A, `/jobs/${e.id}/apply`, 'POST', {})).status, 201); await as(S, '/match/dismiss', 'POST', { id: l[0].id, kind: 'job' }); assert.ok(!(await as(S, '/jobs')).body.some((j) => j.id === l[0].id)); });
test('deleting an account removes the person from every collection', async () => {
  const r = await call('/auth/register', { method: 'POST', body: { instSlug: 'aurora', role: 'student', name: 'Temp Person', email: 'temp@aurora.edu', password: 'longenough1', branch: 'CSE' } }); const id = r.body.user.id; const t = { token: r.body.token }; await as(t, '/hub/startup', 'POST', { title: 'Temp', body: 'A temporary idea for the test.' }); await as(t, '/questions', 'POST', { title: 'A temporary question here?' }); await as(t, '/intros', 'POST', { toId: A.id, message: 'I would like to hear about your work.' }); await as(t, '/feedback', 'POST', { body: 'Nice', rating: 5 });
  assert.equal((await as(t, '/me', 'DELETE')).status, 200); const { audit, history, notifications, ...rest } = db; assert.ok(!JSON.stringify(rest).includes(`"${id}"`));
});
test('contact form, housekeeping reminders and public config', async () => { assert.equal((await call('/contact', { method: 'POST', body: { name: 'Asha', email: 'a@b.co', message: 'We would like to join.', instSlug: 'aurora' } })).status, 201); assert.equal((await as(X, '/admin/inbox')).body.contacts.length, 1); const e = db.events.find((x) => x.start > Date.now()); e.start = Date.now() + 3600000; db.rsvps.push({ eventId: e.id, userId: S.id, at: 1 }); housekeeping(); assert.ok(db.notifications.some((n) => n.kind === 'event' && n.userId === S.id)); assert.equal((await call('/config')).body.demo, true); });

test('dashboard data: views, to-dos, suggestions, network lists and favourites', async () => {
  const before = (await as(A, '/home')).body; assert.ok(before.views.week > 0 && before.requests.length && before.todos.length);
  await as(S, `/members/${A.id}`); assert.equal((await as(A, '/home')).body.views.week, before.views.week + 1);
  const t = (await as(A, '/todos', 'POST', { title: 'Call the lab', due: Date.now() + 1800000 })).body; let h = (await as(A, '/home')).body; assert.ok(h.todos.some((x) => x.id === t.id)); assert.equal(h.next.title, 'Call the lab');
  assert.equal((await as(S, `/todos/${t.id}`, 'PATCH', { done: true })).status, 404); await as(A, `/todos/${t.id}`, 'PATCH', { done: true });
  const s = h.todos.find((x) => x.suggested); if (s) { await as(A, `/todos/${s.id}`, 'PATCH', {}); h = (await as(A, '/home')).body; assert.ok(!h.todos.some((x) => x.id === s.id)); }
  assert.equal((await as(A, '/todos', 'POST', { title: ' ' })).status, 422);
  for (const tab of ['match', 'recent', 'viewed']) { const l = (await as(S, `/suggestions?tab=${tab}`)).body; assert.ok(l.length && l.length <= 8 && l.every((x) => ['weak', 'good', 'strong'].includes(x.strength) && x.email === undefined)); }
  const n = (await as(A, '/network/mine')).body; assert.ok(n.items.length === n.counts.all && n.items.every((x) => x.connected) && n.activity.length);
  const id = n.items[0].id; const was = n.items[0].favourite; assert.equal((await as(A, '/favourites', 'POST', { id })).body.favourite, !was); assert.equal((await as(A, '/favourites', 'POST', { id: M.id === id ? 'x' : 'nope' })).status, 404);
});

test('photos: JPEG only, served by random key, replaced and removed', async () => {
  const jpg = `/9j/${'A'.repeat(200)}`; assert.equal((await as(A, '/me/photo', 'PUT', { data: 'PHN2Zz4=' })).status, 422); assert.equal((await as(A, '/me/photo', 'PUT', { data: `/9j/${'A'.repeat(85000)}` })).status, 422);
  const k = (await as(A, '/me/photo', 'PUT', { data: jpg })).body.photo; const r = await fetch(`${base}/photos/${k}`); assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'image/jpeg');
  assert.equal((await as(S, `/members/${A.id}`)).body.photo, k); assert.equal((await as(S, `/members/${A.id}`)).body.favourites, undefined);
  const k2 = (await as(A, '/me/photo', 'PUT', { data: jpg })).body.photo; assert.notEqual(k, k2); assert.equal((await fetch(`${base}/photos/${k}`)).status, 404);
  await as(A, '/me/photo', 'DELETE'); assert.equal((await fetch(`${base}/photos/${k2}`)).status, 404);
});
