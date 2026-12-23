// ALUMNI ONE core: verification, sign-in recovery, member directory, introductions, notifications,
// announcements, privacy controls, admin tools and pilot metrics.
import { db, save } from './store.js';
import { hashPassword, verifyPassword, signToken, sha256, randomToken, newTotpSecret, totpOk } from './auth.js';
import { sendMail, mailReady } from './mail.js';
import { moderate, smartSearch, suggestSkills, tokenize } from './ai.js';
import { emitWebhook } from './webhooks.js';
import { ties } from './home.js';

const DAY = 86400000;

export const OFFERS = ['Mentorship', 'Career guidance', 'Industry expertise', 'Internships or jobs', 'Business services', 'Supplier or customer connections', 'Guest lectures', 'Research collaboration', 'Project support'];
export const SEEKS = ['A mentor', 'A business partner', 'Customers or suppliers', 'Career opportunities', 'Industry experts', 'Technical collaborators', 'Learning opportunities', 'Professional introductions'];
export const INDUSTRIES = ['Software & IT', 'AI & Data', 'Education & Research', 'Manufacturing & Engineering', 'Finance & Fintech', 'Healthcare', 'Government & PSU', 'Startups & Venture', 'Energy & Infrastructure', 'Consulting', 'Media & Design', 'Other'];
export const INTRO_KINDS = { introduction: 'Introduction', mentoring: 'Mentoring', 'reverse-mentoring': 'Reverse mentoring', career: 'Career advice', business: 'Business', research: 'Research collaboration', project: 'Project collaboration', lecture: 'Guest lecture' };
const HIDEABLE = ['company', 'title', 'city', 'batch', 'skills', 'linkedin', 'bio', 'education', 'certifications', 'achievements', 'portfolio', 'industry'];
export const NOTIFY_KINDS = { intro: 'Introduction requests', mentoring: 'Mentoring and office hours', message: 'New messages', announcement: 'College announcements', opportunity: 'Jobs, applications and enquiries', event: 'Event reminders', account: 'Account and verification' };

