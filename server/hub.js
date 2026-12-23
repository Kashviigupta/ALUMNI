// One engine for the exchange modules: business, requirements, courses, resources, startups, privileges,
// innovation challenges and the city concierge. Each type is described here; storage, permissions, search,
// responses, reviews and notifications are shared.
import { db, save } from './store.js';
import { moderate } from './ai.js';
import { nid, notify, track, hasRole, isBlocked } from './core.js';
import { randomToken } from './auth.js';
import { emitWebhook } from './webhooks.js';

const T = (k, label, o = {}) => ({ k, label, type: 'text', max: 120, ...o });
export const TYPES = {
  business: { title: 'Business Exchange', one: 'business', create: ['alumni', 'faculty'], verify: true, review: true, respond: 'Send an enquiry', category: ['Software & IT', 'Manufacturing', 'Consulting', 'Finance', 'Healthcare', 'Education', 'Food & Retail', 'Design & Media', 'Construction', 'Other'],
    fields: [T('title', 'Business name', { req: 1 }), T('body', 'What the business does', { type: 'area', max: 1500, req: 1 }), T('services', 'Products and services', { type: 'list' }), T('seeking', 'Looking for (customers, suppliers, partners)', { type: 'list' }), T('city', 'City'), T('url', 'Website', { type: 'url' })] },
  requirement: { title: 'Requirements & Consulting', one: 'requirement', create: ['alumni', 'faculty', 'admin'], review: false, respond: 'Send a proposal', quote: true, category: ['Consulting', 'Services', 'Supplies', 'Freelance project', 'Collaboration', 'Other'],
    fields: [T('title', 'What do you need?', { req: 1 }), T('body', 'Scope and details', { type: 'area', max: 2000, req: 1 }), T('budget', 'Budget (optional)', { max: 60 }), T('deadline', 'Reply by', { type: 'date' }), T('skills', 'Skills needed', { type: 'list' })] },
  course: { title: 'Courses & Learning', one: 'course', create: ['alumni', 'faculty', 'admin'], review: true, course: true, category: ['Technology', 'Data & AI', 'Business', 'Career skills', 'Research', 'Leadership', 'Other'],
    fields: [T('title', 'Course title', { req: 1 }), T('body', 'What people will learn', { type: 'area', max: 1500, req: 1 }), T('level', 'Level', { type: 'pick', options: ['Beginner', 'Intermediate', 'Advanced'] }), T('lessons', 'Lessons', { type: 'lessons', req: 1 })] },
  resource: { title: 'Knowledge Bank', one: 'resource', create: ['alumni', 'faculty', 'admin'], review: true, category: ['Research', 'Case study', 'Lecture recording', 'Interview preparation', 'Resume and career', 'Leadership', 'Reading list', 'Other'],
    fields: [T('title', 'Title', { req: 1 }), T('body', 'Summary or full text', { type: 'area', max: 8000, req: 1 }), T('url', 'Link to the material', { type: 'url' }), T('tags', 'Tags', { type: 'list' })] },
  startup: { title: 'Startup Network', one: 'startup', create: ['alumni', 'student', 'faculty'], verify: true, respond: 'Get in touch', category: ['Idea', 'Prototype', 'Early revenue', 'Growing', 'Established'], categoryLabel: 'Stage', note: 'Discovery and introductions only. ALUMNI ONE does not arrange, advise on or process investments.',
    fields: [T('title', 'Startup name', { req: 1 }), T('sector', 'Sector', { max: 60 }), T('body', 'The problem, your solution and progress so far', { type: 'area', max: 2000, req: 1 }), T('seeking', 'Looking for', { type: 'multi', options: ['Co-founder', 'Mentor', 'First customers', 'Early team', 'Incubator or accelerator', 'Investor introductions'] }), T('city', 'City'), T('url', 'Website or pitch deck', { type: 'url' })] },
  offer: { title: 'Privilege Club', one: 'offer', create: ['admin', 'alumni'], verify: true, needsApproval: true, redeem: true, category: ['Food', 'Travel', 'Wellness', 'Education', 'Professional services', 'Shopping', 'Other'], note: 'Offers come from the businesses named on them. Your college checks each one before members see it.',
    fields: [T('title', 'Offer', { req: 1 }), T('merchant', 'Business', { req: 1 }), T('body', 'Terms', { type: 'area', max: 800, req: 1 }), T('city', 'City or online'), T('deadline', 'Valid until', { type: 'date' }), T('url', 'Website', { type: 'url' })] },
  challenge: { title: 'Innovation Exchange', one: 'challenge', create: ['alumni', 'faculty', 'admin'], respond: 'Submit a proposal', milestones: true, category: ['Corporate problem', 'Research project', 'Student live project', 'Innovation challenge', 'Sponsored research', 'Consultancy', 'Prototype'],
    fields: [T('title', 'Title', { req: 1 }), T('org', 'Company or department'), T('body', 'The problem and what a good answer looks like', { type: 'area', max: 3000, req: 1 }), T('reward', 'Reward or funding (optional)', { max: 80 }), T('deadline', 'Proposals close on', { type: 'date' }), T('skills', 'Useful skills', { type: 'list' })] },
  city: { title: 'Global Concierge', one: 'city tip', create: ['alumni', 'faculty', 'student', 'admin'], review: true, respond: 'Ask about this', category: ['Moving and housing', 'Visa and paperwork', 'Work and hiring', 'Study', 'Local services', 'Meet up', 'Ask for help'],
    fields: [T('title', 'Title', { req: 1 }), T('city', 'City', { req: 1 }), T('body', 'Your advice or question', { type: 'area', max: 2000, req: 1 }), T('url', 'Useful link', { type: 'url' })] },
};
const str = (v, m) => (typeof v === 'string' ? v.trim().slice(0, m) : '');
const bad = (res, c, m) => res.status(c).json({ error: m });
const urlOk = (v) => { try { const u = new URL(v); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; } };

