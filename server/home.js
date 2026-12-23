// Dashboard and network overview: profile views, to-do list, schedule, suggestions, relationship strength, activity.
import { db, save } from './store.js';
import { canSee, completion, isBlocked, nid } from './core.js';
import { similarityScore } from './ai.js';

const DAY = 86400000;
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const bad = (res, code, msg) => res.status(code).json({ error: msg });
const user = (id) => db.users.find((u) => u.id === id);
const LIVE = ['accepted', 'completed'];

// Everyone's direct connections for one college, built once per request.
export function linksFor() {
  const m = new Map(); const add = (a, b) => { if (!m.has(a)) m.set(a, new Set()); m.get(a).add(b); };
  db.intros.forEach((i) => { if (LIVE.includes(i.status)) { add(i.fromId, i.toId); add(i.toId, i.fromId); } });
  db.mentorships.forEach((x) => { if (LIVE.includes(x.status)) { add(x.studentId, x.alumniId); add(x.alumniId, x.studentId); } });
  return m;
}
// Strength describes a relationship between two people. It is not a score of either person.
export function strength(me, id, links, talked) {
  if (links.get(me.id)?.has(id)) return talked.has(id) ? 'strong' : 'good';
  return talked.has(id) ? 'good' : 'weak';
}

const talkedTo = (me) => { const c = {}; db.messages.forEach((m) => { const o = m.from === me.id ? m.to : m.to === me.id ? m.from : null; if (o) (c[o] ||= new Set()).add(m.from); }); return new Set(Object.keys(c).filter((k) => c[k].size === 2)); };
export function ties(me) { const links = linksFor(); const talked = talkedTo(me); const mine = links.get(me.id) || new Set(); return (u) => ({ favourite: (me.favourites || []).includes(u.id), connected: mine.has(u.id), sameCollege: u.instId === me.instId, mutuals: [...(links.get(u.id) || [])].filter((x) => x !== me.id && mine.has(x)).length, strength: strength(me, u.id, links, talked) }); }
export function homeRoutes(router, { card }) {
  const decorate = (me, list) => { const t = ties(me); return list.map((u) => ({ ...card(u), ...t(u) })); };
  const network = (me) => [...(linksFor().get(me.id) || [])].map(user).filter((u) => u && canSee(me, u));
  const since = (me, id) => Math.max(0, ...db.intros.filter((i) => LIVE.includes(i.status) && [i.fromId, i.toId].includes(me.id) && [i.fromId, i.toId].includes(id)).map((i) => i.respondedAt || i.createdAt), ...db.mentorships.filter((m) => LIVE.includes(m.status) && [m.studentId, m.alumniId].includes(me.id) && [m.studentId, m.alumniId].includes(id)).map((m) => m.createdAt));

  router.get('/home', (req, res) => {
    const me = req.user; const now = Date.now(); const seen = db.activity.filter((a) => a.kind === 'profile.view' && a.meta?.id === me.id);
    const week = seen.filter((a) => a.at > now - 7 * DAY).length; const before = seen.filter((a) => a.at <= now - 7 * DAY && a.at > now - 14 * DAY).length;
    const incoming = db.intros.filter((i) => i.toId === me.id && i.status === 'pending').sort((a, b) => b.createdAt - a.createdAt);
    const people = decorate(me, incoming.map((i) => user(i.fromId)).filter(Boolean)); const requests = incoming.map((i) => ({ id: i.id, message: i.message, kind: i.kind, person: people.find((p) => p.id === i.fromId) })).filter((r) => r.person).slice(0, 5);
    const schedule = [
      ...db.slots.filter((s) => s.start > now && s.bookedBy && (s.alumniId === me.id || s.bookedBy === me.id)).map((s) => { const o = user(s.alumniId === me.id ? s.bookedBy : s.alumniId); return { id: s.id, title: `Call with ${o?.name || 'a member'}`, start: s.start, people: [card(o)].filter(Boolean), more: 0, link: '/app/mentors' }; }),
      ...db.events.filter((e) => e.instId === me.instId && e.start > now && db.rsvps.some((r) => r.eventId === e.id && r.userId === me.id)).map((e) => { const who = db.rsvps.filter((r) => r.eventId === e.id && r.userId !== me.id).map((r) => user(r.userId)).filter((u) => u && canSee(me, u)); return { id: e.id, title: e.title, start: e.start, people: who.slice(0, 3).map(card), more: Math.max(0, who.length - 3), link: '/app/events' }; }),
      ...db.todos.filter((t) => t.userId === me.id && !t.done && t.due > now).map((t) => ({ id: t.id, title: t.title, start: t.due, people: [card(user(t.personId))].filter(Boolean), more: 0, link: '/app' })),
    ].sort((a, b) => a.start - b.start).slice(0, 5);
    // suggested to-dos come from what is really open, never invented
    const off = new Set(db.dismissed.filter((d) => d.userId === me.id && d.kind === 'todo').map((d) => d.targetId)); const sug = []; const push = (key, title, note, personId, action, link) => { if (!off.has(key)) sug.push({ id: key, suggested: true, title, note, person: personId ? card(user(personId)) : null, action, link }); };
    if (me.role === 'alumni') db.mentorships.filter((m) => m.alumniId === me.id && m.status === 'pending').slice(0, 2).forEach((m) => push(`m-${m.id}`, 'Answer a mentoring request', user(m.studentId)?.name || '', m.studentId, 'Open request', '/app/mentors'));
    const last = {}; db.messages.forEach((m) => { const o = m.from === me.id ? m.to : m.to === me.id ? m.from : null; if (o && (!last[o] || m.at > last[o].at)) last[o] = m; });
    Object.entries(last).filter(([o, m]) => m.from === o && user(o) && !isBlocked(me.id, o)).slice(0, 2).forEach(([o, m]) => push(`r-${m.id}`, 'Reply', user(o).name, o, 'Send message', `/app/messages/${o}`));
    db.intros.filter((i) => i.status === 'accepted' && [i.fromId, i.toId].includes(me.id)).map((i) => [i, i.fromId === me.id ? i.toId : i.fromId]).filter(([, o]) => !last[o] && canSee(me, user(o))).slice(0, 2).forEach(([i, o]) => push(`f-${i.id}`, 'Follow up', user(o).name, o, 'Send message', `/app/messages/${o}`));
    if (completion(me).percent < 80) push(`p-${completion(me).missing.length}`, 'Finish your profile', completion(me).missing[0], me.id, 'Edit profile', '/app/me');
    const ev = db.events.filter((e) => e.instId === me.instId && e.start > now && !db.rsvps.some((r) => r.eventId === e.id && r.userId === me.id)).sort((a, b) => a.start - b.start)[0]; if (ev) push(`e-${ev.id}`, 'Decide on an event', ev.title, null, 'See event', '/app/events');
    const own = db.todos.filter((t) => t.userId === me.id && !t.done).sort((a, b) => (a.due || 9e15) - (b.due || 9e15)).map((t) => ({ id: t.id, title: t.title, due: t.due, person: t.personId ? card(user(t.personId)) || null : null }));
    const next = schedule[0] && schedule[0].start - now < 3600000 ? { title: schedule[0].title, start: schedule[0].start } : null;
    res.json({ views: { week, before, total: me.views || 0, change: before ? Math.round(((week - before) / before) * 100) : null }, requests, requestCount: incoming.length, schedule, next, todos: [...own, ...sug.slice(0, Math.max(0, 5 - own.length))], completion: completion(me) });
  });

  router.get('/suggestions', (req, res) => {
    const me = req.user; const tab = ['recent', 'viewed'].includes(req.query.tab) ? req.query.tab : 'match'; const gone = new Set(db.dismissed.filter((d) => d.userId === me.id && d.kind === 'member').map((d) => d.targetId));
    let list;
    if (tab === 'viewed') { const ids = []; for (let i = db.activity.length - 1; i >= 0 && ids.length < 24; i--) { const a = db.activity[i]; if (a.userId === me.id && a.kind === 'profile.view' && a.meta?.id && !ids.includes(a.meta.id)) ids.push(a.meta.id); } list = ids.map(user).filter((u) => canSee(me, u)); }
    else {
      const mine = linksFor().get(me.id) || new Set(); const pool = db.users.filter((u) => u.id !== me.id && u.instId === me.instId && u.role !== 'admin' && u.verified && !mine.has(u.id) && canSee(me, u));
      if (tab === 'recent') list = pool.sort((a, b) => (+new Date(b.createdAt || 0)) - (+new Date(a.createdAt || 0)));
      else { const wants = me.role === 'student' ? ['alumni'] : me.role === 'faculty' ? ['alumni', 'faculty'] : ['alumni', 'faculty', 'student']; list = pool.filter((u) => wants.includes(u.role)).map((u) => [similarityScore(me, u).score, u]).sort((a, b) => b[0] - a[0]).map(([, u]) => u); }
    }
    res.json(decorate(me, list.filter((u) => u && !gone.has(u.id)).slice(0, 8)));
  });

  router.get('/network/mine', (req, res) => {
    const me = req.user; const all = network(me); const fresh = all.filter((u) => since(me, u.id) > Date.now() - 30 * DAY); const fav = (me.favourites || []).map(user).filter((u) => canSee(me, u)); const groups = db.groups.filter((g) => g.instId === me.instId && g.members.includes(me.id)).length;
    const list = req.query.list === 'new' ? fresh : req.query.list === 'favourites' ? fav : all; const ids = new Set(all.map((u) => u.id)); const near = db.users.filter((u) => u.instId === me.instId && u.id !== me.id && u.role !== 'admin' && canSee(me, u)); const act = [];
    const say = (u, at, text, hello, link) => { if (u && u.id !== me.id && canSee(me, u)) act.push({ person: card(u), at, text, hello, link, close: ids.has(u.id) }); };
    db.posts.filter((p) => p.instId === me.instId).forEach((p) => say(user(p.authorId), p.createdAt || p.at || 0, `Published "${p.title}"`, 'I enjoyed your article.', '/app/insights'));
    const T = { startup: 'Is building', course: 'Started a course:', business: 'Listed a business:', challenge: 'Posted a challenge:', resource: 'Shared', requirement: 'Is looking for help:' }; db.items.filter((x) => x.instId === me.instId && T[x.type] && x.checked !== false).forEach((x) => say(user(x.ownerId), x.createdAt, `${T[x.type]} ${x.title}`, `I saw "${x.title}" and wanted to say hello.`, `/app/hub/${x.type}/${x.id}`));
    near.forEach((u) => { const e = (u.careerPath || []).filter((x) => ['job', 'promotion', 'switch'].includes(x.type)).sort((a, b) => b.year - a.year)[0]; if (e && e.year >= new Date().getFullYear() && !(u.hidden || []).includes('company')) say(u, 0, `Started as ${e.title}${e.org ? ` at ${e.org}` : ''} this year`, 'Congratulations on your new role!'); });
    act.sort((a, b) => b.close - a.close || b.at - a.at); const one = new Set();
    res.json({ counts: { all: all.length, new: fresh.length, favourites: fav.length, groups }, items: decorate(me, list.sort((a, b) => a.name.localeCompare(b.name))), activity: act.filter((a) => !one.has(a.person.id) && one.add(a.person.id)).slice(0, 4) });
  });
  router.post('/favourites', (req, res) => { const id = str(req.body?.id, 40); const u = user(id); if (!u || u.id === req.user.id || !canSee(req.user, u)) return bad(res, 404, 'Member not found.'); const f = (req.user.favourites ||= []); const i = f.indexOf(id); if (i >= 0) f.splice(i, 1); else if (f.length >= 300) return bad(res, 422, 'You can keep up to 300 favourites.'); else f.push(id); save(); res.json({ favourite: i < 0 }); });

  router.post('/todos', (req, res) => {
    const title = str(req.body?.title, 100); if (!title) return bad(res, 422, 'Write what you need to do.'); if (db.todos.filter((t) => t.userId === req.user.id && !t.done).length >= 50) return bad(res, 422, 'Finish some of your to-dos first.');
    const due = Number(req.body?.due) || null; const p = req.body?.personId ? user(str(req.body.personId, 40)) : null; if (p && !canSee(req.user, p)) return bad(res, 404, 'Member not found.');
    const t = { id: nid('td'), userId: req.user.id, title, due, personId: p?.id || null, done: false, at: Date.now() }; db.todos.push(t); save(); res.status(201).json(t);
  });
  router.patch('/todos/:id', (req, res) => { const id = req.params.id; const t = db.todos.find((x) => x.id === id && x.userId === req.user.id); if (t) t.done = req.body?.done !== false; else if (/^[mrfpe]-[\w-]{1,40}$/.test(id)) { if (!db.dismissed.some((d) => d.userId === req.user.id && d.targetId === id)) db.dismissed.push({ id: nid('ds'), userId: req.user.id, kind: 'todo', targetId: id, at: Date.now() }); } else return bad(res, 404, 'Not found.'); save(); res.json({ ok: true }); });
}
