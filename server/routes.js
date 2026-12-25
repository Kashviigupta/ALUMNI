import express from 'express';
import { db, save } from './store.js';
import { hashPassword, verifyPassword, verifyToken, totpOk } from './auth.js';
import { CITIES, CLUSTER_LABELS, ROADMAP, BRANCHES } from './seed.js';
import { blogRoutes } from './blog.js';
import { exportFeedRoutes, exportAdminRoutes } from './exports.js';
import { corePublicRoutes, coreRoutes, verifiedGate, hasRole, hide, canSee, connected, isBlocked, notify, track, token, removeUser, sendVerifyEmail, lockedOut, noteFail, clearFails, seesAnn, demoMode, onboardCode, nid } from './core.js';
import { hubRoutes } from './hub.js';
import { homeRoutes } from './home.js';
import { passportPublicRoutes, passportRoutes } from './passport.js';
import { devPublicRoutes, devAdminRoutes } from './devapi.js';
import { emitWebhook } from './webhooks.js';
import { mailReady } from './mail.js';
import { jobFit, similarityScore, rankMentors, answerQuestion, draftMessage, tokenize, jaccard, moderate, badgesFor, roadmapFor } from './ai.js';

export const router = express.Router();

// ---------- helpers ----------
const DAY = 86400000;
const thisYear = () => new Date().getFullYear();
const httpUrl = (v) => { const x = str(v, 300); return /^https?:\/\/[^\s"<>]+\.[^\s"<>]+$/i.test(x) ? x : ''; };
// Verified alumni of my college who agreed to be listed and are not blocked
const mentorPool = (me) => db.users.filter((u) => u.instId === me.instId && u.role === 'alumni' && u.verified && u.consent?.directory !== false && u.id !== me.id && !isBlocked(me.id, u.id));
const bad = (res, code, msg, extra = {}) => res.status(code).json({ error: msg, ...extra });
const str = (v, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const arr = (v, max = 12, len = 40) => (Array.isArray(v) ? v.map((x) => str(x, len)).filter(Boolean).slice(0, max) : []);
const num = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const linkedinOk = (v) => /^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/(in|pub|company)\/[A-Za-z0-9\-_%.]{2,100}\/?(\?[^\s]*)?$/i.test(v);
const phoneNorm = (v) => { const raw = str(v, 24); if (!raw) return ''; const d = raw.replace(/[\s().-]/g, ''); return /^\+?\d{7,15}$/.test(d) ? raw.replace(/\s+/g, ' ') : null; };
const isHex = (c) => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c);
const byId = (col, id) => db[col].find((x) => x.id === id);
const inst = (req) => db.institutions.find((i) => i.id === req.user.instId);
const same = (req) => (x) => x.instId === req.user.instId;

const publicUser = (u, viewer) => {
  if (!u) return null;
  const { passwordHash, consent, lastActive, mfa, mfaPending, tokenVersion, identityId, linked, cardCode, invited, favourites, ...rest } = u;
  const self = viewer && viewer.id === u.id;
  const out = { ...rest };
  if (!self && !(consent && consent.contact)) delete out.email; // emails hidden by default (DPDP-aligned)
  if (!self && !(consent && consent.phone)) delete out.phone; // phone numbers only if the person opted in
  if (self) out.consent = consent;
  out.resumeName = u.resume ? u.resume.name : undefined; delete out.resume;
  if (!self) { ['demo', 'notifyPrefs', 'hidden', 'introFrom', 'emailVerified', 'views', 'extraRoles'].forEach((k) => delete out[k]); hide(u, null, out); if (u.hidden?.includes('city')) { delete out.lat; delete out.lon; delete out.country; } if (u.hidden?.includes('company')) delete out.careerPath; } else out.mfaOn = !!mfa;
  out.badges = u.role === 'alumni' ? badgesFor(u) : undefined;
  return out;
};
const card = (u) => u && hide(u, null, { id: u.id, name: u.name, role: u.role, branch: u.branch, batch: u.batch, title: u.title, company: u.company, city: u.city, avatarHue: u.avatarHue, photo: u.photo, year: u.year, verified: u.verified, skills: u.skills, cluster: u.cluster });

// ---------- tiny rate limiter ----------
const hits = new Map();
function limiter(max, windowMs) {
  return (req, res, next) => {
    const k = `${req.ip}:${req.baseUrl}${req.path.split('/').slice(0, 3).join('/')}`;
    const now = Date.now(); const arrh = (hits.get(k) || []).filter((t) => now - t < windowMs);
    if (arrh.length >= max) return bad(res, 429, 'Too many requests. Please slow down.');
    arrh.push(now); hits.set(k, arrh); next();
  };
}
{ const t = setInterval(() => hits.clear(), 10 * 60 * 1000); if (t && t.unref) t.unref(); }

// ---------- auth middleware ----------
function auth(req, res, next) {
  const h = req.headers.authorization || '';
  const p = verifyToken(h.startsWith('Bearer ') ? h.slice(7) : '');
  const u = p && db.users.find((x) => x.id === p.uid);
  if (!u || (p.tv || 0) !== (u.tokenVersion || 0)) return bad(res, 401, 'Please sign in.');
  u.lastActive = Date.now(); req.user = u; next();
}
const role = (...r) => (req, res, next) => (hasRole(req.user, ...r) ? next() : bad(res, 403, 'Your role cannot do this.'));
const audit = (req, action, target) => db.audit.push({ id: nid('au'), instId: req.user.instId, by: req.user.id, action, target, at: Date.now() });

function instSummary(i) {
  const users = db.users.filter((u) => u.instId === i.id);
  return { id: i.id, slug: i.slug, name: i.name, short: i.short, tagline: i.tagline, city: i.city, colors: i.colors, glyph: i.glyph, logo: i.logo, crossNetwork: !!i.crossNetwork, founded: i.founded, emailDomain: i.emailDomain, counts: { alumni: users.filter((u) => u.role === 'alumni' && u.verified).length, students: users.filter((u) => u.role === 'student' && u.verified).length, faculty: users.filter((u) => u.role === 'faculty' && u.verified).length } };
}
function impactFor(iid) {
  const ms = db.mentorships.filter((m) => m.instId === iid);
  const alumni = db.users.filter((u) => u.instId === iid && u.role === 'alumni' && u.verified);
  const cities = new Set(alumni.map((a) => a.city));
  return {
    studentsMentored: new Set(ms.filter((m) => ['accepted', 'completed'].includes(m.status)).map((m) => m.studentId)).size + alumni.reduce((s, a) => s + a.mentored, 0),
    mentoringSessions: ms.filter((m) => m.status === 'completed').length + alumni.reduce((s, a) => s + a.mentored, 0),
    jobsReferred: db.applications.filter((a) => a.instId === iid).length + db.jobs.filter((j) => j.instId === iid && j.referral).length * 3,
    lecturesDelivered: db.facultyRequests.filter((f) => f.instId === iid && f.kind === 'lecture').length + db.events.filter((e) => e.instId === iid).length,
    alumniOnPlatform: alumni.length, citiesReached: cities.size, countries: new Set(alumni.map((a) => a.country)).size,
    projectsPublished: db.projects.filter((p) => p.instId === iid && p.status === 'published').length,
    fundsPledged: db.projects.filter((p) => p.instId === iid).reduce((s, p) => s + (p.pledged || 0), 0),
  };
}

// ================= PUBLIC =================
corePublicRoutes(router, { limiter });
passportPublicRoutes(router, { limiter });
devPublicRoutes(router, { limiter });
router.get('/institutions', (req, res) => res.json(db.institutions.map(instSummary)));

router.get('/institutions/:slug', (req, res) => {
  const i = db.institutions.find((x) => x.slug === req.params.slug);
  if (!i) return bad(res, 404, 'Institution not found.');
  const alumni = db.users.filter((u) => u.instId === i.id && u.role === 'alumni' && u.verified && u.consent?.directory);
  const featured = [...alumni].sort((a, b) => b.points - a.points).slice(0, 6).map((a) => hide(a, null, { id: a.id, name: a.name, title: a.title, company: a.company, batch: a.batch, branch: a.branch, avatarHue: a.avatarHue, city: a.city, points: a.points }));
  res.json({ ...instSummary(i), impact: impactFor(i.id), featured, stories: featured.slice(0, 3).map((f) => ({ ...f, quote: db.thanks.find((t) => t.alumniId === f.id)?.note || '' })) });
});

router.get('/stats', (req, res) => {
  const alumni = db.users.filter((u) => u.role === 'alumni' && u.verified);
  res.json({ institutions: db.institutions.length, alumni: alumni.length, students: db.users.filter((u) => u.role === 'student').length, countries: new Set(alumni.map((a) => a.country)).size, cities: new Set(alumni.map((a) => a.city)).size, mentoring: db.mentorships.length, questions: db.questions.length });
});

