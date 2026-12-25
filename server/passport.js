// Alumni Passport: identity page, stamps earned on the platform, a journey timeline, and event check-in.
// Stamps are always worked out from records other people or the system created. Members cannot type them in.
import { db, save } from './store.js';
import { randomToken } from './auth.js';
import { hasRole, isBlocked, notify, track } from './core.js';

const HOUR = 3600000;
const bad = (res, code, msg) => res.status(code).json({ error: msg });
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const user = (id) => db.users.find((u) => u.id === id);
const STEP = { education: 'Education', job: 'New job', promotion: 'Promotion', switch: 'Career switch', higher: 'Higher studies', intern: 'Internship', milestone: 'Milestone' };
const EVENT = { webinar: 'Webinar', reunion: 'Reunion', meetup: 'City meetup', mock: 'Mock interviews', pitch: 'Pitch night', lecture: 'Guest lecture' };
const LEVELS = [1, 5, 10, 25, 50, 100];

export const memberCode = (u) => { if (!u.cardCode) { u.cardCode = `A1${randomToken().slice(0, 8).toUpperCase()}`; save(); } return u.cardCode; };

export function stampsFor(u) {
  const out = []; const add = (key, kind, title, detail, at) => out.push({ key, kind, title, detail, at: at || null });
  const college = db.institutions.find((i) => i.id === u.instId);
  add('member', 'member', 'Verified member', college.name, Date.parse(u.createdAt) || null);
  const now = Date.now(); const events = new Map(db.events.map((e) => [e.id, e]));
  db.rsvps.forEach((r) => { const e = r.userId === u.id && r.attended && events.get(r.eventId); if (e && e.host !== u.id) add(`event-${e.id}`, 'event', e.title, `${EVENT[e.kind] || 'Event'}, ${e.city}`, e.start); });
  // hosting counts once somebody has actually been checked in
  db.events.forEach((e) => { if (e.host === u.id && e.start < now && db.rsvps.some((r) => r.eventId === e.id && r.attended && r.userId !== u.id)) add(`host-${e.id}`, 'host', e.title, `Hosted, ${e.city}`, e.start); });
  const guided = db.mentorships.filter((m) => m.alumniId === u.id && m.status === 'completed').map((m) => m.createdAt).sort((a, b) => a - b);
  LEVELS.forEach((n) => { if (guided.length >= n) add(`mentor-${n}`, 'mentor', n === 1 ? 'First session as a mentor' : `${n} mentoring sessions`, 'Guided students', guided[n - 1]); });
  const learnt = db.mentorships.filter((m) => m.studentId === u.id && m.status === 'completed').map((m) => m.createdAt).sort((a, b) => a - b);
  if (learnt.length) add('mentee', 'mentor', 'First mentoring session', 'Learned from an alum', learnt[0]);
  db.enrolments.forEach((e) => { if (e.userId !== u.id || !e.certificate) return; const c = db.items.find((x) => x.id === e.itemId); if (c) add(`course-${c.id}`, 'course', c.title, 'Course completed', e.certificate.at); });
  db.groups.forEach((g) => { if (g.kind === 'chapter' && g.members.includes(u.id)) add(`chapter-${g.id}`, 'chapter', g.name, 'City chapter', null); });
  db.projects.forEach((p) => { if (p.status === 'published' && p.team.includes(u.id)) add(`project-${p.id}`, 'project', p.title, 'College-verified project', null); });
  return out.sort((a, b) => (b.at || 0) - (a.at || 0));
}
const journeyFor = (u) => (u.careerPath || []).map((s, i) => ({ i, year: s.year, type: s.type, label: STEP[s.type] || 'Milestone', title: s.title, org: s.org })).sort((a, b) => b.year - a.year);
const share = (u) => ({ on: false, photo: true, stamps: true, journey: true, ...(u.passport || {}) });
const identity = (u) => { const i = db.institutions.find((x) => x.id === u.instId); return { name: u.name, role: u.role, batch: u.role === 'alumni' ? u.batch : undefined, year: u.role === 'student' ? u.year : undefined, branch: u.branch === '-' ? undefined : u.branch, institution: i.name, short: i.short, colors: i.colors, logo: i.logo, glyph: i.glyph, valid: !!u.verified, avatarHue: u.avatarHue }; };

export function passportPublicRoutes(router, { limiter }) {
  // Without sharing, this confirms membership and nothing more, the same as the membership card.
  router.get('/passport/:code', limiter(30, 60000), (req, res) => {
    const u = db.users.find((x) => x.cardCode && x.cardCode === str(req.params.code, 20).toUpperCase()); if (!u) return bad(res, 404, 'No member has this passport number.');
    const s = share(u); const id = identity(u); const hid = u.hidden || [];
    if (!s.on || !u.verified) return res.json({ code: u.cardCode, shared: false, name: id.name, role: id.role, batch: id.batch, institution: id.institution, short: id.short, colors: id.colors, logo: id.logo, glyph: id.glyph, valid: id.valid });
    const out = { ...id, code: u.cardCode, shared: true, since: u.createdAt }; if (hid.includes('batch')) delete out.batch;
    if (!hid.includes('title')) out.title = u.title; if (!hid.includes('company')) out.company = u.company;
    if (s.photo) out.photo = u.photo; if (s.stamps) out.stamps = stampsFor(u).map(({ key, ...x }) => x);
    if (s.journey && !hid.includes('company') && !hid.includes('title')) out.journey = journeyFor(u).filter((x) => x.type !== 'education' || !hid.includes('education')).map(({ i, ...x }) => x);
    res.json(out);
  });
}