function clean(def, b) {
  const out = {};
  for (const f of def.fields) {
    let v = b[f.k];
    if (f.type === 'list' || f.type === 'multi') { v = (Array.isArray(v) ? v : String(v || '').split(',')).map((x) => str(String(x), 60)).filter(Boolean).slice(0, 12); if (f.options) v = v.filter((x) => f.options.includes(x)); }
    else if (f.type === 'lessons') { v = (Array.isArray(v) ? v : []).slice(0, 40).map((l) => ({ id: str(l.id, 30) || nid('l'), title: str(l.title, 120), body: str(l.body, 6000), url: l.url ? urlOk(str(l.url, 400)) : '' })).filter((l) => l.title); if (v.some((l) => l.url === null)) return { error: 'Lesson links must be full http(s) addresses.' }; }
    else if (f.type === 'url') { v = str(v, 400); if (v) { v = urlOk(v); if (!v) return { error: `${f.label}: use a full http(s) address.` }; } }
    else if (f.type === 'date') { v = str(v, 10); if (v && !/^\d{4}-\d\d-\d\d$/.test(v)) v = ''; }
    else if (f.type === 'pick') v = f.options.includes(v) ? v : f.options[0];
    else v = str(v, f.max);
    if (f.req && !(Array.isArray(v) ? v.length : v)) return { error: `${f.label} is required.` };
    out[f.k] = v;
  }
  out.category = def.category.includes(b.category) ? b.category : def.category[0];
  const m = moderate([out.title, out.body].join(' ')); if (m.blocked) return { error: m.reason };
  return { out };
}