const str = (v, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const arr = (v, max = 12, len = 60) => (Array.isArray(v) ? [...new Set(v.map((x) => str(x, len)).filter(Boolean))].slice(0, max) : []);
const pickFrom = (v, allowed) => arr(v, allowed.length).filter((x) => allowed.includes(x));
const bad = (res, code, msg, extra = {}) => res.status(code).json({ error: msg, ...extra });
const emailOk = (e) => /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[^@\s,;<>"]+$/.test(e) && e.length <= 120;
let n = Date.now() % 1e9; export const nid = (p) => `${p}${(n++).toString(36)}${randomToken().slice(0, 4)}`;
const user = (id) => db.users.find((u) => u.id === id);
export const demoMode = () => (typeof process === 'undefined' || !process.env ? true : process.env.DEMO ? process.env.DEMO === '1' : process.env.NODE_ENV !== 'production');
export const appUrl = () => (typeof process !== 'undefined' && process.env ? (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || '') : '').replace(/\/$/, '');
export const onboardCode = () => (typeof process !== 'undefined' && process.env ? process.env.ONBOARD_CODE || '' : '');
export const hasRole = (u, ...r) => r.includes(u.role) || (u.extraRoles || []).some((x) => r.includes(x));
export const isBlocked = (a, b) => db.blocks.some((x) => (x.by === a && x.target === b) || (x.by === b && x.target === a));

// ---------- activity + notifications ----------
export function track(u, kind, meta) { db.activity.push({ id: nid('ev'), instId: u.instId, userId: u.id, role: u.role, kind, meta: meta || null, at: Date.now() }); if (db.activity.length > 60000) db.activity.splice(0, 10000); }
export function notify(userId, kind, title, body = '', link = '/app') {
  const u = user(userId); if (!u) return;
  const p = u.notifyPrefs || {}; if (p[kind] === 'off') return;
  db.notifications.push({ id: nid('nt'), userId, kind, title: title.slice(0, 140), body: String(body).slice(0, 240), link, read: false, at: Date.now() });
  const mine = db.notifications.filter((x) => x.userId === userId); if (mine.length > 100) { const old = new Set(mine.slice(0, mine.length - 100).map((x) => x.id)); db.notifications = db.notifications.filter((x) => !old.has(x.id)); }
  if (p[kind] === 'email' || (p[kind] === undefined && ['intro', 'account', 'event'].includes(kind))) if (!u.demo) sendMail(u.email, title, `${body}\n\n${appUrl() ? `Open ALUMNI ONE: ${appUrl()}/#${link}` : ''}\n\nYou can change email preferences under Settings.`);
}
function history(u, action, by, note = '') { db.history.push({ id: nid('vh'), instId: u.instId, userId: u.id, name: u.name, action, by, note, at: Date.now() }); }

// ---------- one-time links ----------
function oneTime(u, purpose, ttl) {
  db.tokens = db.tokens.filter((t) => t.exp > Date.now() && !(t.userId === u.id && t.purpose === purpose));
  const raw = randomToken(); db.tokens.push({ id: nid('tk'), userId: u.id, purpose, hash: sha256(raw), exp: Date.now() + ttl }); return raw;
}
function redeem(raw, purposes) {
  const h = sha256(str(raw, 200)); const i = db.tokens.findIndex((t) => t.hash === h && purposes.includes(t.purpose) && t.exp > Date.now());
  if (i < 0) return null; const [t] = db.tokens.splice(i, 1); const u = user(t.userId); return u ? { u, purpose: t.purpose } : null;
}
export function sendVerifyEmail(u) { if (!mailReady()) return false; const t = oneTime(u, 'verify', 3 * DAY); sendMail(u.email, 'Confirm your email for ALUMNI ONE', `Hello ${u.name},\n\nConfirm your email address: ${appUrl()}/#/verify?token=${t}\n\nThe link works for 3 days. If you did not sign up, ignore this message.`); return true; }
export const token = (u) => signToken({ uid: u.id, tv: u.tokenVersion || 0 });

// ---------- profile helpers ----------
export function completion(u) {
  const checks = [['Add a short bio', u.bio?.length > 20], ['List at least 3 skills', (u.skills || []).length >= 3], ['Say what you can offer', (u.offers || []).length], ['Say what you are looking for', (u.seeks || []).length], ['Add your LinkedIn link', u.linkedin], ['Add education or qualifications', (u.education || []).length], ['Add your city', u.city], ['Add a photo', u.photo]];
  if (u.role === 'alumni') checks.push(['Add your company and role', u.company && u.title], ['Choose your industry', u.industry]);
  if (u.role === 'faculty') checks.push(['Add research interests', (u.research || []).length], ['Add your specialisation', u.specialisation]);
  if (u.role === 'student') checks.push(['Upload a resume', u.resume], ['Add your interests', (u.interests || []).length]);
  const done = checks.filter(([, ok]) => ok).length; return { percent: Math.round((done / checks.length) * 100), missing: checks.filter(([, ok]) => !ok).map(([t]) => t) };
}
export function hide(u, viewer, out) { if (viewer && viewer.id === u.id) return out; (u.hidden || []).forEach((k) => { if (HIDEABLE.includes(k)) delete out[k]; }); return out; }
export const connected = (a, b) => db.intros.some((i) => ['accepted', 'completed'].includes(i.status) && ((i.fromId === a && i.toId === b) || (i.fromId === b && i.toId === a))) || db.mentorships.some((m) => ['accepted', 'completed'].includes(m.status) && ((m.studentId === a && m.alumniId === b) || (m.studentId === b && m.alumniId === a)));

// Can this viewer see that member? Same college, or both colleges and the member opted in to the cross-college network.
export function canSee(viewer, u) {
  if (!u || u.invited || u.role === 'admin' && u.instId !== viewer.instId) return false;
  if (u.id === viewer.id) return true;
  if (isBlocked(viewer.id, u.id)) return false;
  if (u.instId === viewer.instId) return u.verified && u.consent?.directory !== false || hasRole(viewer, 'admin') || connected(viewer.id, u.id);
  const a = db.institutions.find((i) => i.id === viewer.instId); const b = db.institutions.find((i) => i.id === u.instId);
  return !!(a?.crossNetwork && b?.crossNetwork && u.verified && u.consent?.directory !== false && u.consent?.crossCollege);
}

export const seesAnn = (a, u) => !a.audience || ((!a.audience.roles?.length || a.audience.roles.includes(u.role)) && (!a.audience.branch || a.audience.branch === u.branch) && (!a.audience.batch || String(a.audience.batch) === String(u.batch)));

// ================= PUBLIC (before sign-in) =================
const fails = new Map();
export const lockedOut = (email) => { const f = fails.get(email); return f && f.n >= 8 && Date.now() - f.at < 15 * 60000; };
export const noteFail = (email) => { const f = fails.get(email); if (fails.size > 5000) fails.clear(); fails.set(email, { n: f && Date.now() - f.at < 15 * 60000 ? f.n + 1 : 1, at: Date.now() }); };
export const clearFails = (email) => fails.delete(email);

export function corePublicRoutes(router, { limiter }) {
  // Photo addresses are long random keys, so only people who can already see a profile learn them.
  router.get('/photos/:key', (req, res) => { const p = db.photos.find((x) => x.id === req.params.key); if (!p) return bad(res, 404, 'Not found.'); res.setHeader('Cache-Control', 'private, max-age=86400'); res.setHeader('Content-Type', 'image/jpeg'); res.setHeader('X-Content-Type-Options', 'nosniff'); res.end(Buffer.from(p.data, 'base64')); });
  router.get('/config', (req, res) => res.json({ demo: demoMode(), mail: mailReady(), onboardCode: !!onboardCode(), offers: OFFERS, seeks: SEEKS, industries: INDUSTRIES, introKinds: INTRO_KINDS, notifyKinds: NOTIFY_KINDS, hideable: HIDEABLE }));
  router.post('/auth/forgot', limiter(6, 60000), (req, res) => {
    const u = db.users.find((x) => x.email === str(req.body?.email, 120).toLowerCase() && !x.linked);
    if (u && !u.demo && mailReady()) { const t = oneTime(u, 'reset', 3600000); sendMail(u.email, 'Reset your ALUMNI ONE password', `Hello ${u.name},\n\nSet a new password: ${appUrl()}/#/reset?token=${t}\n\nThe link works for one hour. If you did not ask for this, ignore this message.`); save(); }
    res.json({ ok: true, mail: mailReady() }); // same answer whether or not the account exists
  });
  router.post('/auth/reset', limiter(12, 60000), (req, res) => {
    const pw = typeof req.body?.password === 'string' ? req.body.password : ''; if (pw.length < 8 || pw.length > 200) return bad(res, 422, 'Use a password of 8 to 200 characters.');
    const r = redeem(req.body?.token, ['reset', 'invite']); if (!r) return bad(res, 400, 'This link has expired or was already used. Ask for a new one.');
    const h = hashPassword(pw); const all = db.users.filter((x) => x.id === r.u.id || (r.u.identityId && x.identityId === r.u.identityId));
    all.forEach((x) => { x.passwordHash = h; x.tokenVersion = (x.tokenVersion || 0) + 1; });
    r.u.emailVerified = true; if (r.u.invited) { delete r.u.invited; r.u.verified = true; r.u.consent = { ...r.u.consent, directory: true }; history(r.u, 'Joined from invitation', r.u.id); track(r.u, 'register'); }
    clearFails(r.u.email); save(); res.json({ ok: true, email: r.u.email });
  });
  router.post('/auth/verify-email', limiter(20, 60000), (req, res) => {
    const r = redeem(req.body?.token, ['verify']); if (!r) return bad(res, 400, 'This link has expired or was already used. Sign in and ask for a new one.');
    r.u.emailVerified = true; const inst = db.institutions.find((i) => i.id === r.u.instId);
    // A college address proves affiliation for students. Everyone else still needs the college to approve them.
    if (r.u.role === 'student' && r.u.email.endsWith(`@${inst.emailDomain}`) && !r.u.verified) { r.u.verified = true; history(r.u, 'Verified by college email', r.u.id); notify(r.u.id, 'account', 'You are verified', 'Your college email is confirmed. The full network is open to you.', '/app'); }
    save(); res.json({ ok: true, verified: r.u.verified });
  });
  router.post('/contact', limiter(5, 60000), (req, res) => {
    const b = req.body || {}; const name = str(b.name, 80), email = str(b.email, 120), message = str(b.message, 2000);
    if (b.website) return res.status(201).json({ ok: true }); // honeypot
    if (name.length < 2 || !emailOk(email) || message.length < 10) return bad(res, 422, 'Add your name, a valid email and a message of at least 10 characters.');
    const i = db.institutions.find((x) => x.slug === b.instSlug);
    db.contacts.push({ id: nid('ct'), instId: i?.id || null, name, email, message, topic: str(b.topic, 60), at: Date.now(), status: 'open' }); if (db.contacts.length > 5000) db.contacts.shift(); save();
    const to = typeof process !== 'undefined' && process.env ? process.env.CONTACT_EMAIL : ''; if (to) sendMail(to, `Contact form: ${str(b.topic, 60) || 'General'}`, `${name} <${email}>\n\n${message}`);
    if (i) db.users.filter((u) => u.instId === i.id && hasRole(u, 'admin')).forEach((u) => notify(u.id, 'account', `New contact message from ${name}`, message, '/app/admin'));
    res.status(201).json({ ok: true });
  });
  router.get('/card/:code', limiter(30, 60000), (req, res) => {
    const u = db.users.find((x) => x.cardCode && x.cardCode === str(req.params.code, 20).toUpperCase()); if (!u) return bad(res, 404, 'No member has this card number.');
    const i = db.institutions.find((x) => x.id === u.instId); res.json({ valid: !!u.verified, name: u.name, role: u.role, batch: u.role === 'alumni' ? u.batch : undefined, institution: i.name });
  });
}

// Unverified people can sign in and complete their profile, but cannot browse the network.
const OPEN = [/^\/me(\/|$)/, /^\/institution$/, /^\/notifications/, /^\/announcements$/, /^\/feedback$/, /^\/auth\//, /^\/dashboard$/];
export function verifiedGate(req, res, next) {
  if (req.user.verified || OPEN.some((r) => r.test(req.path))) return next();
  return bad(res, 403, req.user.role === 'student' ? 'Confirm your college email, or wait for the Alumni Cell to approve you, to open the network.' : 'The Alumni Cell is reviewing your account. The network opens once you are verified.', { code: 'unverified' });
}

// ================= MEMBERS =================
export function coreRoutes(router, { role, card, publicUser, limiter, audit, byId, similarityScore }) {
  const inst = (id) => db.institutions.find((i) => i.id === id);
  const mcard = (u, me) => u && ({ ...card(u), industry: hide(u, me, { industry: u.industry }).industry, year: u.year, specialisation: u.specialisation, offers: u.offers || [], seeks: u.seeks || [], ...(u.instId !== me.instId ? { college: inst(u.instId)?.short } : {}) });

  router.post('/me/resend-verification', limiter(4, 60000), (req, res) => {
    if (req.user.emailVerified) return bad(res, 409, 'Your email is already confirmed.');
    if (!sendVerifyEmail(req.user)) return bad(res, 503, 'Email is not set up on this site yet. The Alumni Cell can approve you directly.'); save(); res.json({ ok: true });
  });
  router.post('/me/password', limiter(8, 60000), (req, res) => {
    const u = req.user; if (u.demo) return bad(res, 403, 'Demo accounts keep the shared password.');
    if (!verifyPassword(String(req.body?.current || ''), u.passwordHash)) return bad(res, 403, 'Your current password is not correct.');
    const pw = String(req.body?.password || ''); if (pw.length < 8 || pw.length > 200) return bad(res, 422, 'Use a password of 8 to 200 characters.');
    const h = hashPassword(pw); db.users.filter((x) => x.id === u.id || (u.identityId && x.identityId === u.identityId)).forEach((x) => { x.passwordHash = h; x.tokenVersion = (x.tokenVersion || 0) + 1; });
    audit(req, 'password.change', u.id); save(); res.json({ token: token(u) });
  });
  router.post('/me/mfa/start', (req, res) => { if (req.user.demo) return bad(res, 403, 'Two-step sign-in is not available on demo accounts.'); if (req.user.mfa) return bad(res, 409, 'Two-step sign-in is already on.'); const s = newTotpSecret(); if (!s) return bad(res, 501, 'Not available in this demo.'); req.user.mfaPending = s; save(); res.json({ secret: s, uri: `otpauth://totp/${encodeURIComponent(`ALUMNI ONE:${req.user.email}`)}?secret=${s}&issuer=${encodeURIComponent('ALUMNI ONE')}` }); });
  router.post('/me/mfa/confirm', limiter(10, 60000), (req, res) => { const u = req.user; if (!u.mfaPending || !totpOk(u.mfaPending, str(req.body?.code, 8))) return bad(res, 422, 'That code is not right. Check the time on your phone and try the newest code.'); u.mfa = u.mfaPending; delete u.mfaPending; audit(req, 'mfa.on', u.id); save(); res.json({ ok: true }); });
  router.post('/me/mfa/off', limiter(10, 60000), (req, res) => { const u = req.user; if (!u.mfa || !verifyPassword(String(req.body?.password || ''), u.passwordHash)) return bad(res, 403, 'Your password is not correct.'); delete u.mfa; audit(req, 'mfa.off', u.id); save(); res.json({ ok: true }); });

  // Extra profile fields and privacy choices
  router.put('/me/profile', (req, res) => {
    const u = req.user; const b = req.body || {}; const text = [b.bio, b.specialisation, ...(Array.isArray(b.achievements) ? b.achievements : [])].filter((x) => typeof x === 'string').join(' ');
    if (moderate(text).blocked) return bad(res, 422, moderate(text).reason);
    const lines = (k, max = 10, len = 160) => { if (b[k] !== undefined) u[k] = arr(b[k], max, len); };
    ['education', 'certifications', 'achievements', 'research', 'publications', 'qualifications'].forEach((k) => lines(k));
    lines('businessInterests', 8, 60); lines('networkingInterests', 8, 60);
    if (b.bio !== undefined) u.bio = str(b.bio, 600); if (b.specialisation !== undefined) u.specialisation = str(b.specialisation, 100);
    if (b.industry !== undefined) u.industry = INDUSTRIES.includes(b.industry) ? b.industry : '';
    if (b.portfolio !== undefined) { const p = str(b.portfolio, 200); if (p && !/^https?:\/\/[^\s"<>]+\.[^\s"<>]+$/i.test(p)) return bad(res, 422, 'Portfolio links must start with http:// or https://'); u.portfolio = p; }
    if (b.offers !== undefined) u.offers = pickFrom(b.offers, OFFERS); if (b.seeks !== undefined) u.seeks = pickFrom(b.seeks, SEEKS);
    if (b.hidden !== undefined) u.hidden = pickFrom(b.hidden, HIDEABLE);
    if (['everyone', 'alumni-faculty', 'nobody'].includes(b.introFrom)) u.introFrom = b.introFrom;
    if (b.notifyPrefs && typeof b.notifyPrefs === 'object') u.notifyPrefs = Object.fromEntries(Object.keys(NOTIFY_KINDS).filter((k) => ['off', 'app', 'email'].includes(b.notifyPrefs[k])).map((k) => [k, b.notifyPrefs[k]]));
    if (typeof b.crossCollege === 'boolean') { u.consent = { ...u.consent, crossCollege: b.crossCollege }; db.history.push({ id: nid('ch'), instId: u.instId, userId: u.id, name: u.name, action: `Cross-college visibility ${b.crossCollege ? 'on' : 'off'}`, by: u.id, at: Date.now(), kind: 'consent' }); }
    track(u, 'profile.update'); save(); res.json({ user: publicUser(u, u), completion: completion(u) });
  });
  router.put('/me/photo', limiter(20, 60000), (req, res) => { const data = str(req.body?.data, 90000); if (!/^\/9j\/[A-Za-z0-9+/]+=*$/.test(data) || String(req.body.data).length > 80000) return bad(res, 422, 'Use a JPEG photo under 60 KB.'); setPhoto(req.user, data); save(); res.json({ photo: req.user.photo }); });
  router.delete('/me/photo', (req, res) => { setPhoto(req.user, null); save(); res.json({ ok: true }); });
  router.get('/me/completion', (req, res) => res.json(completion(req.user)));
  router.post('/me/suggest-skills', limiter(20, 60000), (req, res) => { const u = req.user; const known = [...new Set(db.users.flatMap((x) => x.skills || []))]; res.json({ skills: suggestSkills([str(req.body?.text, 2000), u.bio, u.title, ...(u.certifications || []), ...(u.research || []), ...(u.education || [])].join(' '), known, u.skills || []) }); });

  router.get('/members', (req, res) => {
    const me = req.user; const f = req.query; const q = str(f.q, 80).toLowerCase(); const cross = f.scope === 'all';
    let list = db.users.filter((u) => u.id !== me.id && u.role !== 'admin' && !u.invited && u.verified && (cross || u.instId === me.instId) && u.consent?.directory !== false && canSee(me, u));
    const v = (u, k) => ((u.hidden || []).includes(k) ? '' : u[k]);
    const eq = (k, key = k) => { if (f[k]) list = list.filter((u) => String(v(u, key) ?? '') === String(f[k])); };
    eq('role'); eq('branch'); eq('batch'); eq('city'); eq('industry'); if (f.college) list = list.filter((u) => inst(u.instId)?.slug === f.college);
    if (f.skill) list = list.filter((u) => (v(u, 'skills') || []).some((s) => s.toLowerCase() === String(f.skill).toLowerCase()));
    if (f.company) list = list.filter((u) => String(v(u, 'company') || '').toLowerCase().includes(String(f.company).toLowerCase()));
    if (f.offers) list = list.filter((u) => (u.offers || []).includes(f.offers)); if (f.seeks) list = list.filter((u) => (u.seeks || []).includes(f.seeks));
    if (q) list = list.filter((u) => [u.name, v(u, 'company'), v(u, 'title'), v(u, 'city'), v(u, 'industry'), u.branch, u.specialisation, ...(v(u, 'skills') || []), ...(u.research || [])].join(' ').toLowerCase().includes(q));
    if (q || Object.keys(f).some((k) => !['limit', 'offset', 'scope'].includes(k) && f[k])) { track(me, 'search', { q: q.slice(0, 40), n: list.length }); save(); }
    const facet = (k) => { const m = {}; list.forEach((u) => [].concat(v(u, k) || []).forEach((x) => { m[x] = (m[x] || 0) + 1; })); return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([name, count]) => ({ name, count })); };
    const off = Math.max(0, +f.offset || 0), lim = Math.min(60, Math.max(1, +f.limit || 24)); const total = list.length;
    list.sort((a, b) => completion(b).percent - completion(a).percent || a.name.localeCompare(b.name));
    const tie = ties(me); res.json({ total, items: list.slice(off, off + lim).map((u) => ({ ...mcard(u, me), ...tie(u) })), facets: { role: facet('role'), branch: facet('branch'), batch: facet('batch'), city: facet('city'), industry: facet('industry'), skill: facet('skills') }, cross: !!inst(me.instId)?.crossNetwork, colleges: db.institutions.filter((i) => i.crossNetwork).map((i) => ({ slug: i.slug, name: i.short })) });
  });
  router.post('/search/smart', limiter(40, 60000), (req, res) => {
    const me = req.user; const q = str(req.body?.q, 200); if (q.length < 3) return bad(res, 422, 'Describe who you are looking for.');
    const cross = req.body?.scope === 'all'; const gone = new Set(db.dismissed.filter((d) => d.userId === me.id && d.kind === 'member').map((d) => d.targetId));
    const pool = db.users.filter((u) => u.id !== me.id && u.role !== 'admin' && u.verified && !u.invited && (cross || u.instId === me.instId) && u.consent?.directory !== false && canSee(me, u) && !gone.has(u.id)).map((u) => ({ id: u.id, view: hide(u, me, { ...u, email: undefined, phone: undefined }) }));
    const r = smartSearch(q, pool); track(me, 'search', { q: q.slice(0, 40), n: r.items.length, smart: true }); save();
    const tie = ties(me); res.json({ understood: r.understood, items: r.items.map((x) => ({ ...mcard(user(x.id), me), ...tie(user(x.id)), score: x.score, reasons: x.reasons })) });
  });
  router.post('/match/dismiss', (req, res) => { const id = str(req.body?.id, 40); const kind = ['member', 'job'].includes(req.body?.kind) ? req.body.kind : 'member'; if (id && !db.dismissed.some((d) => d.userId === req.user.id && d.targetId === id)) db.dismissed.push({ id: nid('ds'), userId: req.user.id, kind, targetId: id, at: Date.now() }); save(); res.json({ ok: true }); });

  router.get('/members/:id', (req, res) => {
    const me = req.user; const u = user(req.params.id); if (!canSee(me, u)) return bad(res, 404, 'Profile not found.');
    if (u.id !== me.id) { track(me, 'profile.view', { id: u.id }); u.views = (u.views || 0) + 1; save(); }
    const out = hide(u, me, publicUser(u, me)); ['mfaPending', 'mfa', 'notifyPrefs', 'hidden', 'tokenVersion', 'cardCode', 'identityId', 'introFrom', 'emailVerified', 'views', 'lat', 'lon', 'extraRoles', 'linked'].forEach((k) => { if (u.id !== me.id || k.startsWith('mfa')) delete out[k]; });
    const i = db.intros.filter((x) => (x.fromId === me.id && x.toId === u.id) || (x.fromId === u.id && x.toId === me.id)).sort((a, b) => b.createdAt - a.createdAt)[0];
    if (i && ['accepted', 'completed'].includes(i.status)) { const s = i.fromId === u.id ? i.fromShare : i.toShare; if (s?.email) out.email = u.email; if (s?.phone && u.phone) out.phone = u.phone; }
    const e = {}; db.endorsements.filter((x) => x.toId === u.id).forEach((x) => { (e[x.skill] ||= []).push(x.fromId); });
    // how are we connected? direct, or through one shared connection
    let path = null; if (u.id !== me.id) { if (connected(me.id, u.id)) path = { direct: true }; else { const mids = db.users.filter((x) => x.instId === me.instId && x.id !== me.id && x.id !== u.id && connected(me.id, x.id) && connected(x.id, u.id) && canSee(me, x)); if (mids[0]) path = { via: card(mids[0]), more: mids.length - 1 }; } }
    const common = u.id === me.id ? [] : [u.instId === me.instId && u.branch === me.branch && `Both from ${u.branch}`, u.batch && u.batch === me.batch && 'Same graduating batch', out.city && out.city === me.city && `Both in ${me.city}`, ...db.groups.filter((g) => g.members.includes(u.id) && g.members.includes(me.id)).slice(0, 2).map((g) => `Both in ${g.name}`)].filter(Boolean);
    res.json({ ...out, institution: { name: inst(u.instId).name, short: inst(u.instId).short }, sameCollege: u.instId === me.instId, intro: i ? { id: i.id, status: i.status, mine: i.fromId === me.id } : null, connected: connected(me.id, u.id), blocked: false, path, common, endorsements: Object.entries(e).map(([skill, by]) => ({ skill, count: by.length, mine: by.includes(me.id) })).sort((a, b) => b.count - a.count), articles: db.posts.filter((p) => p.authorId === u.id && p.instId === me.instId).slice(-4).map((p) => ({ id: p.id, title: p.title })), items: db.items.filter((x) => x.ownerId === u.id && x.instId === me.instId).slice(-6).map((x) => ({ id: x.id, type: x.type, title: x.title })), match: u.id !== me.id ? similarityScore(me, u) : null, completion: u.id === me.id ? completion(u) : undefined });
  });
  router.post('/members/:id/endorse', limiter(30, 60000), (req, res) => {
    const me = req.user; const u = user(req.params.id); const skill = str(req.body?.skill, 40); if (!canSee(me, u) || u.id === me.id) return bad(res, 404, 'Profile not found.');
    if (!connected(me.id, u.id)) return bad(res, 403, 'You can endorse people once you are connected.'); if (!(u.skills || []).includes(skill)) return bad(res, 422, 'Pick a skill from their profile.');
    const i = db.endorsements.findIndex((x) => x.fromId === me.id && x.toId === u.id && x.skill === skill); if (i >= 0) db.endorsements.splice(i, 1); else { db.endorsements.push({ id: nid('en'), fromId: me.id, toId: u.id, skill, at: Date.now() }); notify(u.id, 'intro', `${me.name} endorsed you for ${skill}`, '', '/app/me'); }
    save(); res.json({ endorsed: i < 0 });
  });

  // ================= INTRODUCTIONS =================
  const introOut = (x, me) => { const mine = x.fromId === me.id; const o = user(mine ? x.toId : x.fromId); const ok = ['accepted', 'completed'].includes(x.status); const share = mine ? x.toShare : x.fromShare; const { feedback, ...rest } = x; return { ...rest, mine, person: o ? mcard(o, me) : { name: 'Former member' }, contact: ok && o ? { email: share?.email ? o.email : undefined, phone: share?.phone ? o.phone || undefined : undefined } : {}, myFeedback: feedback?.[me.id] || null }; };
  router.get('/intros', (req, res) => res.json(db.intros.filter((x) => x.fromId === req.user.id || x.toId === req.user.id).sort((a, b) => b.createdAt - a.createdAt).slice(0, 200).map((x) => introOut(x, req.user))));
  router.post('/intros', limiter(20, 60000), (req, res) => {
    const me = req.user; const b = req.body || {}; const t = user(b.toId); if (!t || t.id === me.id || !canSee(me, t)) return bad(res, 404, 'Member not found.');
    if (t.introFrom === 'nobody' || (t.introFrom === 'alumni-faculty' && me.role === 'student')) return bad(res, 403, `${t.name.split(' ')[0]} is not taking requests like this right now.`);
    const message = str(b.message, 600); if (message.length < 20) return bad(res, 422, 'Say who you are and what you would like, in at least 20 characters.'); const m = moderate(message); if (m.blocked) return bad(res, 422, m.reason);
    if (db.intros.some((x) => x.status === 'pending' && ((x.fromId === me.id && x.toId === t.id) || (x.fromId === t.id && x.toId === me.id)))) return bad(res, 409, 'There is already an open request between you two.');
    if (db.intros.filter((x) => x.fromId === me.id && x.status === 'pending').length >= 15) return bad(res, 429, 'You have 15 open requests. Wait for replies before sending more.');
    const x = { id: nid('in'), instId: me.instId, toInstId: t.instId, fromId: me.id, toId: t.id, kind: INTRO_KINDS[b.kind] ? b.kind : 'introduction', message, status: 'pending', createdAt: Date.now(), fromShare: { email: !!b.shareEmail, phone: !!b.sharePhone }, toShare: {}, response: '' };
    db.intros.push(x); track(me, 'intro.request'); notify(t.id, 'intro', `${me.name} would like to connect`, message, '/app/intros'); emitWebhook(me.instId, 'intro.requested', { id: x.id, kind: x.kind }); save(); res.status(201).json(introOut(x, me));
  });
  router.patch('/intros/:id', (req, res) => {
    const me = req.user; const b = req.body || {}; const x = db.intros.find((i) => i.id === req.params.id && (i.fromId === me.id || i.toId === me.id)); if (!x) return bad(res, 404, 'Request not found.');
    const other = x.fromId === me.id ? x.toId : x.fromId;
    if (b.feedback) { if (!['accepted', 'completed'].includes(x.status)) return bad(res, 409, 'You can leave feedback after a request is accepted.'); (x.feedback ||= {})[me.id] = { useful: !!b.feedback.useful, note: str(b.feedback.note, 300), at: Date.now() }; track(me, 'intro.feedback', { useful: !!b.feedback.useful }); }
    else if (b.status === 'cancelled' && x.fromId === me.id && x.status === 'pending') x.status = 'cancelled';
    else if (['accepted', 'declined'].includes(b.status) && x.toId === me.id && x.status === 'pending') {
      const r = str(b.response, 400); const m = moderate(r); if (m.blocked) return bad(res, 422, m.reason);
      x.status = b.status; x.response = r; x.respondedAt = Date.now(); x.toShare = b.status === 'accepted' ? { email: !!b.shareEmail, phone: !!b.sharePhone } : {}; track(me, `intro.${b.status}`);
      notify(other, 'intro', b.status === 'accepted' ? `${me.name} accepted your request` : `${me.name} cannot take this up right now`, r || (b.status === 'accepted' ? 'You are now connected.' : 'Try someone else with a similar background.'), '/app/intros'); if (b.status === 'accepted') emitWebhook(x.instId, 'intro.accepted', { id: x.id, kind: x.kind });
    } else if (b.status === 'completed' && x.status === 'accepted') { x.status = 'completed'; x.completedAt = Date.now(); track(me, 'intro.completed'); }
    else return bad(res, 409, 'That change is not possible any more.');
    save(); res.json(introOut(x, me));
  });

  // ================= BLOCKS, NOTIFICATIONS, FEEDBACK =================
  router.get('/blocks', (req, res) => res.json(db.blocks.filter((x) => x.by === req.user.id).map((x) => card(user(x.target))).filter(Boolean)));
  router.post('/blocks', (req, res) => { const t = user(req.body?.id); if (!t || t.id === req.user.id || t.role === 'admin') return bad(res, 404, 'Member not found.'); const i = db.blocks.findIndex((x) => x.by === req.user.id && x.target === t.id); if (i >= 0) db.blocks.splice(i, 1); else { db.blocks.push({ id: nid('bl'), by: req.user.id, target: t.id, at: Date.now() }); db.intros.forEach((x) => { if (x.status === 'pending' && [x.fromId, x.toId].includes(req.user.id) && [x.fromId, x.toId].includes(t.id)) x.status = 'cancelled'; }); } save(); res.json({ blocked: i < 0 }); });
  router.get('/notifications', (req, res) => { const l = db.notifications.filter((x) => x.userId === req.user.id); res.json({ unread: l.filter((x) => !x.read).length, items: l.slice(-60).reverse() }); });
  router.post('/notifications/read', (req, res) => { const id = req.body?.id; db.notifications.forEach((x) => { if (x.userId === req.user.id && (!id || x.id === id) && !x.read) { x.read = true; track(req.user, 'notification.open', { kind: x.kind }); } }); save(); res.json({ ok: true }); });
  router.post('/feedback', limiter(6, 60000), (req, res) => { const body = str(req.body?.body, 1000); const rating = Math.min(5, Math.max(1, +req.body?.rating || 3)); if (body.length < 3) return bad(res, 422, 'Write a few words first.'); db.feedback.push({ id: nid('fb'), instId: req.user.instId, userId: req.user.id, role: req.user.role, rating, body, at: Date.now() }); save(); res.status(201).json({ ok: true }); });

  // ================= MEMBERSHIPS (one person, several colleges) =================
  router.get('/me/memberships', (req, res) => { const me = req.user; const l = me.identityId ? db.users.filter((u) => u.identityId === me.identityId) : [me]; res.json(l.map((u) => ({ id: u.id, role: u.role, verified: u.verified, current: u.id === me.id, institution: { name: inst(u.instId).name, short: inst(u.instId).short } }))); });
  router.post('/me/memberships', limiter(5, 60000), (req, res) => {
    const me = req.user; const i = db.institutions.find((x) => x.slug === req.body?.instSlug); const r = ['alumni', 'faculty'].includes(req.body?.role) ? req.body.role : null; if (me.demo) return bad(res, 403, 'Not available on demo accounts.'); if (!i || !r) return bad(res, 422, 'Choose a college and a role.');
    me.identityId ||= me.id; if (db.users.some((u) => u.identityId === me.identityId && u.instId === i.id)) return bad(res, 409, 'You already belong to that college.');
    const batch = Math.min(new Date().getFullYear() + 1, Math.max(1950, +req.body.batch || 2015));
    const u = { id: nid('u'), instId: i.id, identityId: me.identityId, linked: true, role: r, name: me.name, email: me.email, passwordHash: me.passwordHash, tokenVersion: me.tokenVersion || 0, verified: false, emailVerified: me.emailVerified, createdAt: new Date().toISOString(), lastActive: Date.now(), avatarHue: me.avatarHue, consent: { directory: true, contact: false, newsletter: false }, branch: str(req.body.branch, 40) || me.branch || 'CSE', batch, city: me.city, company: me.company || '', title: me.title || '', skills: [...(me.skills || [])], background: [], cluster: me.cluster || 'swe', help: [], hoursPerMonth: 2, hoursUsed: 0, rating: 0, points: 0, mentored: 0, responseRate: 100, careerPath: [], bio: me.bio || '', mfa: me.mfa };
    db.users.push(u); history(u, 'Requested membership', me.id); db.users.filter((a) => a.instId === i.id && hasRole(a, 'admin')).forEach((a) => notify(a.id, 'account', `${u.name} asked to join`, `${r} - needs verification`, '/app/admin')); save(); res.status(201).json({ ok: true });
  });
  router.post('/me/memberships/:id/switch', (req, res) => { const me = req.user; const u = user(req.params.id); if (!u || !me.identityId || u.identityId !== me.identityId) return bad(res, 404, 'Membership not found.'); res.json({ token: token(u) }); });
  router.get('/me/card', (req, res) => { const u = req.user; if (!u.verified) return bad(res, 403, 'Your card is issued once you are verified.'); if (!u.cardCode) { u.cardCode = `A1${randomToken().slice(0, 8).toUpperCase()}`; save(); } res.json({ code: u.cardCode, name: u.name, role: u.role, batch: u.batch, branch: u.branch, institution: inst(u.instId).name, since: u.createdAt }); });

  // ================= ANNOUNCEMENTS =================
  router.get('/announcements', (req, res) => { const me = req.user; const l = db.announcements.filter((a) => a.instId === me.instId && (hasRole(me, 'admin') || seesAnn(a, me))).sort((a, b) => b.at - a.at).slice(0, 100); let ch = false; if (!hasRole(me, 'admin')) l.forEach((a) => { a.seen ||= []; if (!a.seen.includes(me.id)) { a.seen.push(me.id); track(me, 'announcement.view', { id: a.id }); ch = true; } }); if (ch) save(); res.json(l.map(({ seen, ...a }) => ({ ...a, views: hasRole(me, 'admin') ? (seen || []).length : undefined }))); });
  router.post('/admin/announcements', role('admin'), (req, res) => {
    const b = req.body || {}; const title = str(b.title, 100), body = str(b.body, 1500); if (title.length < 3) return bad(res, 422, 'Add a title.');
    const audience = { roles: pickFrom(b.roles, ['student', 'alumni', 'faculty']), branch: str(b.branch, 40), batch: str(String(b.batch || ''), 4) };
    const a = { id: nid('n'), instId: req.user.instId, title, body, at: Date.now(), by: req.user.id, audience, seen: [] }; const to = db.users.filter((u) => u.instId === a.instId && u.id !== req.user.id && !u.invited && seesAnn(a, u)); a.sentTo = to.length; db.announcements.push(a);
    to.forEach((u) => { if (b.email && u.consent?.newsletter && !u.notifyPrefs?.announcement && !u.demo) sendMail(u.email, title, body); notify(u.id, 'announcement', title, body, '/app/announcements'); });
    audit(req, 'announce', a.id); emitWebhook(a.instId, 'announcement.published', { id: a.id, title }); save(); res.status(201).json(a);
  });
  router.delete('/admin/announcements/:id', role('admin'), (req, res) => { const a = byId('announcements', req.params.id); if (!a || a.instId !== req.user.instId) return bad(res, 404, 'Not found.'); db.announcements = db.announcements.filter((x) => x !== a); audit(req, 'announce.delete', a.id); save(); res.json({ ok: true }); });

  // ================= ADMIN =================
  router.get('/admin/verification', role('admin'), (req, res) => res.json({ pending: db.users.filter((u) => u.instId === req.user.instId && !u.verified && !u.invited).map((u) => ({ ...card(u), email: u.email, emailVerified: !!u.emailVerified, year: u.year, proof: u.proof || '' })), history: db.history.filter((h) => h.instId === req.user.instId && h.kind !== 'consent').slice(-60).reverse().map((h) => ({ ...h, by: h.by === h.userId ? 'Self' : user(h.by)?.name || 'Admin' })) }));
  router.post('/admin/verify/:id', role('admin'), (req, res) => {
    const u = user(req.params.id); if (!u || u.instId !== req.user.instId || u.id === req.user.id) return bad(res, 404, 'User not found.'); const note = str(req.body?.note, 200);
    if (req.body?.approve === false) { if (u.verified) return bad(res, 409, 'Suspend verified members from the Members tab instead.'); history(u, 'Rejected', req.user.id, note); sendMail(u.email, 'Your ALUMNI ONE request', `The Alumni Cell could not verify your membership.${note ? ` Note: ${note}` : ''}`); removeUser(u.id); audit(req, 'verify.reject', u.id); }
    else { u.verified = true; history(u, 'Approved', req.user.id, note); notify(u.id, 'account', 'You are verified', 'The full network is open to you. Complete your profile so people can find you.', '/app/settings'); audit(req, 'verify.approve', u.id); emitWebhook(u.instId, 'member.verified', { id: u.id, role: u.role }); }
    save(); res.json({ ok: true });
  });
  router.get('/admin/members', role('admin'), (req, res) => { const q = str(req.query.q, 60).toLowerCase(); const l = db.users.filter((u) => u.instId === req.user.instId && (!q || `${u.name} ${u.email} ${u.branch}`.toLowerCase().includes(q))); res.json(l.slice(0, 200).map((u) => ({ id: u.id, name: u.name, role: u.role, extraRoles: u.extraRoles || [], branch: u.branch, batch: u.batch, verified: u.verified, invited: !!u.invited, email: u.email, lastActive: u.lastActive, complete: completion(u).percent, avatarHue: u.avatarHue }))); });
  router.patch('/admin/members/:id', role('admin'), (req, res) => {
    const u = user(req.params.id); if (!u || u.instId !== req.user.instId) return bad(res, 404, 'Member not found.'); if (u.id === req.user.id) return bad(res, 409, 'You cannot change your own access.'); const b = req.body || {};
    if (b.extraRoles) { const r = pickFrom(b.extraRoles, ['admin', 'alumni', 'faculty']).filter((x) => x !== u.role); u.extraRoles = r; history(u, `Roles set to ${[u.role, ...r].join(', ')}`, req.user.id); audit(req, 'roles.set', u.id); notify(u.id, 'account', 'Your roles changed', [u.role, ...r].join(', ')); }
    if (b.removePhoto && u.photo) { setPhoto(u, null); audit(req, 'photo.remove', u.id); notify(u.id, 'account', 'Your photo was removed', 'The Alumni Cell removed it. You can upload another one.', '/app/me'); }
    if (typeof b.verified === 'boolean' && b.verified !== u.verified) { u.verified = b.verified; if (!b.verified) u.tokenVersion = (u.tokenVersion || 0) + 1; history(u, b.verified ? 'Reinstated' : 'Suspended', req.user.id, str(b.note, 200)); audit(req, b.verified ? 'member.reinstate' : 'member.suspend', u.id); }
    save(); res.json({ ok: true });
  });
  // Only when email is not set up: the admin can hand a member a one-hour link in person. Always audited, and the member is told.
  router.post('/admin/members/:id/link', role('admin'), limiter(30, 60000), (req, res) => { const u = user(req.params.id); if (!u || u.instId !== req.user.instId || u.demo || hasRole(u, 'admin')) return bad(res, 404, 'Member not found.'); if (mailReady() && !u.invited) return bad(res, 409, 'Email is set up, so members reset their own password from the sign-in page.'); const t = oneTime(u, u.invited ? 'invite' : 'reset', u.invited ? 14 * DAY : 3600000); audit(req, 'member.link', u.id); if (!u.invited) notify(u.id, 'account', 'A password reset link was created for you', 'Your Alumni Cell created it. If you did not ask, contact them.'); save(); res.json({ path: `/#/reset?token=${t}` }); });

  // CSV import: name,email,role,branch,batch,company,title,city
  router.post('/admin/import', role('admin'), limiter(10, 60000), (req, res) => {
    const rows = parseCsv(String(req.body?.csv || '').replace(/^\ufeff/, '')); if (rows.length < 2) return bad(res, 422, 'The file needs a heading row and at least one member.');
    const head = rows[0].map((h) => h.trim().toLowerCase().replace(/[^a-z]/g, '')); const at = (names) => names.map((x) => head.indexOf(x)).find((x) => x >= 0) ?? -1;
    const c = { name: at(['name', 'fullname']), email: at(['email', 'emailaddress']), role: at(['role']), branch: at(['branch', 'department']), batch: at(['batch', 'graduationyear', 'year']), company: at(['company', 'employer']), title: at(['title', 'jobtitle', 'designation']), city: at(['city', 'location']) };
    if (c.name < 0 || c.email < 0) return bad(res, 422, 'The heading row must include "name" and "email".'); if (rows.length > 1001) return bad(res, 422, 'Import up to 1000 members at a time.');
    const errors = []; let added = 0, skipped = 0; const i = inst(req.user.instId); const known = new Set(db.users.map((u) => u.email));
    rows.slice(1).forEach((r, k) => { const g = (x, m) => (c[x] < 0 ? '' : str(r[c[x]], m)); const email = g('email', 120).toLowerCase(), name = g('name', 60); if (!email && !name) return; if (name.length < 2 || !emailOk(email)) { errors.push(`Row ${k + 2}: missing name or invalid email`); return; } if (known.has(email)) { skipped++; return; } known.add(email);
      const rl = ['student', 'alumni', 'faculty'].includes(g('role', 20).toLowerCase()) ? g('role', 20).toLowerCase() : 'alumni'; const y = +g('batch', 6);
      const u = { id: nid('u'), instId: i.id, role: rl, name, email, passwordHash: '', invited: true, verified: false, createdAt: new Date().toISOString(), lastActive: 0, avatarHue: (k * 47) % 360, consent: { directory: false, contact: false, newsletter: false }, branch: g('branch', 40) || 'CSE', city: g('city', 40), skills: [], background: [], cluster: 'swe', interests: [], bio: '' };
      if (rl === 'alumni') Object.assign(u, { batch: y >= 1950 && y < 2100 ? y : null, company: g('company', 60), title: g('title', 60), help: [], hoursPerMonth: 2, hoursUsed: 0, rating: 0, points: 0, mentored: 0, responseRate: 100, careerPath: [] }); else if (rl === 'student') Object.assign(u, { year: y >= 1 && y <= 6 ? y : 1, goal: '', streak: 0 }); else u.title = g('title', 60) || `Faculty, ${u.branch}`;
      db.users.push(u); added++; history(u, 'Imported by college', req.user.id); if (mailReady()) { const t = oneTime(u, 'invite', 14 * DAY); sendMail(email, `${i.name} invites you to its alumni network`, `Hello ${name},\n\n${i.name} has added you to its ALUMNI ONE network. Choose a password to join: ${appUrl()}/#/reset?token=${t}\n\nYou stay hidden from the directory until you join. The link works for 14 days.`); } });
    audit(req, 'members.import', `${added} added`); save(); res.status(201).json({ added, skipped, errors: errors.slice(0, 20), mailed: mailReady() });
  });
  router.get('/admin/audit', role('admin'), (req, res) => res.json(db.audit.filter((a) => a.instId === req.user.instId).slice(-150).reverse().map((a) => ({ ...a, by: user(a.by)?.name || 'Former member' }))));
  router.get('/admin/inbox', role('admin'), (req, res) => res.json({ contacts: db.contacts.filter((x) => x.instId === req.user.instId).slice(-100).reverse(), feedback: db.feedback.filter((x) => x.instId === req.user.instId).slice(-100).reverse().map((f) => ({ id: f.id, role: f.role, rating: f.rating, body: f.body, at: f.at })) }));
  router.post('/admin/inbox/:id/close', role('admin'), (req, res) => { const c = db.contacts.find((x) => x.id === req.params.id && x.instId === req.user.instId); if (!c) return bad(res, 404, 'Not found.'); c.status = 'closed'; save(); res.json({ ok: true }); });
  router.patch('/admin/network', role('admin'), (req, res) => { const i = inst(req.user.instId); i.crossNetwork = !!req.body?.crossNetwork; audit(req, 'crossnetwork', String(i.crossNetwork)); save(); res.json({ crossNetwork: i.crossNetwork }); });
  router.get('/admin/pilot', role('admin'), (req, res) => {
    const iid = req.user.instId; const days = [30, 90, 365].includes(+req.query.days) ? +req.query.days : 30; const since = Date.now() - days * DAY; const us = db.users.filter((u) => u.instId === iid && u.role !== 'admin'); const joined = us.filter((u) => !u.invited); const ev = db.activity.filter((e) => e.instId === iid && e.at > since); const c = (k) => ev.filter((e) => e.kind === k).length;
    const intros = db.intros.filter((x) => x.instId === iid && x.createdAt > since); const ok = intros.filter((x) => ['accepted', 'completed'].includes(x.status)); const decided = intros.filter((x) => ['accepted', 'completed', 'declined'].includes(x.status));
    const MEANING = ['intro.request', 'intro.accepted', 'intro.completed', 'item.respond', 'item.create', 'course.progress', 'profile.update']; const acts = {}; ev.filter((e) => MEANING.includes(e.kind)).forEach((e) => { (acts[e.userId] ||= new Set()).add(new Date(e.at).toDateString()); });
    const roles = ['student', 'faculty', 'alumni'].map((r) => { const m = joined.filter((u) => u.role === r); const ids = new Set(m.map((u) => u.id)); return { role: r, registered: m.length, verified: m.filter((u) => u.verified).length, active: Object.keys(acts).filter((x) => ids.has(x)).length, complete: m.length ? Math.round(m.reduce((s, u) => s + completion(u).percent, 0) / m.length) : 0 }; });
    const count = (f, l = joined.filter((u) => u.role === 'alumni' && u.verified)) => { const m = {}; l.forEach((u) => { const v = f(u); if (v) m[v] = (m[v] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, value]) => ({ name, value })); };
    const anns = db.announcements.filter((a) => a.instId === iid && a.at > since && a.sentTo); const fb = db.feedback.filter((f) => f.instId === iid && f.at > since); const skills = {}; joined.forEach((u) => (u.skills || []).forEach((s) => { skills[s] = (skills[s] || 0) + 1; }));
    // Benchmark: only averages, only colleges in the shared network, and only when at least three take part.
    const peers = db.institutions.filter((i) => i.crossNetwork); const rate = (i) => { const m = db.users.filter((u) => u.instId === i.id && u.role !== 'admin' && !u.invited); return m.length ? { v: m.filter((u) => u.verified).length / m.length * 100, p: m.reduce((s, u) => s + completion(u).percent, 0) / m.length } : null; }; const pr = peers.map(rate).filter(Boolean); const mineR = rate(inst(iid)) || { v: 0, p: 0 };
    res.json({ days, invited: us.length - joined.length, registered: joined.length, verified: joined.filter((u) => u.verified).length, roles, searches: c('search'), views: c('profile.view'), intros: intros.length, accepted: ok.length, completed: intros.filter((x) => x.status === 'completed').length, acceptance: decided.length ? Math.round(ok.length / decided.length * 100) : null, repeat: Object.values(acts).filter((s) => s.size > 1).length, meaningful: Object.keys(acts).length, announcements: { sent: anns.length, reach: anns.reduce((s, a) => s + a.sentTo, 0), views: anns.reduce((s, a) => s + (a.seen || []).length, 0) }, feedback: { count: fb.length, average: fb.length ? +(fb.reduce((s, f) => s + f.rating, 0) / fb.length).toFixed(1) : null }, reports: db.reports.filter((r) => r.instId === iid && r.at > since).length, employers: count((u) => u.company), industries: count((u) => u.industry), cities: count((u) => u.city), skills: Object.entries(skills).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, value]) => ({ name, value })), crossNetwork: !!inst(iid).crossNetwork, benchmark: pr.length >= 3 ? { colleges: pr.length, verified: [Math.round(mineR.v), Math.round(pr.reduce((s, x) => s + x.v, 0) / pr.length)], complete: [Math.round(mineR.p), Math.round(pr.reduce((s, x) => s + x.p, 0) / pr.length)] } : null });
  });
}