export function passportRoutes(router, { card, limiter }) {
  const mine = (u) => ({ ...identity(u), code: memberCode(u), title: u.title, company: u.company, photo: u.photo, since: u.createdAt, stamps: stampsFor(u), journey: journeyFor(u), share: share(u), hiddenJourney: ['company', 'title'].some((k) => (u.hidden || []).includes(k)), stepTypes: STEP });
  router.get('/me/passport', (req, res) => { if (!req.user.verified) return bad(res, 403, 'Your passport is issued once your college has verified you.'); res.json(mine(req.user)); });
  router.patch('/me/passport', (req, res) => {
    if (!req.user.verified) return bad(res, 403, 'Your passport is issued once your college has verified you.');
    const s = share(req.user); ['on', 'photo', 'stamps', 'journey'].forEach((k) => { if (typeof req.body?.[k] === 'boolean') s[k] = req.body[k]; }); req.user.passport = s; save(); res.json(s);
  });
  router.post('/me/passport/steps', limiter(30, 60000), (req, res) => {
    const b = req.body || {}; const year = Number(b.year); const title = str(b.title, 80); const max = new Date().getFullYear() + 1;
    if (!Number.isInteger(year) || year < 1950 || year > max) return bad(res, 422, `Enter a year between 1950 and ${max}.`); if (title.length < 2) return bad(res, 422, 'Say what happened, for example your role or degree.');
    const l = (req.user.careerPath ||= []); if (l.length >= 40) return bad(res, 409, 'You can keep up to 40 steps.');
    l.push({ year, type: STEP[b.type] ? b.type : 'milestone', title, org: str(b.org, 80), tag: null }); l.sort((x, y) => x.year - y.year); save(); res.status(201).json(journeyFor(req.user));
  });
  router.delete('/me/passport/steps/:i', (req, res) => { const l = req.user.careerPath || []; const i = Number(req.params.i); if (!Number.isInteger(i) || !l[i]) return bad(res, 404, 'That step is not there any more.'); l.splice(i, 1); save(); res.json(journeyFor(req.user)); });

  // ---------- event check-in (the host or the Alumni Cell) ----------
  const event = (req, res) => { const e = db.events.find((x) => x.id === req.params.id && x.instId === req.user.instId); if (!e) { bad(res, 404, 'Event not found.'); return null; } if (e.host !== req.user.id && !hasRole(req.user, 'admin')) { bad(res, 403, 'Only the host or the Alumni Cell can check people in.'); return null; } return e; };
  const list = (e) => db.rsvps.filter((r) => r.eventId === e.id).map((r) => ({ ...card(user(r.userId)), attended: !!r.attended })).filter((x) => x.id).sort((a, b) => a.name.localeCompare(b.name));
  router.get('/events/:id/attendees', (req, res) => { const e = event(req, res); if (e) res.json({ open: Date.now() > e.start - 2 * HOUR, items: list(e) }); });
  router.post('/events/:id/checkin', limiter(120, 60000), (req, res) => {
    const e = event(req, res); if (!e) return; if (Date.now() < e.start - 2 * HOUR) return bad(res, 409, 'Check-in opens two hours before the event starts.');
    const code = str(req.body?.code, 200).split('/').pop().toUpperCase(); const u = code ? db.users.find((x) => x.cardCode === code) : user(str(req.body?.userId, 40));
    if (!u || u.instId !== e.instId || !u.verified || isBlocked(u.id, req.user.id)) return bad(res, 404, 'No member of your college matches that.');
    let r = db.rsvps.find((x) => x.eventId === e.id && x.userId === u.id); const present = req.body?.present !== false;
    if (!r) { if (!code) return bad(res, 404, 'They have not signed up. Use their passport number instead.'); r = { eventId: e.id, userId: u.id, at: Date.now() }; db.rsvps.push(r); }
    if (u.id === req.user.id && e.host !== u.id && !hasRole(u, 'admin')) return bad(res, 403, 'Someone else must check you in.');
    r.attended = present; if (present && !r.stamped) { r.stamped = true; track(u, 'event.attend'); if (u.id !== req.user.id) notify(u.id, 'event', 'New passport stamp', `You attended ${e.title}.`, '/app/passport'); }
    save(); res.json({ name: u.name, attended: present, items: list(e) });
  });
}
