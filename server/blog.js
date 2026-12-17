// Insights: alumni-written blogs + a live news feed.
import { db, save } from './store.js';
import { moderate } from './ai.js';

export const TOPICS = { fintech: 'Fintech', tech: 'Technology', ai: 'AI', cyber: 'Cybersecurity', markets: 'Stock market', startups: 'Startups', careers: 'Careers' };
const QUERY = {
  fintech: 'fintech OR "digital payments" OR UPI OR neobank', tech: 'technology OR software OR semiconductor', ai: '"artificial intelligence" OR "machine learning" OR LLM',
  cyber: 'cybersecurity OR ransomware OR "data breach" OR vulnerability', markets: '"stock market" OR Sensex OR Nifty OR "equity markets"', startups: 'startup funding OR founders', careers: 'hiring OR layoffs OR "tech jobs"',
};
const DAY = 86400000;
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const bad = (res, code, msg) => res.status(code).json({ error: msg });
const posts = () => (db.posts ||= []);
const readMins = (t) => Math.max(1, Math.round(t.split(/\s+/).length / 200));
const safeUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
let counter = Date.now() % 1e7; const nid = (p) => `${p}${(counter++).toString(36)}`;

export function blogRoutes(router, { role, same, card, byId, audit }) {
  router.use((req, res, next) => { posts(); next(); });
  const view = (p, me, full = false) => {
    const a = byId('users', p.authorId);
    const out = { id: p.id, title: p.title, summary: p.summary, topic: p.topic, tags: p.tags, readMins: p.readMins, createdAt: p.createdAt, kind: p.kind, link: p.link || '',
      author: card(a), likes: p.likes.length, liked: p.likes.includes(me.id), saved: (p.saves || []).includes(me.id), comments: p.comments.length, views: p.views || 0 };
    if (full) { out.body = p.body; out.commentList = p.comments.map((c) => ({ ...c, author: card(byId('users', c.authorId)) })); }
    return out;
  };

  router.get('/posts', (req, res) => {
    const topic = str(req.query.topic, 20); const q = str(req.query.q, 80).toLowerCase(); const mine = req.query.mine === '1'; const saved = req.query.saved === '1';
    let list = posts().filter(same(req));
    if (topic && TOPICS[topic]) list = list.filter((p) => p.topic === topic);
    if (mine) list = list.filter((p) => p.authorId === req.user.id);
    if (saved) list = list.filter((p) => (p.saves || []).includes(req.user.id));
    if (q) list = list.filter((p) => `${p.title} ${p.summary} ${p.tags.join(' ')}`.toLowerCase().includes(q));
    const sort = req.query.sort === 'top' ? (a, b) => (b.likes.length * 3 + b.comments.length * 2 + (b.views || 0) / 20) - (a.likes.length * 3 + a.comments.length * 2 + (a.views || 0) / 20) : (a, b) => b.createdAt - a.createdAt;
    res.json({ topics: TOPICS, items: list.sort(sort).slice(0, 60).map((p) => view(p, req.user)) });
  });

  router.get('/posts/trending', (req, res) => {
    const since = Date.now() - 14 * DAY; const score = new Map(); const authors = new Map();
    posts().filter(same(req)).filter((p) => p.createdAt > since).forEach((p) => {
      const w = 1 + p.likes.length * 2 + p.comments.length * 3;
      score.set(p.topic, (score.get(p.topic) || 0) + w);
      p.tags.forEach((t) => score.set(`#${t}`, (score.get(`#${t}`) || 0) + w * 0.5));
      authors.set(p.authorId, (authors.get(p.authorId) || 0) + w);
    });
    const ranked = [...score].sort((a, b) => b[1] - a[1]);
    res.json({
      topics: ranked.filter(([k]) => !k.startsWith('#')).slice(0, 5).map(([k, v]) => ({ key: k, label: TOPICS[k], score: Math.round(v) })),
      tags: ranked.filter(([k]) => k.startsWith('#')).slice(0, 8).map(([k]) => k.slice(1)),
      writers: [...authors].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id]) => card(byId('users', id))).filter(Boolean),
    });
  });

  router.get('/posts/:id', (req, res) => {
    const p = byId('posts', req.params.id); if (!p || p.instId !== req.user.instId) return bad(res, 404, 'Not found.');
    p.views = (p.views || 0) + 1; save(); res.json(view(p, req.user, true));
  });

  router.post('/posts', role('alumni'), (req, res) => {
    const b = req.body || {}; const title = str(b.title, 140); const body = str(b.body, 12000); const topic = str(b.topic, 20);
    const kind = b.kind === 'take' ? 'take' : 'blog'; const link = b.link ? safeUrl(str(b.link, 400)) : '';
    if (title.length < 6) return bad(res, 422, 'Give your post a clear title (at least 6 characters).');
    if (!TOPICS[topic]) return bad(res, 422, 'Pick a topic.');
    if (body.length < (kind === 'take' ? 40 : 200)) return bad(res, 422, kind === 'take' ? 'A quick take needs at least a couple of sentences.' : 'Blog posts need at least 200 characters. Share something students can learn from.');
    if (b.link && !link) return bad(res, 422, 'That link does not look valid. Use a full http(s) address.');
    for (const t of [title, body]) { const m = moderate(t); if (m.blocked) return bad(res, 422, m.reason); }
    const tags = (Array.isArray(b.tags) ? b.tags : []).map((t) => str(String(t).replace(/^#/, ''), 24).toLowerCase()).filter(Boolean).slice(0, 5);
    const summary = str(b.summary, 220) || body.replace(/\s+/g, ' ').slice(0, 180) + (body.length > 180 ? '...' : '');
    const p = { id: nid('p'), instId: req.user.instId, authorId: req.user.id, kind, title, summary, body, topic, tags, link, readMins: readMins(body), createdAt: Date.now(), likes: [], saves: [], comments: [], views: 0 };
    posts().push(p); req.user.points = (req.user.points || 0) + 20; audit(req, 'post.create', p.id); save(); res.status(201).json(view(p, req.user));
  });

  router.delete('/posts/:id', (req, res) => {
    const p = byId('posts', req.params.id);
    if (!p || p.instId !== req.user.instId) return bad(res, 404, 'Not found.');
    if (p.authorId !== req.user.id && req.user.role !== 'admin') return bad(res, 403, 'Only the author or an admin can remove this post.');
    db.posts = posts().filter((x) => x.id !== p.id); audit(req, 'post.delete', p.id); save(); res.json({ ok: true });
  });

  router.post('/posts/:id/like', (req, res) => {
    const p = byId('posts', req.params.id); if (!p || p.instId !== req.user.instId) return bad(res, 404, 'Not found.');
    const i = p.likes.indexOf(req.user.id); if (i >= 0) p.likes.splice(i, 1); else p.likes.push(req.user.id);
    save(); res.json({ liked: i < 0, likes: p.likes.length });
  });
  router.post('/posts/:id/save', (req, res) => {
    const p = byId('posts', req.params.id); if (!p || p.instId !== req.user.instId) return bad(res, 404, 'Not found.');
    p.saves ||= []; const i = p.saves.indexOf(req.user.id); if (i >= 0) p.saves.splice(i, 1); else p.saves.push(req.user.id);
    save(); res.json({ saved: i < 0 });
  });
  router.post('/posts/:id/comments', (req, res) => {
    const p = byId('posts', req.params.id); if (!p || p.instId !== req.user.instId) return bad(res, 404, 'Not found.');
    const body = str(req.body?.body, 800); if (body.length < 2) return bad(res, 422, 'Write a comment first.');
    const m = moderate(body); if (m.blocked) return bad(res, 422, m.reason);
    const c = { id: nid('c'), authorId: req.user.id, body, createdAt: Date.now() }; p.comments.push(c); save();
    res.status(201).json({ ...c, author: card(req.user) });
  });

  // ---- live news: GNews when a key is set, otherwise Hacker News (no key) ----
  const cache = new Map();
  const envKey = () => (typeof process !== 'undefined' && process.env ? process.env.GNEWS_API_KEY : '');
  async function fetchJson(url) { const r = await fetch(url, { signal: AbortSignal.timeout(7000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }
  async function fromGNews(topic, key) {
    const j = await fetchJson(`https://gnews.io/api/v4/search?q=${encodeURIComponent(QUERY[topic])}&lang=en&max=12&sortby=publishedAt&apikey=${encodeURIComponent(key)}`);
    return (j.articles || []).map((a) => ({ title: str(a.title, 200), summary: str(a.description, 260), url: safeUrl(a.url), source: str(a.source?.name, 60), publishedAt: Date.parse(a.publishedAt) || Date.now(), image: safeUrl(a.image) })).filter((x) => x.url && x.title);
  }
  async function fromHN(topic) {
    const since = Math.floor((Date.now() - 4 * DAY) / 1000);
    const hq = { fintech: 'fintech payments', tech: 'software', ai: 'AI', cyber: 'security breach', markets: 'stock market', startups: 'startup', careers: 'hiring jobs' }[topic];
    const j = await fetchJson(`https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(hq)}&tags=story&numericFilters=created_at_i>${since}&hitsPerPage=14`);
    return (j.hits || []).filter((h) => h.title).map((h) => ({ title: str(h.title, 200), summary: `${h.points || 0} points and ${h.num_comments || 0} comments on Hacker News`, url: safeUrl(h.url) || `https://news.ycombinator.com/item?id=${h.objectID}`, source: 'Hacker News', publishedAt: (h.created_at_i || since) * 1000, image: '' }));
  }
  router.get('/news', async (req, res) => {
    const topic = QUERY[req.query.topic] ? req.query.topic : 'tech';
    const key = envKey() || str(req.headers['x-news-key'], 80);
    const ck = `${topic}:${key ? 'g' : 'h'}`; const hit = cache.get(ck);
    if (hit && Date.now() - hit.at < 15 * 60 * 1000) return res.json(hit.data);
    let source = key ? 'GNews' : 'Hacker News'; let items = []; let note = '';
    try { items = key ? await fromGNews(topic, key) : await fromHN(topic); }
    catch (e) {
      if (key) { note = 'Your news key was not accepted or the limit was reached, so showing Hacker News instead.'; try { items = await fromHN(topic); source = 'Hacker News'; } catch { /* fall through */ } }
    }
    if (!items.length && !note) note = 'News is unavailable right now. Try again in a few minutes.';
    const data = { topic, source, note, fetchedAt: Date.now(), items: items.sort((a, b) => b.publishedAt - a.publishedAt).slice(0, 12) };
    if (items.length) cache.set(ck, { at: Date.now(), data });
    res.json(data);
  });
}
