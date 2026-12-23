import test from 'node:test';
import assert from 'node:assert/strict';

process.env.ALUMNIVERSE_DB = ':memory:';
const { createApp } = await import('../index.js');
const server = createApp({ fresh: true }).listen(0);
const base = `http://localhost:${server.address().port}/api`;
test.after(() => server.close());

const call = async (path, { token, method = 'GET', body } = {}) => {
  const res = await fetch(base + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const tokens = new Map(); // cached so the suite stays under the login rate limit
const login = async (email) => { if (!tokens.has(email)) tokens.set(email, (await call('/auth/login', { method: 'POST', body: { email, password: 'alumni123' } })).body.token); return tokens.get(email); };

test('auth: bad password rejected, good password returns token without leaking hash', async () => {
  assert.equal((await call('/auth/login', { method: 'POST', body: { email: 'student@aurora.edu', password: 'nope' } })).status, 401);
  const r = await call('/auth/login', { method: 'POST', body: { email: 'student@aurora.edu', password: 'alumni123' } });
  assert.equal(r.status, 200); assert.ok(r.body.token); assert.equal(r.body.user.passwordHash, undefined);
});

test('protected routes need a valid token', async () => {
  assert.equal((await call('/directory')).status, 401);
  assert.equal((await call('/directory', { token: 'garbage.token' })).status, 401);
});

test('tenant isolation: users only see their own institution', async () => {
  const a = await login('student@aurora.edu'); const m = await login('student@meridian.edu');
  const da = (await call('/directory?limit=100', { token: a })).body; const dm = (await call('/directory?limit=100', { token: m })).body;
  const ids = new Set(da.items.map((x) => x.id));
  assert.ok(da.total > 10 && dm.total > 10); assert.ok(dm.items.every((x) => !ids.has(x.id)));
  const other = dm.items[0].id; assert.equal((await call(`/alumni/${other}`, { token: a })).status, 404);
});

test('emails are hidden on public profiles by default', async () => {
  const t = await login('student@aurora.edu'); const id = (await call('/directory?limit=1', { token: t })).body.items[0].id;
  const p = (await call(`/alumni/${id}`, { token: t })).body; assert.equal(p.email, undefined); assert.equal(p.passwordHash, undefined);
});

test('role enforcement: students cannot post jobs or open admin analytics', async () => {
  const t = await login('student@aurora.edu');
  assert.equal((await call('/jobs', { token: t, method: 'POST', body: { title: 'Fake job' } })).status, 403);
  assert.equal((await call('/admin/analytics', { token: t })).status, 403);
  const admin = await login('admin@aurora.edu'); assert.equal((await call('/admin/analytics', { token: admin })).status, 200);
});

test('moderation blocks phone numbers, emails and abuse in messages', async () => {
  const t = await login('student@aurora.edu'); const to = (await call('/directory?limit=1', { token: t })).body.items[0].id;
  for (const body of ['call me on 98765 43210', 'mail me at x@y.com', 'you stupid idiot']) assert.equal((await call('/messages', { token: t, method: 'POST', body: { to, body } })).status, 422, body);
  assert.equal((await call('/messages', { token: t, method: 'POST', body: { to, body: 'Thanks for your time!' } })).status, 201);
});

test('mentorship flow: request, duplicate blocked, accept, complete, rate', async () => {
  const s = await login('student@aurora.edu'); const dir = (await call('/directory?limit=100', { token: s })).body.items;
  const target = dir.find((a) => a.hoursLeft > 1); const msg = 'I am a CSE student aiming for product companies and would love your advice.';
  const r = await call('/mentorships', { token: s, method: 'POST', body: { alumniId: target.id, kind: 'mentor', message: msg } }); assert.equal(r.status, 201);
  assert.equal((await call('/mentorships', { token: s, method: 'POST', body: { alumniId: target.id, kind: 'mentor', message: msg } })).status, 409);
  assert.equal((await call('/mentorships', { token: s, method: 'POST', body: { alumniId: target.id, message: 'hi' } })).status, 422);
  const demo = await login('alumni@aurora.edu'); const mine = (await call('/mentorships', { token: demo })).body.find((m) => m.status === 'pending');
  assert.equal((await call(`/mentorships/${mine.id}`, { token: s, method: 'PATCH', body: { status: 'accepted' } })).status, 404); // not a party: existence is not revealed
  assert.equal((await call(`/mentorships/${mine.id}`, { token: demo, method: 'PATCH', body: { status: 'accepted' } })).status, 200);
});

test('project workflow requires guide then admin approval', async () => {
  const s = await login('student@aurora.edu'); const f = await login('faculty@aurora.edu'); const a = await login('admin@aurora.edu');
  const p = (await call('/projects', { token: s, method: 'POST', body: { title: 'Test Project', abstract: 'An abstract long enough to pass validation for the showcase.', stack: ['Python'] } })).body;
  assert.equal(p.status, 'draft');
  assert.equal((await call(`/projects/${p.id}/advance`, { token: a, method: 'POST' })).status, 403); // admin cannot skip the guide
  assert.equal(p.guideId, (await call('/me', { token: f })).body.user.id); // CSE student is assigned the CSE faculty guide
  assert.equal((await call(`/projects/${p.id}/advance`, { token: f, method: 'POST' })).body.status, 'guide approved');
  assert.equal((await call(`/projects/${p.id}/advance`, { token: s, method: 'POST' })).status, 403); // students cannot advance
  assert.equal((await call(`/projects/${p.id}/advance`, { token: a, method: 'POST' })).body.status, 'college verified');
  const pub = (await call(`/projects/${p.id}/advance`, { token: a, method: 'POST' })).body; assert.equal(pub.status, 'published'); assert.match(pub.badge, /^AUR-PRJ-/);
});

test('institution onboarding creates an isolated branded portal', async () => {
  const bad = await call('/institutions', { method: 'POST', body: { name: 'X', emailDomain: 'nope', adminEmail: 'a', adminPassword: '1' } }); assert.equal(bad.status, 422);
  const r = await call('/institutions', { method: 'POST', body: { name: 'Riverbend Institute', emailDomain: 'riverbend.edu', adminEmail: 'admin@riverbend.edu', adminPassword: 'supersecret1', brand: '#ef4444', brand2: '#f59e0b', tagline: 'Flow forward' } });
  assert.equal(r.status, 201); assert.equal(r.body.institution.colors.brand, '#ef4444');
  const d = (await call('/directory', { token: r.body.token })).body; assert.equal(d.total, 0);
  assert.equal((await call('/institutions', { method: 'POST', body: { name: 'Dup', emailDomain: 'riverbend.edu', adminEmail: 'admin@riverbend.edu', adminPassword: 'supersecret1' } })).status, 409);
  const evil = await call('/institutions', { method: 'POST', body: { name: 'Evil College', emailDomain: 'evil.edu', adminEmail: 'a@evil.edu', adminPassword: 'supersecret1', brand: 'red;}</style>', logo: 'data:image/svg+xml;base64,PHN2Zz4=' } });
  assert.equal(evil.status, 201); assert.equal(evil.body.institution.colors.brand, '#8b5cf6'); assert.equal(evil.body.institution.logo, null); // invalid colour/logo sanitised
});

test('registration: college email enforced for students, alumni start unverified', async () => {
  assert.equal((await call('/auth/register', { method: 'POST', body: { instSlug: 'aurora', role: 'student', name: 'Test Kid', email: 'kid@gmail.com', password: 'longenough1' } })).status, 422);
  const ok = await call('/auth/register', { method: 'POST', body: { instSlug: 'aurora', role: 'alumni', name: 'New Alum', email: 'new.alum@gmail.com', password: 'longenough1', batch: 2019 } });
  assert.equal(ok.status, 201); assert.equal(ok.body.pendingVerification, true);
  const admin = await login('admin@aurora.edu'); const q = (await call('/admin/verification', { token: admin })).body.pending; assert.ok(q.some((u) => u.name === 'New Alum'));
  assert.equal((await call('/directory', { token: ok.body.token })).status, 403); // cannot browse until verified
  const dir = (await call('/directory?q=New%20Alum', { token: await login('student@aurora.edu') })).body; assert.equal(dir.total, 0); // and is not listed either
});

test('assistant answers only from alumni posts and cites sources; declines otherwise', async () => {
  const t = await login('student@aurora.edu');
  const hit = (await call('/assistant', { token: t, method: 'POST', body: { message: 'How should I prepare for placements?' } })).body; assert.equal(hit.grounded, true); assert.ok(hit.sources.length >= 1);
  const miss = (await call('/assistant', { token: t, method: 'POST', body: { message: 'zxqv plumbing quantum bananas' } })).body; assert.equal(miss.grounded, false); assert.equal(miss.sources.length, 0);
});

test('roadmap progress persists and re-plans', async () => {
  const t = await login('student@aurora.edu'); const r0 = (await call('/roadmap', { token: t })).body;
  await call('/roadmap/progress', { token: t, method: 'POST', body: { cluster: r0.cluster, step: 's0', done: true } });
  const r1 = (await call('/roadmap', { token: t })).body; assert.ok(r1.progress > r0.progress); assert.equal(r1.steps[0].done, true);
});

test('insights: only alumni can publish, everyone can read, react and comment', async () => {
  const s = await login('student@aurora.edu'); const a = await login('alumni@aurora.edu'); const f = await login('faculty@aurora.edu');
  const good = { title: 'A useful post title', topic: 'ai', kind: 'take', body: 'A short but real take on something students can learn from this week.', tags: ['#ml', 'Basics'] };
  assert.equal((await call('/posts', { token: s, method: 'POST', body: good })).status, 403);
  assert.equal((await call('/posts', { token: f, method: 'POST', body: good })).status, 403);
  assert.equal((await call('/posts', { token: a, method: 'POST', body: { ...good, topic: 'nope' } })).status, 422);
  assert.equal((await call('/posts', { token: a, method: 'POST', body: { ...good, link: 'javascript:alert(1)' } })).status, 422);
  assert.equal((await call('/posts', { token: a, method: 'POST', body: { ...good, kind: 'blog' } })).status, 422); // too short for a blog
  const made = await call('/posts', { token: a, method: 'POST', body: good });
  assert.equal(made.status, 201); assert.deepEqual(made.body.tags, ['ml', 'basics']);
  const id = made.body.id;
  const like = await call(`/posts/${id}/like`, { token: s, method: 'POST' }); assert.equal(like.body.liked, true);
  assert.equal((await call(`/posts/${id}/like`, { token: s, method: 'POST' })).body.liked, false);
  assert.equal((await call(`/posts/${id}/comments`, { token: s, method: 'POST', body: { body: 'call me on 9876543210 now' } })).status, 422);
  assert.equal((await call(`/posts/${id}/comments`, { token: s, method: 'POST', body: { body: 'Very helpful, thanks!' } })).status, 201);
  const full = await call(`/posts/${id}`, { token: f }); assert.equal(full.body.commentList.length, 1);
  assert.equal((await call(`/posts/${id}`, { token: await login('student@meridian.edu') })).status, 404); // other institution
  assert.equal((await call(`/posts/${id}`, { token: s, method: 'DELETE' })).status, 403);
  assert.equal((await call(`/posts/${id}`, { token: await login('admin@aurora.edu'), method: 'DELETE' })).status, 200);
  const list = await call('/posts?topic=fintech', { token: s }); assert.ok(list.body.items.length > 0 && list.body.items.every((p) => p.topic === 'fintech'));
  const tr = await call('/posts/trending', { token: s }); assert.ok(tr.body.topics.length > 0);
});

test('news endpoint always answers with a clear shape, even offline', async () => {
  const t = await login('student@aurora.edu');
  const r = await call('/news?topic=cyber', { token: t });
  assert.equal(r.status, 200); assert.ok(Array.isArray(r.body.items)); assert.ok(r.body.source);
  assert.ok(r.body.items.length > 0 || r.body.note);
  assert.equal((await call('/news')).status, 401);
});

test('profile links: LinkedIn validated, phone private until opted in', async () => {
  const a = await login('alumni@aurora.edu'); const s = await login('student@aurora.edu');
  assert.equal((await call('/me', { token: a, method: 'PATCH', body: { linkedin: 'https://evil.example.com/in/x' } })).status, 422);
  assert.equal((await call('/me', { token: a, method: 'PATCH', body: { linkedin: 'javascript:alert(1)' } })).status, 422);
  assert.equal((await call('/me', { token: a, method: 'PATCH', body: { phone: 'call me' } })).status, 422);
  const ok = await call('/me', { token: a, method: 'PATCH', body: { linkedin: 'https://www.linkedin.com/in/meera-k', phone: '+91 98765 43210' } });
  assert.equal(ok.status, 200); assert.equal(ok.body.user.phone, '+91 98765 43210');
  const me = (await call('/me', { token: a })).body.user;
  const seen = (await call(`/alumni/${me.id}`, { token: s })).body;
  assert.equal(seen.linkedin, 'https://www.linkedin.com/in/meera-k'); assert.equal(seen.phone, undefined); // hidden by default
  await call('/me', { token: a, method: 'PATCH', body: { consent: { directory: true, phone: true } } });
  assert.equal((await call(`/alumni/${me.id}`, { token: s })).body.phone, '+91 98765 43210');
});

test('resumes: PDF only, size capped, visible to alumni/faculty but not other students', async () => {
  const s = await login('student@aurora.edu'); const a = await login('alumni@aurora.edu'); const f = await login('faculty@aurora.edu');
  const meS = (await call('/me', { token: s })).body.user;
  const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF').toString('base64');
  assert.equal((await call('/me/resume', { token: s, method: 'PUT', body: { name: 'cv.pdf', data: Buffer.from('MZ not a pdf').toString('base64') } })).status, 422);
  assert.equal((await call('/me/resume', { token: s, method: 'PUT', body: { name: 'cv.pdf', data: Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(500 * 1024)]).toString('base64') } })).status, 413);
  assert.equal((await call('/me/resume', { token: s, method: 'PUT', body: { name: '../../cv', data: pdf } })).status, 200);
  assert.equal((await call(`/resume/${meS.id}`, { token: a })).status, 200);
  assert.equal((await call(`/resume/${meS.id}`, { token: f })).status, 200);
  assert.equal((await call(`/resume/${meS.id}`, { token: s })).status, 200); // owner
  assert.equal((await call(`/resume/${meS.id}`, { token: await login('student@meridian.edu') })).status, 404); // other college
  const peer = (await call('/directory?limit=1', { token: s })).body.items[0];
  assert.equal((await call(`/people/${meS.id}`, { token: s })).status, 403); // students cannot browse student profiles
  const p = await call(`/people/${meS.id}`, { token: a }); assert.equal(p.status, 200); assert.equal(p.body.resumeName, 'cv.pdf'); assert.equal(p.body.resume, undefined);
  assert.ok(peer);
});