function setPhoto(u, data) { db.photos = db.photos.filter((p) => p.userId !== u.id); delete u.photo; if (data) { u.photo = randomToken(); db.photos.push({ id: u.photo, userId: u.id, data }); } }
export function removeUser(id) {
  db.users = db.users.filter((u) => u.id !== id); db.users.forEach((u) => { if (u.favourites) u.favourites = u.favourites.filter((x) => x !== id); }); db.todos.forEach((t) => { if (t.personId === id) t.personId = null; }); delete db.resumes[id];
  const drop = (k, f) => { db[k] = db[k].filter((x) => !f(x)); };
  drop('messages', (m) => m.from === id || m.to === id); drop('mentorships', (m) => m.studentId === id || m.alumniId === id); drop('intros', (x) => x.fromId === id || x.toId === id);
  ['notifications', 'tokens', 'activity', 'enrolments', 'redemptions', 'dismissed', 'applications', 'rsvps', 'progress', 'feedback', 'todos', 'photos'].forEach((k) => drop(k, (x) => x.userId === id));
  drop('endorsements', (x) => x.fromId === id || x.toId === id); drop('blocks', (x) => x.by === id || x.target === id); drop('slots', (s) => s.alumniId === id); db.slots.forEach((s) => { if (s.bookedBy === id) s.bookedBy = null; });
  drop('posts', (p) => p.authorId === id); db.posts.forEach((p) => { p.comments = p.comments.filter((c) => c.authorId !== id); p.likes = p.likes.filter((x) => x !== id); p.saves = (p.saves || []).filter((x) => x !== id); });
  drop('questions', (q) => q.authorId === id); db.questions.forEach((q) => { q.answers = q.answers.filter((a) => a.authorId !== id); }); drop('jobs', (j) => j.postedBy === id); drop('thanks', (t) => t.fromId === id || t.alumniId === id);
  const gone = new Set(db.items.filter((x) => x.ownerId === id).map((x) => x.id)); drop('items', (x) => gone.has(x.id)); drop('responses', (r) => r.userId === id || gone.has(r.itemId)); drop('reviews', (r) => r.userId === id || gone.has(r.itemId)); drop('enrolments', (r) => gone.has(r.itemId));
  drop('projects', (p) => p.ownerId === id); db.projects.forEach((p) => { p.team = p.team.filter((t) => t !== id); p.endorsements = p.endorsements.filter((e) => e.alumniId !== id); p.comments = p.comments.filter((c) => c.authorId !== id); });
  db.groups.forEach((g) => { g.members = g.members.filter((m) => m !== id); g.posts = g.posts.filter((p) => p.authorId !== id); }); db.announcements.forEach((a) => { if (a.seen) a.seen = a.seen.filter((x) => x !== id); });
}