export function hubRoutes(router, { role, card, limiter, audit }) {
  const user = (id) => db.users.find((u) => u.id === id); const inst = (id) => db.institutions.find((i) => i.id === id);
  const admin = (u, x) => hasRole(u, 'admin') && u.instId === x.instId;
  const live = (x, me) => { if (x.ownerId === me.id || admin(me, x)) return true; if (isBlocked(x.ownerId, me.id)) return false; if (TYPES[x.type].needsApproval && !x.checked) return false; return x.instId === me.instId || !!(x.shared && inst(x.instId)?.crossNetwork && inst(me.instId)?.crossNetwork); };
  const find = (req) => { const x = db.items.find((i) => i.id === req.params.id); return x && TYPES[x.type] && live(x, req.user) ? x : null; };
  const out = (x, me, full) => {
    const rs = db.responses.filter((r) => r.itemId === x.id); const rv = db.reviews.filter((r) => r.itemId === x.id); const own = x.ownerId === me.id; const en = db.enrolments.find((e) => e.itemId === x.id && e.userId === me.id);
    const o = { ...x, owner: card(user(x.ownerId)), mine: own, canEdit: own || admin(me, x), responses: own || admin(me, x) ? rs.length : undefined, responded: rs.some((r) => r.userId === me.id), rating: rv.length ? +(rv.reduce((s, r) => s + r.rating, 0) / rv.length).toFixed(1) : null, reviews: rv.length, college: x.instId !== me.instId ? inst(x.instId)?.short : undefined, enrolled: en ? { done: en.done, certificate: en.certificate || null } : null, learners: TYPES[x.type].course ? db.enrolments.filter((e) => e.itemId === x.id).length : undefined };
    if (!full) { if (o.lessons) o.lessonCount = o.lessons.length; delete o.lessons; o.body = (o.body || '').slice(0, 260); return o; }
    if (o.lessons && !en && !o.canEdit) o.lessons = o.lessons.map((l, i) => (i === 0 ? l : { id: l.id, title: l.title, locked: true }));
    o.responseList = rs.filter((r) => own || r.userId === me.id).map((r) => ({ ...r, user: card(user(r.userId)) })); // message text is for the two people involved, not the admin
    o.reviewList = rv.slice(-20).reverse().map((r) => ({ ...r, user: card(user(r.userId)) })); o.myCode = db.redemptions.find((r) => r.itemId === x.id && r.userId === me.id)?.code; return o;
  };
  router.get('/hub', (req, res) => res.json(Object.fromEntries(Object.entries(TYPES).map(([k, d]) => [k, { ...d, canCreate: hasRole(req.user, ...d.create) }]))));
  router.get('/hub/:type', (req, res) => {
    const d = TYPES[req.params.type]; if (!d) return bad(res, 404, 'Not found.'); const me = req.user; const q = str(req.query.q, 80).toLowerCase(); const c = str(req.query.category, 60); const today = new Date().toISOString().slice(0, 10);
    let l = db.items.filter((x) => x.type === req.params.type && live(x, me)); if (req.query.mine === '1') l = l.filter((x) => x.ownerId === me.id || db.responses.some((r) => r.itemId === x.id && r.userId === me.id) || db.enrolments.some((e) => e.itemId === x.id && e.userId === me.id)); else l = l.filter((x) => !x.deadline || x.deadline >= today || x.ownerId === me.id);
    if (c) l = l.filter((x) => x.category === c); if (q) l = l.filter((x) => JSON.stringify([x.title, x.body, x.city, x.services, x.seeking, x.skills, x.tags, x.merchant, x.org, x.sector]).toLowerCase().includes(q));
    res.json({ def: { ...d, canCreate: hasRole(me, ...d.create) }, cross: !!inst(me.instId)?.crossNetwork, items: l.sort((a, b) => b.createdAt - a.createdAt).slice(0, 100).map((x) => out(x, me)) });
  });
  router.get('/items/:id', (req, res) => { const x = find(req); if (!x) return bad(res, 404, 'This item is not available.'); res.json(out(x, req.user, true)); });
  router.post('/hub/:type', limiter(20, 60000), (req, res) => {
    const d = TYPES[req.params.type]; if (!d) return bad(res, 404, 'Not found.'); if (!hasRole(req.user, ...d.create)) return bad(res, 403, 'Your role cannot add this.');
    const r = clean(d, req.body || {}); if (r.error) return bad(res, 422, r.error);
    const x = { id: nid('it'), instId: req.user.instId, type: req.params.type, ownerId: req.user.id, createdAt: Date.now(), checked: hasRole(req.user, 'admin'), shared: !!req.body.shared, status: 'open', ...r.out }; db.items.push(x); track(req.user, 'item.create', { type: x.type });
    if (d.needsApproval && !x.checked) db.users.filter((u) => u.instId === x.instId && hasRole(u, 'admin')).forEach((u) => notify(u.id, 'account', `Check a new offer: ${x.title}`, x.merchant, `/app/hub/${x.type}/${x.id}`));
    emitWebhook(x.instId, 'item.created', { id: x.id, type: x.type, title: x.title }); save(); res.status(201).json(out(x, req.user, true));
  });
  router.patch('/items/:id', (req, res) => {
    const x = find(req); if (!x) return bad(res, 404, 'This item is not available.'); const b = req.body || {};
    if (typeof b.checked === 'boolean') { if (!admin(req.user, x)) return bad(res, 403, 'Only the Alumni Cell can do this.'); x.checked = b.checked; audit(req, b.checked ? 'item.verify' : 'item.unverify', x.id); notify(x.ownerId, 'opportunity', b.checked ? `${x.title} is now verified` : `${x.title} is no longer verified`, '', `/app/hub/${x.type}/${x.id}`); }
    else { if (x.ownerId !== req.user.id) return bad(res, 403, 'Only the person who posted this can change it.'); if (['open', 'closed'].includes(b.status)) x.status = b.status; else { const r = clean(TYPES[x.type], b); if (r.error) return bad(res, 422, r.error); Object.assign(x, r.out, { shared: !!b.shared }); if (TYPES[x.type].verify && !hasRole(req.user, 'admin')) x.checked = false; } }
    save(); res.json(out(x, req.user, true));
  });
  router.delete('/items/:id', (req, res) => { const x = find(req); if (!x) return bad(res, 404, 'This item is not available.'); if (x.ownerId !== req.user.id && !admin(req.user, x)) return bad(res, 403, 'Not allowed.'); ['responses', 'reviews', 'enrolments', 'redemptions'].forEach((k) => { db[k] = db[k].filter((r) => r.itemId !== x.id); }); db.items = db.items.filter((i) => i !== x); audit(req, 'item.delete', x.id); save(); res.json({ ok: true }); });
  router.post('/items/:id/respond', limiter(20, 60000), (req, res) => {
    const x = find(req); const d = x && TYPES[x.type]; if (!x || !d.respond) return bad(res, 404, 'This item is not available.'); if (x.ownerId === req.user.id) return bad(res, 409, 'This is your own post.'); if (x.status !== 'open') return bad(res, 409, 'This is closed.'); if (x.deadline && x.deadline < new Date().toISOString().slice(0, 10)) return bad(res, 409, 'The deadline has passed.');
    if (db.responses.some((r) => r.itemId === x.id && r.userId === req.user.id)) return bad(res, 409, 'You have already replied to this.'); const body = str(req.body?.body, 2000); if (body.length < 15) return bad(res, 422, 'Write at least 15 characters.'); const m = moderate(body); if (m.blocked) return bad(res, 422, m.reason);
    db.responses.push({ id: nid('rs'), itemId: x.id, userId: req.user.id, body, amount: d.quote ? str(req.body?.amount, 60) : '', milestones: d.quote || d.milestones ? (Array.isArray(req.body?.milestones) ? req.body.milestones : []).map((t) => str(t, 120)).filter(Boolean).slice(0, 10).map((title) => ({ title, done: false })) : [], status: 'sent', at: Date.now() });
    track(req.user, 'item.respond', { type: x.type }); notify(x.ownerId, 'opportunity', `${req.user.name} replied to ${x.title}`, body, `/app/hub/${x.type}/${x.id}`); save(); res.status(201).json(out(x, req.user, true));
  });
  router.patch('/responses/:id', (req, res) => {
    const r = db.responses.find((i) => i.id === req.params.id); const x = r && db.items.find((i) => i.id === r.itemId); if (!x || ![x.ownerId, r.userId].includes(req.user.id)) return bad(res, 404, 'Not found.'); const b = req.body || {}; const own = x.ownerId === req.user.id;
    if (Number.isInteger(b.milestone) && r.status === 'accepted' && r.milestones[b.milestone]) r.milestones[b.milestone].done = !r.milestones[b.milestone].done;
    else if (own && ['accepted', 'declined'].includes(b.status) && r.status === 'sent') r.status = b.status; else if (b.status === 'completed' && own && r.status === 'accepted') r.status = 'completed';
    else if (b.status === 'disputed' && r.status === 'accepted') { r.status = 'disputed'; r.dispute = str(b.note, 400); db.reports.push({ id: nid('r'), instId: x.instId, by: req.user.id, targetId: own ? r.userId : x.ownerId, reason: `Dispute on "${x.title}": ${r.dispute || 'no details given'}`, status: 'open', at: Date.now() }); } else return bad(res, 409, 'That change is not possible.');
    notify(own ? r.userId : x.ownerId, 'opportunity', `Update on ${x.title}`, b.status ? `Now ${r.status}` : 'A milestone changed', `/app/hub/${x.type}/${x.id}`); save(); res.json(out(x, req.user, true));
  });
  router.post('/items/:id/review', limiter(20, 60000), (req, res) => {
    const x = find(req); const d = x && TYPES[x.type]; if (!x || !d.review) return bad(res, 404, 'Not found.'); if (x.ownerId === req.user.id) return bad(res, 409, 'You cannot review your own post.');
    if (x.type === 'business' && !db.responses.some((r) => r.itemId === x.id && r.userId === req.user.id && ['accepted', 'completed'].includes(r.status))) return bad(res, 403, 'You can review a business after it accepts your enquiry.'); if (d.course && !db.enrolments.some((e) => e.itemId === x.id && e.userId === req.user.id)) return bad(res, 403, 'Join the course before reviewing it.');
    const rating = Math.min(5, Math.max(1, Math.round(+req.body?.rating || 0))); const body = str(req.body?.body, 500); const m = moderate(body); if (m.blocked) return bad(res, 422, m.reason); db.reviews = db.reviews.filter((r) => !(r.itemId === x.id && r.userId === req.user.id)); db.reviews.push({ id: nid('rv'), itemId: x.id, userId: req.user.id, rating, body, at: Date.now() }); save(); res.status(201).json(out(x, req.user, true));
  });
  // Courses
  router.post('/items/:id/enrol', (req, res) => { const x = find(req); if (!x || !TYPES[x.type].course) return bad(res, 404, 'Not found.'); if (!db.enrolments.some((e) => e.itemId === x.id && e.userId === req.user.id)) { db.enrolments.push({ id: nid('el'), itemId: x.id, userId: req.user.id, done: [], at: Date.now() }); track(req.user, 'course.enrol'); } save(); res.json(out(x, req.user, true)); });
  router.post('/items/:id/lesson', (req, res) => {
    const x = find(req); const e = x && db.enrolments.find((i) => i.itemId === x.id && i.userId === req.user.id); if (!e) return bad(res, 404, 'Join the course first.'); const l = str(req.body?.lessonId, 40); if (!x.lessons.some((i) => i.id === l)) return bad(res, 404, 'Lesson not found.');
    if (req.body.done === false) e.done = e.done.filter((i) => i !== l); else if (!e.done.includes(l)) { e.done.push(l); track(req.user, 'course.progress'); }
    if (!e.certificate && x.lessons.every((i) => e.done.includes(i.id))) { e.certificate = { code: randomToken().slice(0, 10).toUpperCase(), at: Date.now() }; notify(req.user.id, 'account', `Course complete: ${x.title}`, 'Your certificate is ready.', `/app/hub/course/${x.id}`); } save(); res.json(out(x, req.user, true));
  });
  router.get('/certificates/:code', (req, res) => { const e = db.enrolments.find((i) => i.certificate?.code === String(req.params.code).toUpperCase()); const x = e && db.items.find((i) => i.id === e.itemId); if (!x) return bad(res, 404, 'No certificate has this number.'); res.json({ name: user(e.userId)?.name, course: x.title, at: e.certificate.at, institution: inst(x.instId)?.name }); });
  router.post('/items/:id/redeem', (req, res) => { const x = find(req); if (!x || !TYPES[x.type].redeem || !x.checked) return bad(res, 404, 'Not available.'); if (x.deadline && x.deadline < new Date().toISOString().slice(0, 10)) return bad(res, 409, 'This offer has ended.'); let r = db.redemptions.find((i) => i.itemId === x.id && i.userId === req.user.id); if (!r) { r = { id: nid('rd'), itemId: x.id, userId: req.user.id, code: `A1-${randomToken().slice(0, 6).toUpperCase()}`, at: Date.now() }; db.redemptions.push(r); save(); } res.json({ code: r.code }); });
  // Cities with alumni who can help
  router.get('/cities', (req, res) => { const m = {}; db.users.filter((u) => u.instId === req.user.instId && u.role === 'alumni' && u.verified && !u.invited && u.consent?.directory !== false && u.city && !(u.hidden || []).includes('city')).forEach((u) => { const c = (m[u.city] ||= { city: u.city, country: u.country || '', count: 0, people: [] }); c.count++; if (c.people.length < 4) c.people.push(card(u)); }); res.json(Object.values(m).sort((a, b) => b.count - a.count)); });
}