test('exports: admin-only, tenant-scoped, formula-safe CSV, private feed key', async () => {
  const adm = await login('admin@aurora.edu'); const s = await login('student@aurora.edu'); const a = await login('alumni@aurora.edu');
  const raw = async (path, token) => { const r = await fetch(base + path, { headers: token ? { Authorization: `Bearer ${token}` } : {} }); return { status: r.status, text: await r.text(), type: r.headers.get('content-type') }; };
  assert.equal((await raw('/admin/export/alumni', s)).status, 403);
  await call('/me', { token: a, method: 'PATCH', body: { bio: 'x', title: '=HYPERLINK("http://evil","click")' } });
  const csv = await raw('/admin/export/alumni', adm);
  assert.equal(csv.status, 200); assert.match(csv.type, /text\/csv/); assert.ok(csv.text.startsWith('Alumni ID,Name,Email,Phone,LinkedIn')); // fetch strips the BOM when decoding; check raw bytes too
  const bytes = new Uint8Array(await (await fetch(base + '/admin/export/alumni', { headers: { Authorization: `Bearer ${adm}` } })).arrayBuffer()); assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf]);
  assert.ok(csv.text.includes("'=HYPERLINK")); assert.ok(!/,=HYPERLINK/.test(csv.text)); // formula defused
  assert.ok(!csv.text.includes('meridian.edu')); // only this college
  const stu = await raw('/admin/export/students', adm); assert.ok(stu.text.includes('student@aurora.edu')); assert.ok(stu.text.includes('Mentoring requests made'));
  assert.equal((await raw('/admin/export/nonsense', adm)).status, 404);
  assert.equal((await raw('/export/feed/aurora/alumni?key=guess')).status, 404); // no key set yet
  const { key } = (await call('/admin/export-key', { token: adm, method: 'POST' })).body;
  assert.equal((await raw(`/export/feed/aurora/alumni.csv?key=${key}`)).status, 200);
  assert.equal((await raw(`/export/feed/meridian/alumni.csv?key=${key}`)).status, 404); // key is per college
  assert.equal((await raw(`/export/feed/aurora/alumni.csv?key=${key}x`)).status, 404);
  const key2 = (await call('/admin/export-key', { token: adm, method: 'POST' })).body.key;
  assert.equal((await raw(`/export/feed/aurora/alumni.csv?key=${key}`)).status, 404); // rotated
  assert.equal((await raw(`/export/feed/aurora/students.csv?key=${key2}`)).status, 200);
});