export function parseCsv(t) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < t.length; i++) { const ch = t[i]; if (q) { if (ch === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; } else if (ch === '"') q = true; else if (ch === ',') { row.push(cur); cur = ''; } else if (ch === '\n') { row.push(cur.replace(/\r$/, '')); rows.push(row); row = []; cur = ''; } else cur += ch; }
  if (cur || row.length) { row.push(cur); rows.push(row); } return rows.filter((r) => r.some((x) => x.trim()));
}

// Hourly housekeeping: event reminders a day ahead and the monthly reset of mentor hours.
export function housekeeping() {
  const now = Date.now(); let ch = false;
  db.events.filter((e) => !e.reminded && e.start > now && e.start - now < DAY).forEach((e) => { e.reminded = true; ch = true; db.rsvps.filter((r) => r.eventId === e.id).forEach((r) => notify(r.userId, 'event', `Tomorrow: ${e.title}`, `${new Date(e.start).toUTCString()} - ${e.city}`, '/app/events')); });
  const month = new Date().toISOString().slice(0, 7); db.meta ||= {}; if (db.meta.hoursMonth !== month) { if (db.meta.hoursMonth) db.users.forEach((u) => { if (u.hoursUsed) u.hoursUsed = 0; }); db.meta.hoursMonth = month; ch = true; }
  const t = db.tokens.length; db.tokens = db.tokens.filter((x) => x.exp > now); if (t !== db.tokens.length) ch = true; if (ch) save();
}
export { tokenize };