// Create an institution (onboarding): returns an admin session
router.post('/institutions', limiter(10, 60000), (req, res) => {
  const b = req.body || {};
  if (!demoMode() && (!onboardCode() || str(b.code, 100) !== onboardCode())) return bad(res, 403, onboardCode() ? 'Enter the onboarding code from the ALUMNI ONE team.' : 'New colleges are set up by the ALUMNI ONE team. Use the contact page to ask for one.');
  const name = str(b.name, 80); const short = str(b.short, 24) || name.split(' ')[0];
  const emailDomain = str(b.emailDomain, 60).toLowerCase();
  const adminEmail = str(b.adminEmail, 120).toLowerCase(); const pw = typeof b.adminPassword === 'string' ? b.adminPassword : '';
  if (name.length < 3) return bad(res, 422, 'Institution name is too short.');
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(emailDomain)) return bad(res, 422, 'Enter a valid college email domain, e.g. college.edu.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(adminEmail)) return bad(res, 422, 'Enter a valid admin email.');
  if (pw.length < 8) return bad(res, 422, 'Password must be at least 8 characters.');
  if (db.users.some((u) => u.email === adminEmail)) return bad(res, 409, 'That email is already registered.');
  let slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'college';
  while (db.institutions.some((x) => x.slug === slug)) slug += '-' + Math.floor(Math.random() * 90 + 10);
  const brand = isHex(b.brand) ? b.brand : '#8b5cf6'; const brand2 = isHex(b.brand2) ? b.brand2 : '#22d3ee';
  let logo = null;
  if (typeof b.logo === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(b.logo) && b.logo.length < 200000) logo = b.logo;
  const i = { id: nid('i'), slug, name, short, tagline: str(b.tagline, 90) || 'Your alumni universe', city: str(b.city, 40) || 'Pune', emailDomain, colors: { brand, brand2 }, glyph: (str(b.glyph, 2) || short[0] || 'A').toUpperCase(), founded: num(b.founded, 1800, 2030, 2000), logo, createdAt: new Date().toISOString(), theme: 'dark' };
  db.institutions.push(i);
  const admin = { id: nid('u'), instId: i.id, role: 'admin', name: `${short} Alumni Cell`, email: adminEmail, passwordHash: hashPassword(pw), verified: true, emailVerified: false, createdAt: new Date().toISOString(), lastActive: Date.now(), avatarHue: 260, consent: { directory: true, contact: false, newsletter: true }, title: 'Alumni Relations Office', city: i.city, branch: '-' };
  db.users.push(admin);
  ['Batch Reunions', 'City Chapters', 'Startup & Incubation Corner', 'Higher Studies & Abroad Desk'].forEach((n, k) => db.groups.push({ id: nid('g'), instId: i.id, name: n, kind: ['batch', 'chapter', 'circle', 'circle'][k], members: [admin.id], posts: [] }));
  db.announcements.push({ id: nid('n'), instId: i.id, title: `Welcome to the ${short} alumni community`, body: 'Invite alumni, verify them and open the doors to your students.', at: Date.now(), by: 'admin' });
  save();
  res.status(201).json({ token: token(admin), institution: instSummary(i), user: publicUser(admin, admin) });
});

// ================= AUTH =================
router.post('/auth/login', limiter(20, 60000), (req, res) => {
  const email = str(req.body?.email, 120).toLowerCase(); const pw = typeof req.body?.password === 'string' ? req.body.password : '';
  if (lockedOut(email)) return bad(res, 429, 'Too many wrong passwords. Wait 15 minutes, or reset your password.');
  const u = db.users.find((x) => x.email === email && !x.linked);
  if (!u || pw.length > 200 || !verifyPassword(pw, u.passwordHash)) { noteFail(email); return bad(res, 401, 'Incorrect email or password.'); }
  if (u.mfa) { const c = str(req.body?.code, 8); if (!c) return bad(res, 401, 'Enter the 6-digit code from your authenticator app.', { code: 'mfa' }); if (!totpOk(u.mfa, c)) { noteFail(email); return bad(res, 401, 'That code is not right. Try the newest one.', { code: 'mfa' }); } }
  clearFails(email); track(u, 'login'); save();
  res.json({ token: token(u), user: publicUser(u, u), institution: instSummary(db.institutions.find((i) => i.id === u.instId)) });
});

router.post('/auth/register', limiter(20, 60000), (req, res) => {
  const b = req.body || {};
  const i = db.institutions.find((x) => x.slug === b.instSlug);
  if (!i) return bad(res, 404, 'Choose an institution.');
  const email = str(b.email, 120).toLowerCase(); const name = str(b.name, 60);
  const r = ['student', 'alumni', 'faculty'].includes(b.role) ? b.role : null;
  if (!r) return bad(res, 422, 'Choose a role.');
  if (name.length < 2) return bad(res, 422, 'Please enter your name.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return bad(res, 422, 'Enter a valid email.');
  if (typeof b.password !== 'string' || b.password.length < 8 || b.password.length > 200) return bad(res, 422, 'Password must be at least 8 characters.');
  if (r !== 'alumni' && !email.endsWith('@' + i.emailDomain)) return bad(res, 422, `Students and faculty must use their @${i.emailDomain} email.`);
  if (db.users.some((u) => u.email === email)) return bad(res, 409, 'That email is already registered.');
  const branch = BRANCHES.includes(b.branch) ? b.branch : 'CSE';
  const cluster = Object.keys(CLUSTER_LABELS).includes(b.cluster) ? b.cluster : 'swe';
  const base = { id: nid('u'), instId: i.id, role: r, name, email, passwordHash: hashPassword(b.password), createdAt: new Date().toISOString(), lastActive: Date.now(), avatarHue: Math.floor(Math.random() * 360), consent: { directory: true, contact: false, newsletter: !!b.newsletter }, branch, city: str(b.city, 40) || i.city, skills: arr(b.skills, 6), background: [], cluster };
  let u;
  if (r === 'student') u = { ...base, verified: demoMode(), year: num(b.year, 1, 4, 1), goal: CLUSTER_LABELS[cluster], interests: arr(b.interests, 6), profileComplete: 50, streak: 0 };
  else if (r === 'faculty') u = { ...base, verified: false, title: `Faculty, ${branch}`, coordinator: false };
  else { const batch = num(b.batch, 1950, thisYear() + 1, 2020); u = { ...base, verified: false, batch, company: str(b.company, 60), title: str(b.title, 60), help: [], hoursPerMonth: 2, hoursUsed: 0, rating: 0, points: 0, mentored: 0, responseRate: 100, careerPath: [{ year: batch - 4, type: 'education', title: `B.Tech ${branch}`, org: i.name, tag: null }], bio: '' }; }
  u.emailVerified = demoMode(); u.proof = str(b.proof, 120); db.users.push(u); track(u, 'register'); if (!demoMode()) sendVerifyEmail(u);
  if (!u.verified) db.users.filter((x) => x.instId === i.id && hasRole(x, 'admin')).forEach((x) => notify(x.id, 'account', `${u.name} is waiting for verification`, `${r}, ${branch}`, '/app/admin'));
  save();
  res.status(201).json({ token: token(u), user: publicUser(u, u), institution: instSummary(i), pendingVerification: !u.verified });
});

// switch portal: moves a signed-in demo persona to the matching account in another institution
router.post('/auth/switch', auth, (req, res) => {
  const target = db.institutions.find((x) => x.slug === req.body?.instSlug);
  if (!target) return bad(res, 404, 'Institution not found.');
  const u = db.users.find((x) => x.instId === target.id && x.role === req.user.role && x.demo);
  if (!u || !req.user.demo) return bad(res, 403, 'Switching is available for demo accounts. Sign in to that portal directly.');
  res.json({ token: token(u), user: publicUser(u, u), institution: instSummary(target) });
});

function pathwayData(pool, branch) {
  const CAT = { swe: 'Product company', data: 'Data & AI', higher: 'MS / PhD abroad', startup: 'Startup', core: 'Core industry', govt: 'PSU / Civil services' };
  const level = (a) => { const y = thisYear() - a.batch; return y < 5 ? 'Early career (0-5y)' : y < 12 ? 'Mid career (5-12y)' : 'Leadership (12y+)'; };
  const geo = (a) => (a.country === 'India' ? 'Based in India' : 'Based abroad');
  const stages = [pool.map(() => branch || 'All branches'), pool.map((a) => CAT[a.cluster]), pool.map(level), pool.map(geo)];
  const names = [[branch || 'All branches'], Object.values(CAT), ['Early career (0-5y)', 'Mid career (5-12y)', 'Leadership (12y+)'], ['Based in India', 'Based abroad']];
  const nodes = []; const idx = {};
  names.forEach((col, c) => col.forEach((n) => { idx[`${c}:${n}`] = nodes.length; nodes.push({ id: nodes.length, col: c, name: n, count: 0, alumni: [], months: 0 }); }));
  const links = {};
  pool.forEach((a, k) => {
    for (let c = 0; c < 4; c++) { const n = nodes[idx[`${c}:${stages[c][k]}`]]; n.count++; if (n.alumni.length < 4) n.alumni.push(a.id); }
    for (let c = 0; c < 3; c++) { const key = `${idx[`${c}:${stages[c][k]}`]}-${idx[`${c + 1}:${stages[c + 1][k]}`]}`; links[key] = (links[key] || 0) + 1; }
    const promo = (a.careerPath || []).find((e) => e.type === 'promotion'); nodes[idx[`1:${stages[1][k]}`]].months += promo ? (promo.year - a.batch) * 12 : 36;
  });
  nodes.forEach((n) => { n.avgMonthsToPromotion = n.col === 1 && n.count ? Math.round(n.months / n.count) : undefined; delete n.months; n.alumni = n.alumni.map((id) => card(byId('users', id))); });
  return { total: pool.length, branches: BRANCHES, nodes: nodes.filter((n) => n.count), links: Object.entries(links).map(([k, v]) => ({ source: +k.split('-')[0], target: +k.split('-')[1], value: v })) };
}

// Public, aggregated preview for the landing page (no emails, consented directory names only)
router.get('/public/preview', (req, res) => {
  const alumni = db.users.filter((u) => u.role === 'alumni' && u.verified && u.consent?.directory);
  const cities = {};
  alumni.forEach((u) => { const c = cities[u.city] ||= { city: u.city, lat: CITIES[u.city]?.[0], lon: CITIES[u.city]?.[1], country: CITIES[u.city]?.[2], count: 0 }; c.count++; });
  const seen = new Set(); const feat = [...alumni].sort((a, b) => b.points - a.points).filter((a) => !seen.has(a.name) && seen.add(a.name)).slice(0, 8);
  const star = alumni.find((u) => u.demo) || feat[0];
  res.json({
    cities: Object.values(cities).filter((c) => c.lat !== undefined), home: { city: 'Pune', lat: CITIES.Pune[0], lon: CITIES.Pune[1] },
    featured: feat.map((a) => hide(a, null, { id: a.id, name: a.name, title: a.title, company: a.company, city: a.city, batch: a.batch, branch: a.branch, avatarHue: a.avatarHue, skills: a.skills.slice(0, 3), help: a.help, inst: db.institutions.find((i) => i.id === a.instId)?.short })),
    pathways: pathwayData(alumni, ''),
    journey: star && { name: star.name, title: star.title, company: star.company, events: star.careerPath },
  });
});

exportFeedRoutes(router, { limiter });
router.use(auth); // everything below needs a session
router.use(verifiedGate); // unverified people can only finish setting up their account
coreRoutes(router, { role, card, publicUser, limiter, audit, byId, similarityScore });
homeRoutes(router, { card });
passportRoutes(router, { card, limiter });
hubRoutes(router, { role, card, limiter, audit });
devAdminRoutes(router, { role, audit });

router.get('/me', (req, res) => res.json({ user: publicUser(req.user, req.user), institution: instSummary(inst(req)) }));

router.patch('/me', (req, res) => {
  const u = req.user; const b = req.body || {};
  if (b.name !== undefined && str(b.name, 60).length >= 2) u.name = str(b.name, 60);
  if (b.bio !== undefined) u.bio = str(b.bio, 400);
  if (b.city !== undefined) u.city = str(b.city, 40);
  if (b.skills) u.skills = arr(b.skills, 10);
  if (b.help && u.role === 'alumni') u.help = arr(b.help, 8);
  if (b.interests && u.role === 'student') u.interests = arr(b.interests, 8);
  if (b.background) u.background = arr(b.background, 6, 40);
  if (b.hoursPerMonth !== undefined && u.role === 'alumni') u.hoursPerMonth = num(b.hoursPerMonth, 0, 40, 2);
  if (b.cluster && CLUSTER_LABELS[b.cluster]) { u.cluster = b.cluster; if (u.role === 'student') u.goal = CLUSTER_LABELS[b.cluster]; }
  if (b.company !== undefined && u.role === 'alumni') u.company = str(b.company, 60);
  if (b.title !== undefined && u.role === 'alumni') u.title = str(b.title, 60);
  if (b.linkedin !== undefined) { const l = str(b.linkedin, 200); if (l && !linkedinOk(l)) return bad(res, 422, 'That does not look like a LinkedIn profile link. Use the full address, e.g. https://www.linkedin.com/in/your-name'); u.linkedin = l; }
  if (b.phone !== undefined) { const ph = phoneNorm(b.phone); if (ph === null) return bad(res, 422, 'Enter a valid phone number with 7 to 15 digits, e.g. +91 98765 43210.'); u.phone = ph; }
  if (b.consent && typeof b.consent === 'object') u.consent = { ...u.consent, directory: !!b.consent.directory, contact: !!b.consent.contact, phone: !!b.consent.phone, newsletter: !!b.consent.newsletter };
  save(); res.json({ user: publicUser(u, u) });
});

// DPDP-style data rights
router.get('/me/export', (req, res) => {
  const id = req.user.id;
  res.setHeader('Content-Disposition', 'attachment; filename="my-alumni-one-data.json"');
  const own = (k, f = 'userId') => db[k].filter((x) => x[f] === id);
  res.json({ profile: { ...req.user, passwordHash: undefined, mfa: undefined, mfaPending: undefined, tokenVersion: undefined }, introductions: db.intros.filter((x) => x.fromId === id || x.toId === id), posts: own('posts', 'authorId'), listings: own('items', 'ownerId'), responses: own('responses'), reviews: own('reviews'), courses: own('enrolments'), applications: own('applications'), notifications: own('notifications'), activity: own('activity'), todos: own('todos'), events: own('rsvps'), photo: own('photos'), feedback: own('feedback'), consentHistory: own('history'), blocked: own('blocks', 'by'), resume: db.resumes?.[id], mentorships: db.mentorships.filter((m) => m.studentId === id || m.alumniId === id), messages: db.messages.filter((m) => m.from === id || m.to === id), questions: db.questions.filter((q) => q.authorId === id) });
});
router.delete('/me', (req, res) => {
  const u = req.user; if (u.demo || hasRole(u, 'admin')) return bad(res, 403, 'Demo and admin accounts cannot be deleted here.');
  if (!demoMode() && !verifyPassword(String(req.body?.password || ''), u.passwordHash)) return bad(res, 403, 'Enter your password to delete your account.');
  removeUser(u.id); save(); res.json({ ok: true });
});

router.get('/institution', (req, res) => res.json({ ...instSummary(inst(req)), impact: impactFor(req.user.instId) }));
router.patch('/institution', role('admin'), (req, res) => {
  const i = inst(req); const b = req.body || {};
  if (str(b.tagline, 90)) i.tagline = str(b.tagline, 90);
  if (isHex(b.brand)) i.colors.brand = b.brand;
  if (isHex(b.brand2)) i.colors.brand2 = b.brand2;
  if (str(b.glyph, 2)) i.glyph = str(b.glyph, 2).toUpperCase();
  if (typeof b.logo === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(b.logo) && b.logo.length < 200000) i.logo = b.logo;
  audit(req, 'branding.update', i.id); save(); res.json(instSummary(i));
});

// ================= DIRECTORY =================
router.get('/directory', (req, res) => {
  const q = str(req.query.q, 80).toLowerCase(); const f = req.query;
  let list = db.users.filter((u) => u.instId === req.user.instId && u.role === 'alumni' && (u.verified || (hasRole(req.user, 'admin') && f.all)) && (u.consent?.directory !== false) && !isBlocked(req.user.id, u.id)).map((u) => (u.hidden?.length ? hide(u, null, { ...u, ...(u.hidden.includes('city') ? { lat: undefined, lon: undefined, country: undefined } : {}) }) : u));
  if (f.branch) list = list.filter((u) => u.branch === f.branch);
  if (f.city) list = list.filter((u) => u.city === f.city);
  if (f.country) list = list.filter((u) => u.country === f.country);
  if (f.cluster) list = list.filter((u) => u.cluster === f.cluster);
  if (f.batch) list = list.filter((u) => String(u.batch) === String(f.batch));
  if (f.skill) list = list.filter((u) => u.skills?.includes(f.skill));
  if (f.help) list = list.filter((u) => u.help?.includes(f.help));
  if (f.company) list = list.filter((u) => (u.company || '').toLowerCase().includes(String(f.company).toLowerCase()));
  if (q) list = list.filter((u) => [u.name, u.company, u.title, u.city, u.branch, ...(u.skills || [])].join(' ').toLowerCase().includes(q));
  const facets = (key) => { const m = {}; list.forEach((u) => { const v = u[key]; if (v) m[v] = (m[v] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([name, count]) => ({ name, count })); };
  const total = list.length; const off = num(f.offset, 0, 5000, 0); const lim = num(f.limit, 1, 100, 24);
  list.sort((a, b) => (b.points || 0) - (a.points || 0));
  res.json({ total, items: list.slice(off, off + lim).map((u) => ({ ...card(u), hoursLeft: Math.max(0, u.hoursPerMonth - u.hoursUsed), rating: u.rating, help: u.help, mentored: u.mentored, lat: u.lat, lon: u.lon, country: u.country, background: u.background })), facets: { branch: facets('branch'), city: facets('city'), company: facets('company'), batch: facets('batch'), cluster: facets('cluster') } });
});

router.get('/alumni/:id', (req, res) => {
  const a = byId('users', req.params.id);
  if (!a || a.instId !== req.user.instId || a.role !== 'alumni' || !canSee(req.user, a)) return bad(res, 404, 'Profile not found.');
  if (a.id !== req.user.id) { track(req.user, 'profile.view', { id: a.id }); a.views = (a.views || 0) + 1; save(); }
  const me = req.user;
  const slots = db.slots.filter((s) => s.alumniId === a.id && !s.bookedBy && s.start > Date.now()).sort((x, y) => x.start - y.start).slice(0, 6);
  const thanks = db.thanks.filter((t) => t.alumniId === a.id).slice(-5).reverse().map((t) => ({ ...t, from: byId('users', t.fromId)?.name }));
  res.json({ ...publicUser(a, me), hoursLeft: Math.max(0, a.hoursPerMonth - a.hoursUsed), slots, thanks, match: me.role === 'student' ? similarityScore(me, a) : null, cluster_label: CLUSTER_LABELS[a.cluster] });
});

router.get('/network', (req, res) => {
  const mine = db.users.filter((u) => u.instId === req.user.instId && u.verified && u.role !== 'admin' && u.consent?.directory !== false).map((u) => (u.hidden?.length ? hide(u, null, { ...u }) : u));
  const ids = new Set(mine.map((u) => u.id));
  const nodes = mine.map((u) => ({ id: u.id, name: u.name, role: u.role, branch: u.branch, batch: u.batch, city: u.city, cluster: u.cluster, company: u.company, hue: u.avatarHue, points: u.points || 0 }));
  const edges = [];
  db.mentorships.filter((m) => m.instId === req.user.instId && ids.has(m.studentId) && ids.has(m.alumniId)).forEach((m) => edges.push({ a: m.studentId, b: m.alumniId, kind: 'mentor' }));
  db.projects.filter((p) => p.instId === req.user.instId).forEach((p) => { if (ids.has(p.guideId) && ids.has(p.ownerId)) edges.push({ a: p.guideId, b: p.ownerId, kind: 'guide' }); p.endorsements.forEach((e) => ids.has(e.alumniId) && edges.push({ a: e.alumniId, b: p.ownerId, kind: 'endorse' })); });
  db.groups.filter((g) => g.instId === req.user.instId).forEach((g) => { const m = g.members.filter((x) => ids.has(x)).slice(0, 6); for (let k = 1; k < m.length; k++) edges.push({ a: m[0], b: m[k], kind: 'group' }); });
  const cities = {};
  mine.filter((u) => u.role === 'alumni').forEach((u) => { const c = cities[u.city] ||= { city: u.city, lat: CITIES[u.city]?.[0], lon: CITIES[u.city]?.[1], country: CITIES[u.city]?.[2], count: 0 }; c.count++; });
  res.json({ nodes, edges: edges.slice(0, 500), cities: Object.values(cities).filter((c) => c.lat !== undefined), home: { city: inst(req).city, lat: CITIES[inst(req).city]?.[0] ?? 18.52, lon: CITIES[inst(req).city]?.[1] ?? 73.86 } });
});

// ================= MATCHING =================
router.get('/match/recommend', (req, res) => {
  const me = req.user;
  const pool = mentorPool(me);
  res.json(rankMentors(me, pool, 5).map((r) => ({ ...card(r.user), score: r.score, reasons: r.reasons, hoursLeft: Math.max(0, r.user.hoursPerMonth - r.user.hoursUsed), help: r.user.help })));
});
router.get('/match/similar', (req, res) => {
  const me = req.user;
  const pool = mentorPool(me);
  const out = pool.map((u) => ({ u, m: similarityScore(me, u) })).sort((a, b) => b.m.score - a.m.score).slice(0, 8);
  res.json({ mine: me.background || [], items: out.map(({ u, m }) => ({ ...card(u), score: m.score, reasons: m.reasons, shared: m.shared, background: u.background, bio: u.bio, hoursLeft: Math.max(0, u.hoursPerMonth - u.hoursUsed) })) });
});

// ================= MENTORSHIP & OFFICE HOURS =================
const MS_KINDS = ['mentor', 'resume', 'mock', 'micro', 'referral', 'lecture'];
router.get('/mentorships', (req, res) => {
  const me = req.user;
  const list = db.mentorships.filter((m) => m.instId === me.instId && (m.studentId === me.id || m.alumniId === me.id)).sort((a, b) => b.createdAt - a.createdAt);
  res.json(list.map((m) => ({ ...m, student: card(byId('users', m.studentId)), alumni: card(byId('users', m.alumniId)) })));
});
router.post('/mentorships', role('student'), (req, res) => {
  const b = req.body || {}; const a = byId('users', b.alumniId);
  if (!a || a.instId !== req.user.instId || a.role !== 'alumni' || !a.verified || isBlocked(a.id, req.user.id)) return bad(res, 404, 'Alumnus not found.');
  const kind = MS_KINDS.includes(b.kind) ? b.kind : 'mentor'; const message = str(b.message, 600);
  if (message.length < 15) return bad(res, 422, 'Please write a short, clear message (at least 15 characters) so the alum has context.');
  const mod = moderate(message); if (mod.blocked) return bad(res, 422, mod.reason);
  if (db.mentorships.some((m) => m.studentId === req.user.id && m.alumniId === a.id && m.status === 'pending')) return bad(res, 409, 'You already have a pending request with this alum.');
  if (kind !== 'micro' && a.hoursUsed >= a.hoursPerMonth) return bad(res, 409, `${a.name.split(' ')[0]} has reached their monthly limit. Try a 15-minute micro-mentoring slot or another alum.`);
  const m = { id: nid('m'), instId: a.instId, studentId: req.user.id, alumniId: a.id, kind, message, status: 'pending', createdAt: Date.now(), rating: null };
  db.mentorships.push(m); track(req.user, 'intro.request'); notify(a.id, 'mentoring', `${req.user.name} asked for ${kind === 'micro' ? 'a 15-minute call' : 'your help'}`, message, '/app/mentors'); save(); res.status(201).json(m);
});
router.patch('/mentorships/:id', (req, res) => {
  const m = byId('mentorships', req.params.id); const me = req.user;
  if (!m || m.instId !== me.instId || (m.studentId !== me.id && m.alumniId !== me.id)) return bad(res, 404, 'Request not found.');
  const s = req.body?.status; const a = byId('users', m.alumniId);
  if (me.id === m.alumniId && ((m.status === 'pending' && ['accepted', 'declined'].includes(s)) || (m.status === 'accepted' && s === 'completed'))) {
    if (s === 'accepted' && m.status === 'pending') { a.hoursUsed = Math.min(a.hoursPerMonth + 5, a.hoursUsed + (m.kind === 'micro' ? 0.25 : 1)); db.messages.push({ id: nid('c'), instId: m.instId, from: a.id, to: m.studentId, body: `I accepted your ${m.kind} request. Let us find a time!`, at: Date.now(), read: false }); }
    if (s === 'completed') { a.mentored += 1; a.points += 25; }
    m.status = s; track(me, `intro.${s}`); notify(m.studentId, 'mentoring', `${me.name} ${s} your request`, s === 'accepted' ? 'Say hello and agree a time.' : s === 'completed' ? 'How was it? You can leave a rating.' : 'Try another mentor with a similar background.', '/app/mentors');
  } else if (me.id === m.studentId && req.body?.rating && m.status === 'completed' && !m.rating) {
    m.rating = num(req.body.rating, 1, 5, 5); const rated = db.mentorships.filter((x) => x.alumniId === a.id && x.rating);
    a.rating = +(((a.rating * 5) + m.rating) / 6).toFixed(2); if (rated.length) a.points += m.rating * 2;
  } else return bad(res, 403, 'That change is not allowed.');
  save(); res.json(m);
});
router.get('/slots', (req, res) => {
  const list = db.slots.filter((s) => s.instId === req.user.instId && s.start > Date.now() && (!req.query.alumniId || s.alumniId === req.query.alumniId)).sort((a, b) => a.start - b.start).slice(0, 60);
  res.json(list.map((s) => ({ ...s, link: s.bookedBy === req.user.id || s.alumniId === req.user.id ? s.link : undefined, alumni: card(byId('users', s.alumniId)) })));
});
router.post('/slots', role('alumni'), (req, res) => {
  const start = Number(req.body?.start); if (!(start > Date.now())) return bad(res, 422, 'Pick a future time.');
  const s = { id: nid('s'), instId: req.user.instId, alumniId: req.user.id, start, minutes: [15, 30].includes(req.body?.minutes) ? req.body.minutes : 15, bookedBy: null, link: httpUrl(req.body?.link) };
  db.slots.push(s); save(); res.status(201).json(s);
});
router.post('/slots/:id/book', role('student'), (req, res) => {
  const s = byId('slots', req.params.id);
  if (!s || s.instId !== req.user.instId) return bad(res, 404, 'Slot not found.');
  if (s.bookedBy) return bad(res, 409, 'That slot was just taken.');
  if (s.start < Date.now() || isBlocked(s.alumniId, req.user.id)) return bad(res, 404, 'Slot not found.');
  notify(s.alumniId, 'mentoring', `${req.user.name} booked your office hour`, new Date(s.start).toUTCString(), '/app/mentors');
  s.bookedBy = req.user.id; db.messages.push({ id: nid('c'), instId: s.instId, from: req.user.id, to: s.alumniId, body: `I booked your ${s.minutes}-minute office hour on ${new Date(s.start).toDateString()}.`, at: Date.now(), read: false }); save(); res.json(s);
});
router.post('/thanks', role('student'), (req, res) => {
  const a = byId('users', req.body?.alumniId); const note = str(req.body?.note, 200);
  if (!a || a.instId !== req.user.instId || note.length < 3) return bad(res, 422, 'Write a short thank-you note.');
  db.thanks.push({ id: nid('t'), instId: a.instId, alumniId: a.id, fromId: req.user.id, note, at: Date.now() }); a.points += 10; save(); res.status(201).json({ ok: true });
});

// ================= ASK AN ALUM =================
router.get('/questions', (req, res) => {
  const q = str(req.query.q, 80).toLowerCase(); const topic = str(req.query.topic, 20);
  let list = db.questions.filter(same(req)); if (topic) list = list.filter((x) => x.topic === topic);
  if (q) list = list.filter((x) => (x.title + ' ' + x.answers.map((a) => a.body).join(' ')).toLowerCase().includes(q));
  const sort = req.query.sort === 'new' ? (a, b) => b.createdAt - a.createdAt : (a, b) => (b.votes + b.answers.length * 4) - (a.votes + a.answers.length * 4);
  res.json(list.sort(sort).slice(0, 60).map((x) => ({ ...x, author: card(byId('users', x.authorId)), answers: x.answers.map((a) => ({ ...a, author: card(byId('users', a.authorId)) })) })));
});
router.post('/questions', (req, res) => {
  const title = str(req.body?.title, 200); const body = str(req.body?.body, 1000);
  const topic = ['placements', 'gate', 'abroad', 'upsc', 'startups', 'internships', 'careers', 'general'].includes(req.body?.topic) ? req.body.topic : 'general';
  if (title.length < 10) return bad(res, 422, 'Ask a complete question (at least 10 characters).');
  const mod = moderate(title + ' ' + body); if (mod.blocked) return bad(res, 422, mod.reason);
  const similar = db.questions.filter(same(req)).map((x) => ({ x, s: jaccard(tokenize(x.title), tokenize(title)) })).filter((r) => r.s > 0.35).sort((a, b) => b.s - a.s).slice(0, 3).map((r) => ({ id: r.x.id, title: r.x.title, answers: r.x.answers.length }));
  const q = { id: nid('q'), instId: req.user.instId, topic, title, body, authorId: req.user.id, createdAt: Date.now(), votes: 0, views: 0, answers: [] };
  db.questions.push(q); save(); res.status(201).json({ ...q, similar });
});
router.post('/questions/:id/answers', role('alumni', 'faculty'), (req, res) => {
  const q = byId('questions', req.params.id); const body = str(req.body?.body, 2000);
  if (!q || q.instId !== req.user.instId) return bad(res, 404, 'Question not found.');
  if (body.length < 20) return bad(res, 422, 'Please give a helpful answer (at least 20 characters).');
  const mod = moderate(body); if (mod.blocked) return bad(res, 422, mod.reason);
  q.answers.push({ id: nid('a'), authorId: req.user.id, body, createdAt: Date.now(), votes: 0, accepted: false });
  if (req.user.role === 'alumni') req.user.points += 15; notify(q.authorId, 'mentoring', `${req.user.name} answered your question`, q.title, '/app/ask'); save(); res.status(201).json(q);
});
router.post('/questions/:id/vote', (req, res) => {
  const q = byId('questions', req.params.id); if (!q || q.instId !== req.user.instId) return bad(res, 404, 'Not found.');
  const a = req.body?.answerId ? q.answers.find((x) => x.id === req.body.answerId) : null;
  q.voters ||= []; const key = `${req.user.id}:${a ? a.id : 'q'}`;
  if (q.voters.includes(key)) return bad(res, 409, 'You already voted.');
  q.voters.push(key); (a || q).votes += 1; if (a) { const au = byId('users', a.authorId); if (au?.role === 'alumni') au.points += 2; } save(); res.json({ votes: (a || q).votes });
});
router.post('/questions/:id/accept', (req, res) => {
  const q = byId('questions', req.params.id); if (!q || q.authorId !== req.user.id) return bad(res, 403, 'Only the asker can accept an answer.');
  q.answers.forEach((a) => { a.accepted = a.id === req.body?.answerId; }); save(); res.json(q);
});
router.get('/questions/to-answer', role('alumni', 'faculty'), (req, res) => {
  const mine = new Set([...(req.user.skills || []), req.user.branch].map((s) => String(s).toLowerCase()));
  const list = db.questions.filter(same(req)).filter((q) => !q.answers.length).map((q) => ({ q, s: tokenize(q.title).filter((t) => [...mine].some((m) => m.includes(t))).length })).sort((a, b) => b.s - a.s || b.q.createdAt - a.q.createdAt).slice(0, 8);
  res.json(list.map(({ q }) => ({ ...q, author: card(byId('users', q.authorId)) })));
});

// ================= AI ASSISTANT (retrieval-grounded) =================
router.post('/assistant', limiter(40, 60000), (req, res) => {
  const msg = str(req.body?.message, 400); if (msg.length < 3) return bad(res, 422, 'Ask me something.');
  const mod = moderate(msg); if (mod.blocked) return bad(res, 422, mod.reason);
  const iid = req.user.instId;
  const out = answerQuestion(msg, db.questions.filter((q) => q.instId === iid), mentorPool(req.user), req.user);
  res.json({ ...out, authors: out.sources.map((s) => card(byId('users', s.authorId))) });
});
router.post('/assistant/draft', (req, res) => {
  const a = byId('users', req.body?.alumniId); if (!canSee(req.user, a)) return bad(res, 404, 'Alumnus not found.');
  res.json({ draft: draftMessage(req.user, a, str(req.body?.ask, 200)) });
});

// ================= MESSAGES =================
router.get('/conversations', (req, res) => {
  const me = req.user.id; const peers = new Map();
  db.messages.filter((m) => m.from === me || m.to === me).forEach((m) => { const p = m.from === me ? m.to : m.from; const c = peers.get(p) || { unread: 0 }; if (!c.last || m.at > c.last.at) c.last = m; if (m.to === me && !m.read) c.unread++; peers.set(p, c); });
  res.json([...peers.entries()].map(([p, c]) => ({ peer: card(byId('users', p)), last: c.last, unread: c.unread })).filter((c) => c.peer).sort((a, b) => b.last.at - a.last.at));
});
router.get('/messages/:peer', (req, res) => {
  const me = req.user.id; const p = req.params.peer; const peer = byId('users', p);
  if (!peer || !(canSee(req.user, peer) || db.messages.some((m) => (m.from === me && m.to === p) || (m.from === p && m.to === me)))) return bad(res, 404, 'Not found.');
  const list = db.messages.filter((m) => (m.from === me && m.to === p) || (m.from === p && m.to === me)).sort((a, b) => a.at - b.at);
  let changed = false; list.forEach((m) => { if (m.to === me && !m.read) { m.read = true; changed = true; } }); if (changed) save();
  res.json({ peer: card(peer), messages: list.slice(-100) });
});
router.post('/messages', limiter(60, 60000), (req, res) => {
  const peer = byId('users', req.body?.to); const body = str(req.body?.body, 1000);
  if (!peer || peer.id === req.user.id || isBlocked(peer.id, req.user.id) || (peer.instId !== req.user.instId ? !connected(req.user.id, peer.id) : !(canSee(req.user, peer) || peer.role === 'admin' || hasRole(req.user, 'admin') || db.messages.some((m) => m.from === peer.id && m.to === req.user.id)))) return bad(res, 404, peer && peer.instId !== req.user.instId ? 'Send an introduction first. You can message people at other colleges once they accept.' : 'Recipient not found.');
  if (!body) return bad(res, 422, 'Write a message first.');
  const mod = moderate(body); if (mod.blocked) return bad(res, 422, mod.reason);
  const m = { id: nid('c'), instId: req.user.instId, from: req.user.id, to: peer.id, body, at: Date.now(), read: false };
  if (!db.messages.some((x) => x.from === m.from && x.to === m.to && !x.read)) notify(peer.id, 'message', `Message from ${req.user.name}`, body.slice(0, 120), `/app/messages/${req.user.id}`);
  db.messages.push(m); save(); res.status(201).json(m);
});
router.post('/reports', (req, res) => {
  const t = byId('users', req.body?.targetId); if (!t) return bad(res, 404, 'Not found.');
  db.reports.push({ id: nid('r'), instId: req.user.instId, by: req.user.id, targetId: t.id, reason: str(req.body?.reason, 300) || 'Unspecified', status: 'open', at: Date.now() }); save(); res.status(201).json({ ok: true });
});

// ================= GROUPS / CHAPTERS / CIRCLES =================
const groupOut = (g, me) => ({ id: g.id, name: g.name, kind: g.kind, count: g.members.length, joined: g.members.includes(me.id), preview: g.members.slice(0, 5).map((m) => card(byId('users', m))).filter(Boolean), last: g.posts[g.posts.length - 1] });
router.get('/groups', (req, res) => res.json(db.groups.filter(same(req)).map((g) => groupOut(g, req.user))));
router.get('/groups/:id', (req, res) => {
  const g = byId('groups', req.params.id); if (!g || g.instId !== req.user.instId) return bad(res, 404, 'Group not found.');
  res.json({ ...groupOut(g, req.user), posts: g.posts.slice(-40).reverse().map((p) => ({ ...p, author: card(byId('users', p.authorId)) })) });
});
router.post('/groups/:id/join', (req, res) => {
  const g = byId('groups', req.params.id); if (!g || g.instId !== req.user.instId) return bad(res, 404, 'Group not found.');
  const i = g.members.indexOf(req.user.id); if (i >= 0) g.members.splice(i, 1); else g.members.push(req.user.id); save(); res.json(groupOut(g, req.user));
});
router.post('/groups/:id/posts', (req, res) => {
  const g = byId('groups', req.params.id); if (!g || g.instId !== req.user.instId || !g.members.includes(req.user.id)) return bad(res, 403, 'Join the group to post.');
  const body = str(req.body?.body, 800); if (body.length < 2) return bad(res, 422, 'Write something.');
  const mod = moderate(body); if (mod.blocked) return bad(res, 422, mod.reason);
  g.posts.push({ id: nid('gp'), authorId: req.user.id, body, at: Date.now() }); save(); res.status(201).json({ ok: true });
});

// ================= JOBS =================
router.get('/jobs', (req, res) => {
  const me = req.user; const mine = new Set(db.applications.filter((a) => a.userId === me.id).map((a) => a.jobId));
  let list = db.jobs.filter(same(req)).filter((j) => !db.dismissed.some((d) => d.userId === me.id && d.targetId === j.id)); if (req.query.type) list = list.filter((j) => j.type === req.query.type);
  res.json(list.sort((a, b) => b.createdAt - a.createdAt).map((j) => ({ ...j, poster: card(byId('users', j.postedBy)), applied: mine.has(j.id), applicants: me.id === j.postedBy || hasRole(me, 'admin') ? db.applications.filter((a) => a.jobId === j.id).length : undefined, ...(['student', 'alumni'].includes(me.role) && me.id !== j.postedBy ? jobFit(me, j) : {}) })));
});
router.post('/jobs', role('alumni', 'admin'), (req, res) => {
  const b = req.body || {}; const title = str(b.title, 100);
  if (title.length < 4) return bad(res, 422, 'Add a job title.');
  const mod = moderate(`${title} ${str(b.description, 800)}`); if (mod.blocked) return bad(res, 422, mod.reason);
  const j = { id: nid('j'), instId: req.user.instId, title, type: ['internship', 'full-time', 'referral', 'executive', 'consulting', 'live-project'].includes(b.type) ? b.type : 'full-time', company: str(b.company, 60) || req.user.company || 'Confidential', city: str(b.city, 40) || 'Remote', skills: arr(b.skills, 8), postedBy: req.user.id, referral: !!b.referral, createdAt: Date.now(), description: str(b.description, 800), tpLinked: false };
  db.jobs.push(j); if (req.user.role === 'alumni') req.user.points += 20; save(); res.status(201).json(j);
});
router.post('/jobs/:id/apply', role('student', 'alumni'), (req, res) => {
  const j = byId('jobs', req.params.id); if (!j || j.instId !== req.user.instId) return bad(res, 404, 'Job not found.');
  if (j.postedBy === req.user.id) return bad(res, 409, 'This is your own opening.');
  if (db.applications.some((a) => a.jobId === j.id && a.userId === req.user.id)) return bad(res, 409, 'You already applied.');
  notify(j.postedBy, 'opportunity', `${req.user.name} applied for ${j.title}`, str(req.body?.note, 200), '/app/jobs');
  db.applications.push({ id: nid('ap'), instId: j.instId, jobId: j.id, userId: req.user.id, status: 'applied', note: str(req.body?.note, 400), at: Date.now() }); save(); res.status(201).json({ ok: true });
});
router.get('/applications', (req, res) => {
  const me = req.user; let list = db.applications.filter(same(req));
  list = list.filter((a) => a.userId === me.id || hasRole(me, 'admin') || byId('jobs', a.jobId)?.postedBy === me.id);
  res.json(list.map((a) => ({ ...a, job: byId('jobs', a.jobId), user: card(byId('users', a.userId)) })));
});
router.patch('/applications/:id', role('alumni', 'admin'), (req, res) => {
  const a = byId('applications', req.params.id); const j = a && byId('jobs', a.jobId);
  if (!a || a.instId !== req.user.instId || !j || (!hasRole(req.user, 'admin') && j.postedBy !== req.user.id)) return bad(res, 404, 'Not found.');
  if (['applied', 'referred', 'interview', 'offer', 'rejected'].includes(req.body?.status)) { a.status = req.body.status; notify(a.userId, 'opportunity', `Your application is now: ${a.status}`, j.title, '/app/jobs'); } save(); res.json(a);
});

// ================= EVENTS =================
router.get('/events', (req, res) => {
  const me = req.user.id;
  res.json(db.events.filter(same(req)).sort((a, b) => a.start - b.start).map((e) => ({ ...e, going: db.rsvps.filter((r) => r.eventId === e.id).length, rsvp: db.rsvps.some((r) => r.eventId === e.id && r.userId === me), host: card(byId('users', e.host)) })));
});
router.post('/events', role('admin', 'alumni', 'faculty'), (req, res) => {
  const b = req.body || {}; const title = str(b.title, 120); const start = Number(b.start);
  if (title.length < 4 || !(start > Date.now())) return bad(res, 422, 'Give the event a title and a future date.');
  const e = { id: nid('e'), instId: req.user.instId, title, kind: ['webinar', 'reunion', 'meetup', 'mock', 'pitch', 'lecture'].includes(b.kind) ? b.kind : 'webinar', start, city: str(b.city, 40) || 'Online', host: req.user.id, capacity: num(b.capacity, 5, 5000, 100), description: str(b.description, 500), link: httpUrl(b.link), recording: false };
  db.events.push(e); save(); res.status(201).json(e);
});
router.post('/events/:id/rsvp', (req, res) => {
  const e = byId('events', req.params.id); if (!e || e.instId !== req.user.instId) return bad(res, 404, 'Event not found.');
  const i = db.rsvps.findIndex((r) => r.eventId === e.id && r.userId === req.user.id);
  if (e.start < Date.now() - 3 * 3600000) return bad(res, 409, 'This event is over.');
  if (i >= 0 && db.rsvps[i].attended) return bad(res, 409, 'You are already checked in.');
  if (i >= 0) db.rsvps.splice(i, 1);
  else { if (db.rsvps.filter((r) => r.eventId === e.id).length >= e.capacity) return bad(res, 409, 'This event is full.'); db.rsvps.push({ eventId: e.id, userId: req.user.id, at: Date.now() }); if (req.user.role === 'alumni') req.user.points += 5; }
  save(); res.json({ rsvp: i < 0, going: db.rsvps.filter((r) => r.eventId === e.id).length });
});

// ================= PROJECT SHOWCASE =================
const FLOW = ['draft', 'guide approved', 'college verified', 'published'];
const projOut = (p, me) => ({ ...p, owner: card(byId('users', p.ownerId)), guide: card(byId('users', p.guideId)), team: p.team.map((t) => card(byId('users', t))).filter(Boolean), endorsements: p.endorsements.map((e) => ({ ...e, alumni: card(byId('users', e.alumniId)) })), comments: p.comments.map((c) => ({ ...c, author: card(byId('users', c.authorId)) })), canAdvance: (me.role === 'faculty' && p.status === 'draft' && p.guideId === me.id) || (hasRole(me, 'admin') && ['guide approved', 'college verified'].includes(p.status)) });
router.get('/projects', (req, res) => {
  const me = req.user; let list = db.projects.filter(same(req));
  if (me.role === 'alumni') list = list.filter((p) => p.status === 'published');
  else if (me.role === 'student') list = list.filter((p) => p.status === 'published' || p.ownerId === me.id || p.team.includes(me.id));
  else if (me.role === 'faculty') list = list.filter((p) => p.status === 'published' || p.guideId === me.id);
  if (req.query.status) list = list.filter((p) => p.status === req.query.status);
  res.json(list.sort((a, b) => b.createdAt - a.createdAt).map((p) => projOut(p, me)));
});
router.post('/projects', role('student'), (req, res) => {
  const b = req.body || {}; const title = str(b.title, 100); const abs = str(b.abstract, 800);
  const g = byId('users', b.guideId) || db.users.find((u) => u.instId === req.user.instId && u.role === 'faculty' && u.branch === req.user.branch) || db.users.find((u) => u.instId === req.user.instId && u.role === 'faculty');
  if (title.length < 4 || abs.length < 30) return bad(res, 422, 'Add a title and an abstract of at least 30 characters.');
  if (!g) return bad(res, 422, 'No faculty guide is available.');
  const p = { id: nid('p'), instId: req.user.instId, title, abstract: abs, stack: arr(b.stack, 8), ownerId: req.user.id, team: [req.user.id], guideId: g.id, status: 'draft', badge: null, endorsements: [], comments: [], seeking: ['Mentor', 'Internship', 'Funding', 'Incubation'].includes(b.seeking) ? b.seeking : 'Mentor', pledged: 0, createdAt: Date.now() };
  db.projects.push(p); save(); res.status(201).json(projOut(p, req.user));
});
router.post('/projects/:id/advance', role('faculty', 'admin'), (req, res) => {
  const p = byId('projects', req.params.id); if (!p || p.instId !== req.user.instId) return bad(res, 404, 'Project not found.');
  const ok = (req.user.role === 'faculty' && p.status === 'draft' && p.guideId === req.user.id) || (hasRole(req.user, 'admin') && ['guide approved', 'college verified'].includes(p.status));
  if (!ok) return bad(res, 403, 'You cannot advance this project right now.');
  p.status = FLOW[FLOW.indexOf(p.status) + 1]; if (p.status === 'published') p.badge = `${inst(req).short.slice(0, 3).toUpperCase()}-PRJ-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
  audit(req, 'project.advance', p.id); save(); res.json(projOut(p, req.user));
});
router.post('/projects/:id/endorse', role('alumni'), (req, res) => {
  const p = byId('projects', req.params.id); const skill = str(req.body?.skill, 40);
  if (!p || p.instId !== req.user.instId || p.status !== 'published' || !skill) return bad(res, 422, 'Pick a skill to endorse.');
  if (p.endorsements.some((e) => e.alumniId === req.user.id && e.skill === skill)) return bad(res, 409, 'You already endorsed this skill.');
  p.endorsements.push({ alumniId: req.user.id, skill, at: Date.now() }); req.user.points += 8; save(); res.json(projOut(p, req.user));
});
router.post('/projects/:id/comments', (req, res) => {
  const p = byId('projects', req.params.id); const body = str(req.body?.body, 400);
  if (!p || p.instId !== req.user.instId || body.length < 2) return bad(res, 422, 'Write a comment.');
  const mod = moderate(body); if (mod.blocked) return bad(res, 422, mod.reason);
  p.comments.push({ id: nid('pc'), authorId: req.user.id, body, at: Date.now() }); save(); res.json(projOut(p, req.user));
});
router.post('/projects/:id/pledge', role('alumni'), (req, res) => {
  const p = byId('projects', req.params.id); const amount = num(req.body?.amount, 100, 10000000, 0);
  if (!p || p.instId !== req.user.instId || p.status !== 'published' || !amount) return bad(res, 422, 'Enter a pledge amount of at least INR 100.');
  p.pledged = (p.pledged || 0) + amount; db.pledges.push({ id: nid('pl'), instId: p.instId, projectId: p.id, alumniId: req.user.id, amount, at: Date.now(), released: 0 }); req.user.points += Math.round(amount / 1000); save(); res.json(projOut(p, req.user));
});

// ================= FACULTY-INDUSTRY CONNECT =================
router.get('/faculty-requests', (req, res) => {
  const me = req.user;
  res.json(db.facultyRequests.filter(same(req)).sort((a, b) => b.createdAt - a.createdAt).map((f) => ({
    ...f, faculty: card(byId('users', f.facultyId)), responses: f.responses.map((r) => ({ ...r, alumni: card(byId('users', r.alumniId)) })), responded: f.responses.some((r) => r.alumniId === me.id),
    matches: me.role === 'faculty' && f.facultyId === me.id ? db.users.filter((u) => u.instId === me.instId && u.role === 'alumni' && u.verified && (u.skills.some((s) => f.skills.includes(s)) || u.branch === f.branch)).slice(0, 4).map(card) : undefined,
  })));
});
router.post('/faculty-requests', role('faculty'), (req, res) => {
  const b = req.body || {}; const title = str(b.title, 120);
  if (title.length < 6) return bad(res, 422, 'Describe what you need in a few words.');
  const f = { id: nid('f'), instId: req.user.instId, title, kind: ['lecture', 'curriculum', 'project', 'immersion', 'research', 'skill-module'].includes(b.kind) ? b.kind : 'lecture', facultyId: req.user.id, branch: req.user.branch, description: str(b.description, 600) || `${req.user.name} is looking for alumni support.`, skills: arr(b.skills, 6), status: 'open', responses: [], createdAt: Date.now() };
  db.facultyRequests.push(f); save(); res.status(201).json(f);
});
router.post('/faculty-requests/:id/respond', role('alumni'), (req, res) => {
  const f = byId('facultyRequests', req.params.id); const note = str(req.body?.note, 400);
  if (!f || f.instId !== req.user.instId) return bad(res, 404, 'Request not found.');
  if (f.responses.some((r) => r.alumniId === req.user.id)) return bad(res, 409, 'You already responded.');
  f.responses.push({ alumniId: req.user.id, note: note || 'Happy to help.', at: Date.now() }); req.user.points += 15;
  db.messages.push({ id: nid('c'), instId: f.instId, from: req.user.id, to: f.facultyId, body: `Responding to "${f.title}": ${note || 'Happy to help.'}`, at: Date.now(), read: false }); save(); res.json(f);
});
router.patch('/faculty-requests/:id', role('faculty'), (req, res) => {
  const f = byId('facultyRequests', req.params.id); if (!f || f.facultyId !== req.user.id) return bad(res, 404, 'Not found.');
  if (['open', 'closed'].includes(req.body?.status)) f.status = req.body.status; save(); res.json(f);
});

// ================= ROADMAP & PATHWAYS =================
router.get('/roadmap', (req, res) => {
  const me = req.user; const cluster = CLUSTER_LABELS[req.query.cluster] ? req.query.cluster : (me.cluster || 'swe');
  const pool = mentorPool(me);
  const prog = db.progress.filter((p) => p.userId === me.id && p.cluster === cluster).map((p) => p.step);
  const r = roadmapFor(me, cluster, pool, ROADMAP[cluster], prog);
  res.json({ cluster, label: CLUSTER_LABELS[cluster], clusters: CLUSTER_LABELS, ...r, steps: r.steps.map((s) => ({ ...s, alumni: s.alumni.map(card) })) });
});
router.post('/roadmap/progress', role('student'), (req, res) => {
  const cluster = req.body?.cluster; const step = str(req.body?.step, 20); const done = !!req.body?.done;
  if (!ROADMAP[cluster]) return bad(res, 422, 'Unknown path.');
  const i = db.progress.findIndex((p) => p.userId === req.user.id && p.cluster === cluster && p.step === step);
  if (done && i < 0) db.progress.push({ userId: req.user.id, cluster, step, at: Date.now() }); if (!done && i >= 0) db.progress.splice(i, 1);
  if (done) req.user.streak = (req.user.streak || 0) + 1; save(); res.json({ ok: true });
});
router.get('/pathways', (req, res) => {
  const branch = str(req.query.branch, 20);
  res.json(pathwayData(db.users.filter((u) => u.instId === req.user.instId && u.role === 'alumni' && u.verified && (!branch || u.branch === branch)), branch));
});

// ================= IMPACT, LEADERBOARD, ANNOUNCEMENTS =================
router.get('/impact', (req, res) => {
  const iid = req.user.instId; const alumni = db.users.filter((u) => u.instId === iid && u.role === 'alumni' && u.verified);
  res.json({ ...impactFor(iid), mentorOfTheYear: [...alumni].sort((a, b) => b.points - a.points).slice(0, 5).map((a) => ({ ...card(a), points: a.points, badges: badgesFor(a) })), thanks: db.thanks.filter(same(req)).slice(-6).reverse().map((t) => ({ ...t, alumni: card(byId('users', t.alumniId)), from: card(byId('users', t.fromId)) })), achievements: alumni.filter((a) => a.mentored > 8).slice(0, 6).map((a) => ({ ...card(a), mentored: a.mentored, note: `${a.name} has guided ${a.mentored} students` })) });
});
router.get('/leaderboard', (req, res) => {
  const iid = req.user.instId; const alumni = db.users.filter((u) => u.instId === iid && u.role === 'alumni' && u.verified); const by = {};
  alumni.forEach((a) => { const d = by[a.branch] ||= { branch: a.branch, points: 0, alumni: 0, mentored: 0 }; d.points += a.points; d.alumni++; d.mentored += a.mentored; });
  res.json({ departments: Object.values(by).sort((a, b) => b.points - a.points), alumni: [...alumni].sort((a, b) => b.points - a.points).slice(0, 8).map((a) => ({ ...card(a), points: a.points, badges: badgesFor(a) })) });
});

blogRoutes(router, { role, same, card, byId, audit });
exportAdminRoutes(router, { role, audit, inst });

// ================= RESUMES & PEOPLE =================
router.put('/me/resume', (req, res) => {
  const name = str(req.body?.name, 80).split(/[\\/]/).pop().replace(/[^\w .()-]/g, '_').replace(/^\.+/, '') || 'resume.pdf'; const data = String(req.body?.data || '').replace(/^data:application\/pdf;base64,/, '');
  if (!/^[A-Za-z0-9+/=]+$/.test(data)) return bad(res, 422, 'Upload a PDF file.');
  if (!data.startsWith('JVBERi')) return bad(res, 422, 'Only PDF resumes are accepted.'); // "%PDF" in base64
  const size = Math.floor(data.length * 3 / 4); if (size > 400 * 1024) return bad(res, 413, 'Please keep the resume under 400 KB.');
  (db.resumes ||= {})[req.user.id] = data; req.user.resume = { name: name.toLowerCase().endsWith('.pdf') ? name : `${name}.pdf`, size, at: Date.now() };
  save(); res.json({ resume: req.user.resume });
});
router.delete('/me/resume', (req, res) => { if (db.resumes) delete db.resumes[req.user.id]; delete req.user.resume; save(); res.json({ ok: true }); });
router.get('/resume/:id', (req, res) => {
  const u = byId('users', req.params.id);
  if (!u || u.instId !== req.user.instId || !u.resume || !db.resumes?.[u.id]) return bad(res, 404, 'No resume uploaded.');
  if (!canSee(req.user, u)) return bad(res, 404, 'No resume uploaded.');
  if (u.id !== req.user.id && !hasRole(req.user, 'alumni', 'faculty', 'admin')) return bad(res, 403, 'Resumes are visible to alumni and faculty.');
  res.json({ name: u.resume.name, data: db.resumes[u.id] });
});
router.get('/people/:id', role('alumni', 'faculty', 'admin'), (req, res) => {
  const u = byId('users', req.params.id);
  if (!u || u.instId !== req.user.instId) return bad(res, 404, 'Profile not found.');
  const p = publicUser(u, req.user);
  res.json({ ...p, goal: u.goal, year: u.year, interests: u.interests, cluster_label: CLUSTER_LABELS[u.cluster] });
});

// ================= DASHBOARDS =================
router.get('/dashboard', (req, res) => {
  const me = req.user; const iid = me.instId; const now = Date.now();
  if (!me.verified) return res.json({ role: me.role, pending: true, emailVerified: !!me.emailVerified, mail: mailReady() });
  const out = { role: me.role, intros: db.intros.filter((x) => x.toId === me.id && x.status === 'pending').length, announcements: db.announcements.filter(same(req)).filter((a) => seesAnn(a, me)).map(({ seen, ...a }) => a).sort((a, b) => b.at - a.at).slice(0, 3), upcoming: db.events.filter((e) => e.instId === iid && e.start > now).sort((a, b) => a.start - b.start).slice(0, 4).map((e) => ({ id: e.id, title: e.title, start: e.start, kind: e.kind, city: e.city, rsvp: db.rsvps.some((r) => r.eventId === e.id && r.userId === me.id) })), unread: db.messages.filter((m) => m.to === me.id && !m.read).length };
  if (me.role === 'student') {
    const pool = mentorPool(me);
    const cl = me.cluster || 'swe'; const done = db.progress.filter((p) => p.userId === me.id && p.cluster === cl).length;
    out.recommended = rankMentors(me, pool, 5).map((r) => ({ ...card(r.user), score: r.score, reasons: r.reasons, hoursLeft: Math.max(0, r.user.hoursPerMonth - r.user.hoursUsed) }));
    out.mine = db.mentorships.filter((m) => m.studentId === me.id).sort((a, b) => b.createdAt - a.createdAt).slice(0, 5).map((m) => ({ ...m, alumni: card(byId('users', m.alumniId)) }));
    out.roadmap = { label: CLUSTER_LABELS[cl], total: ROADMAP[cl].length, done };
    out.jobs = db.jobs.filter(same(req)).slice(0, 3).map((j) => ({ ...j, poster: card(byId('users', j.postedBy)) }));
    out.questions = db.questions.filter(same(req)).sort((a, b) => b.votes - a.votes).slice(0, 3).map((q) => ({ id: q.id, title: q.title, topic: q.topic, answers: q.answers.length }));
    out.profile = { complete: me.profileComplete, streak: me.streak };
  } else if (me.role === 'alumni') {
    out.requests = db.mentorships.filter((m) => m.alumniId === me.id && m.status === 'pending').map((m) => ({ ...m, student: card(byId('users', m.studentId)) }));
    out.active = db.mentorships.filter((m) => m.alumniId === me.id && m.status === 'accepted').length;
    out.capacity = { limit: me.hoursPerMonth, used: me.hoursUsed };
    out.batchmates = db.users.filter((u) => u.instId === iid && u.role === 'alumni' && u.id !== me.id && u.batch === me.batch).slice(0, 5).map(card);
    out.toAnswer = db.questions.filter(same(req)).filter((q) => !q.answers.length).slice(0, 4).map((q) => ({ id: q.id, title: q.title, topic: q.topic }));
    out.points = me.points; out.badges = badgesFor(me); out.rating = me.rating; out.facultyAsks = db.facultyRequests.filter((f) => f.instId === iid && f.status === 'open' && !f.responses.some((r) => r.alumniId === me.id)).slice(0, 3).map((f) => ({ id: f.id, title: f.title, faculty: card(byId('users', f.facultyId)) }));
    out.projects = db.projects.filter((p) => p.instId === iid && p.status === 'published').slice(0, 3).map((p) => ({ id: p.id, title: p.title, stack: p.stack }));
    out.thanks = db.thanks.filter((t) => t.alumniId === me.id).slice(-3).reverse().map((t) => ({ ...t, from: card(byId('users', t.fromId)) }));
  } else if (me.role === 'faculty') {
    out.requests = db.facultyRequests.filter((f) => f.facultyId === me.id).map((f) => ({ id: f.id, title: f.title, kind: f.kind, status: f.status, responses: f.responses.length }));
    out.projectsToApprove = db.projects.filter((p) => p.guideId === me.id && p.status === 'draft').map((p) => ({ id: p.id, title: p.title, owner: card(byId('users', p.ownerId)) }));
    out.guiding = db.projects.filter((p) => p.guideId === me.id).length;
    out.industry = db.users.filter((u) => u.instId === iid && u.role === 'alumni' && u.verified && (u.branch === me.branch || u.skills.some((s) => (me.skills || []).includes(s)))).slice(0, 6).map(card);
  } else {
    const users = db.users.filter((u) => u.instId === iid);
    out.kpis = { alumni: users.filter((u) => u.role === 'alumni' && u.verified).length, students: users.filter((u) => u.role === 'student' && u.verified).length, faculty: users.filter((u) => u.role === 'faculty' && u.verified).length, pending: users.filter((u) => !u.verified && !u.invited).length, openReports: db.reports.filter((r) => r.instId === iid && r.status === 'open').length };
    out.impact = impactFor(iid);
  }
  res.json(out);
});

// ================= ADMIN =================
router.get('/admin/analytics', role('admin'), (req, res) => {
  const iid = req.user.instId; const now = Date.now(); const users = db.users.filter((u) => u.instId === iid); const alumni = users.filter((u) => u.role === 'alumni');
  const months = Array.from({ length: 6 }, (_, k) => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); d.setMonth(d.getMonth() - (5 - k)); return d; });
  const bucket = (ts) => months.findIndex((m, k) => ts >= m.getTime() && ts < (months[k + 1]?.getTime() ?? Infinity));
  const series = months.map((m) => ({ month: m.toLocaleString('en', { month: 'short' }), mentoring: 0, questions: 0, rsvps: 0 }));
  db.mentorships.filter((m) => m.instId === iid).forEach((m) => { const b = bucket(m.createdAt); if (b >= 0) series[b].mentoring++; });
  db.questions.filter((q) => q.instId === iid).forEach((q) => { const b = bucket(q.createdAt); if (b >= 0) series[b].questions++; });
  db.rsvps.filter((r) => db.events.find((e) => e.id === r.eventId)?.instId === iid).forEach((r) => { const b = bucket(r.at); if (b >= 0) series[b].rsvps++; });
  const depts = {}; BRANCHES.forEach((b) => { depts[b] = { branch: b, alumni: 0, active: 0, mentored: 0, students: 0 }; });
  users.forEach((u) => { const d = depts[u.branch]; if (!d) return; if (u.role === 'alumni') { d.alumni++; d.mentored += u.mentored; if (now - u.lastActive < 90 * DAY) d.active++; } if (u.role === 'student') d.students++; });
  const demand = {}; db.jobs.filter((j) => j.instId === iid).forEach((j) => j.skills.forEach((s) => { demand[s] = (demand[s] || 0) + 1; }));
  alumni.forEach((a) => a.skills.forEach((s) => { demand[s] = (demand[s] || 0) + 0.5; }));
  const have = {}; users.filter((u) => u.role === 'student').forEach((s) => [...(s.skills || []), ...(s.interests || [])].forEach((k) => { have[k] = (have[k] || 0) + 1; }));
  const gap = Object.entries(demand).map(([skill, d]) => ({ skill, demand: d, students: have[skill] || 0, gap: d * 3 - (have[skill] || 0) })).sort((a, b) => b.gap - a.gap).slice(0, 8);
  const churn = alumni.filter((a) => a.verified && now - a.lastActive > 14 * DAY).sort((a, b) => a.lastActive - b.lastActive).slice(0, 8).map((a) => ({ ...card(a), daysInactive: Math.floor((now - a.lastActive) / DAY), risk: Math.min(99, Math.round(40 + (now - a.lastActive) / DAY * 1.5)) }));
  const ms = db.mentorships.filter((m) => m.instId === iid);
  res.json({ series, departments: Object.values(depts), skillGap: gap, churn, funnel: { requests: ms.length, accepted: ms.filter((m) => ['accepted', 'completed'].includes(m.status)).length, completed: ms.filter((m) => m.status === 'completed').length }, verifiedRate: alumni.length ? Math.round(alumni.filter((a) => a.verified).length / alumni.length * 100) : 0, impact: impactFor(iid), engagementScore: Math.min(100, Math.round(alumni.filter((a) => now - a.lastActive < 60 * DAY).length / Math.max(1, alumni.length) * 100)) });
});
router.get('/admin/reports', role('admin'), (req, res) => res.json(db.reports.filter(same(req)).map((r) => ({ ...r, target: card(byId('users', r.targetId)), by: card(byId('users', r.by)) }))));
router.post('/admin/reports/:id/resolve', role('admin'), (req, res) => { const r = byId('reports', req.params.id); if (!r || r.instId !== req.user.instId) return bad(res, 404, 'Not found.'); r.status = 'resolved'; audit(req, 'report.resolve', r.id); save(); res.json(r); });
router.get('/admin/report.csv', role('admin'), (req, res) => {
  const iid = req.user.instId; const type = ['naac', 'nba', 'nirf'].includes(req.query.type) ? req.query.type : 'naac'; const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const imp = impactFor(iid); const rows = [['Metric', 'Value', `Framework: ${type.toUpperCase()}`], ['Verified alumni on platform', imp.alumniOnPlatform], ['Students mentored', imp.studentsMentored], ['Mentoring sessions', imp.mentoringSessions], ['Jobs referred/applications', imp.jobsReferred], ['Guest lectures and events', imp.lecturesDelivered], ['Projects published', imp.projectsPublished], ['Funds pledged (INR)', imp.fundsPledged], ['Countries reached', imp.countries]];
  db.users.filter((u) => u.instId === iid && u.role === 'alumni' && u.verified).forEach((a) => { if (rows.length < 60) rows.push([`Alumnus: ${a.name} (${a.batch}, ${a.branch})`, `${a.title} at ${a.company}`, a.city]); });
  res.setHeader('Content-Type', 'text/csv'); res.setHeader('Content-Disposition', `attachment; filename="${type}-alumni-report.csv"`);
  audit(req, 'report.export', type); save(); res.send(rows.map((r) => r.map(esc).join(',')).join('\n'));
});
