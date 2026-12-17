import { api } from '../api.js';
import { esc, $, $$, avatar, icon, toast, timeAgo, modal, emptyState, skeleton } from '../ui.js';
import { pageHead, verifiedMark } from './_shared.js';

const TOPIC_LABEL = { fintech: 'Fintech', tech: 'Technology', ai: 'AI', cyber: 'Cybersecurity', markets: 'Stock market', startups: 'Startups', careers: 'Careers' };
const paras = (t) => String(t).split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');

export default async function blog({ root, state }) {
  const me = state.user; const canWrite = me.role === 'alumni';
  let tab = 'blogs'; let topic = 'all'; let sort = 'new'; let q = ''; let timer;
  root.innerHTML = `${pageHead('Insights', 'Blogs and quick takes from alumni, plus the day\'s news on fintech, tech, AI, cybersecurity and markets. Written by alumni, free for every student and teacher to read.', canWrite ? '<button class="btn primary" id="write">Write a post</button>' : '')}
  <div class="row wrap between" style="margin-bottom:12px"><div class="tabs" id="instabs"><button class="tab on" data-tab="blogs">Alumni blogs</button><button class="tab" data-tab="news">Live news</button><button class="tab" data-tab="saved">Saved</button>${canWrite ? '<button class="tab" data-tab="mine">My posts</button>' : ''}</div>
  <div class="row" id="instools"><div class="search"><span>${icon('search', 18)}</span><input id="sq" placeholder="Search posts..." aria-label="Search posts" /></div><select id="so" style="width:auto" aria-label="Sort"><option value="new">Newest</option><option value="top">Most read</option></select></div></div>
  <div class="tabs" id="instp" style="margin-bottom:16px;flex-wrap:wrap">${['all', ...Object.keys(TOPIC_LABEL)].map((t) => `<button class="tab ${t === 'all' ? 'on' : ''}" data-t="${t}">${t === 'all' ? 'All topics' : TOPIC_LABEL[t]}</button>`).join('')}</div>
  <div class="grid" style="grid-template-columns:minmax(0,1fr) 300px;gap:20px;align-items:start" id="inswrap"><div id="insmain"></div><aside id="insaside" class="col"></aside></div>`;
  const main = $('#insmain');

  const card = (p) => `<article class="card hover" data-p="${esc(p.id)}" style="margin-bottom:14px;cursor:pointer" tabindex="0" role="button" aria-label="Read ${esc(p.title)}">
    <div class="row wrap" style="gap:8px"><span class="chip brand">${esc(TOPIC_LABEL[p.topic])}</span>${p.kind === 'take' ? '<span class="chip">Quick take</span>' : `<span class="xs dim">${p.readMins} min read</span>`}<span class="xs dim">${timeAgo(p.createdAt)}</span></div>
    <h3 style="font-size:19px;margin:10px 0 6px">${esc(p.title)}</h3><p class="sm muted">${esc(p.summary)}</p>
    <div class="row between wrap" style="margin-top:12px"><div class="row" style="gap:10px">${avatar(p.author, 30)}<div class="xs"><b>${esc(p.author?.name)}</b> ${p.author ? verifiedMark(p.author) : ''}<div class="dim">${esc(p.author?.title || '')}${p.author?.company ? ` at ${esc(p.author.company)}` : ''}</div></div></div>
    <div class="row xs dim" style="gap:14px"><span>${p.liked ? 'Liked' : 'Likes'} ${p.likes}</span><span>Comments ${p.comments}</span>${p.saved ? '<span>Saved</span>' : ''}</div></div></article>`;

  async function loadBlogs() {
    main.innerHTML = skeleton(3);
    const qs = new URLSearchParams({ sort }); if (topic !== 'all') qs.set('topic', topic); if (q) qs.set('q', q);
    if (tab === 'saved') qs.set('saved', '1'); if (tab === 'mine') qs.set('mine', '1');
    const r = await api(`/posts?${qs}`);
    main.innerHTML = r.items.length ? r.items.map(card).join('') : emptyState(tab === 'saved' ? 'Nothing saved yet' : tab === 'mine' ? 'You have not written anything yet' : 'No posts here yet', tab === 'mine' ? 'Share something you learned. A few honest paragraphs help more than you think.' : 'Try another topic, or check back soon.');
    const open = (el) => openPost(el.dataset.p);
    $$('[data-p]', main).forEach((el) => { el.addEventListener('click', () => open(el)); el.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(el); }); });
  }

  async function loadNews() {
    main.innerHTML = skeleton(4);
    const t = topic === 'all' ? 'tech' : topic;
    const hasKey = !!localStorage.getItem('av_news_key');
    let r; try { r = await api(`/news?topic=${t}`); } catch (e) { main.innerHTML = emptyState('News could not load', e.message); return; }
    const head = `<div class="card" style="margin-bottom:14px"><div class="row between wrap"><div><b>${esc(TOPIC_LABEL[t])} headlines</b><div class="xs muted">Source: ${esc(r.source)}${r.fetchedAt ? ` - updated ${timeAgo(r.fetchedAt)}` : ''}. Links open the publisher's site.</div></div><button class="btn sm ghost" id="nk">${hasKey ? 'Change news key' : 'Add a free news key'}</button></div>${r.note ? `<p class="sm" style="margin-top:8px;color:var(--warn,#f59e0b)">${esc(r.note)}</p>` : ''}</div>`;
    main.innerHTML = head + (r.items.length ? r.items.map((n) => `<a class="card hover" href="${esc(n.url)}" target="_blank" rel="noopener noreferrer" style="display:block;margin-bottom:12px"><div class="row wrap" style="gap:8px"><span class="chip">${esc(n.source)}</span><span class="xs dim">${timeAgo(n.publishedAt)}</span></div><h3 style="font-size:17px;margin:8px 0 4px">${esc(n.title)}</h3>${n.summary ? `<p class="sm muted">${esc(n.summary)}</p>` : ''}</a>`).join('') : emptyState('No headlines right now', 'Try another topic or check back later.'));
    $('#nk').onclick = () => {
      const m = modal(`<h3 style="margin-bottom:8px">Free news key (optional)</h3><p class="sm muted" style="margin-bottom:12px">Without a key you get tech headlines from Hacker News, which needs none. For broader news on fintech, markets and security, get a free key at gnews.io and paste it here. It is stored only in this browser and sent only to fetch news.</p><form class="col" id="kf"><label class="f">GNews API key<input name="k" maxlength="80" autocomplete="off" value="${esc(localStorage.getItem('av_news_key') || '')}" /></label><div class="row"><button class="btn primary" type="submit">Save</button><button class="btn ghost" type="button" id="kc">Remove key</button></div></form>`);
      $('#kf', m.el).onsubmit = (e) => { e.preventDefault(); const v = new FormData(e.target).get('k').trim(); v ? localStorage.setItem('av_news_key', v) : localStorage.removeItem('av_news_key'); m.close(); toast('News key saved'); loadNews(); };
      $('#kc', m.el).onclick = () => { localStorage.removeItem('av_news_key'); m.close(); toast('News key removed'); loadNews(); };
    };
  }

  async function loadAside() {
    const t = await api('/posts/trending').catch(() => null); if (!t) return;
    $('#insaside').innerHTML = `<div class="card"><h3 style="font-size:16px">Trending this fortnight</h3>${t.topics.length ? t.topics.map((x, i) => `<button class="list-item" data-jump="${x.key}" style="width:100%;text-align:left;background:none;border:0;color:inherit;font:inherit;cursor:pointer"><span class="dim xs">${i + 1}</span><div class="grow"><b>${esc(x.label)}</b></div></button>`).join('') : '<p class="xs dim">Nothing yet.</p>'}<div class="row wrap" style="margin-top:10px">${t.tags.map((g) => `<span class="chip">#${esc(g)}</span>`).join('')}</div></div>
    <div class="card"><h3 style="font-size:16px">Top writers</h3>${t.writers.map((w) => `<a class="list-item" href="#/app/directory/${esc(w.id)}">${avatar(w, 34)}<div class="grow"><b class="sm">${esc(w.name)}</b><div class="xs muted">${esc(w.title || '')}</div></div></a>`).join('')}</div>`;
    $$('[data-jump]', $('#insaside')).forEach((b) => b.addEventListener('click', () => setTopic(b.dataset.jump)));
  }

  async function openPost(id) {
    let p; try { p = await api(`/posts/${id}`); } catch (e) { return toast(e.message, 'err'); }
    const m = modal(`<div id="pv"></div>`, { wide: true });
    const draw = () => {
      $('#pv', m.el).innerHTML = `<div class="row wrap" style="gap:8px"><span class="chip brand">${esc(TOPIC_LABEL[p.topic])}</span>${p.kind === 'take' ? '<span class="chip">Quick take</span>' : `<span class="xs dim">${p.readMins} min read</span>`}<span class="xs dim">${timeAgo(p.createdAt)}</span></div>
      <h2 style="margin:10px 0 12px;font-size:26px;line-height:1.2">${esc(p.title)}</h2>
      <div class="row" style="gap:10px;margin-bottom:16px">${avatar(p.author, 38)}<div><a href="#/app/directory/${esc(p.author?.id)}"><b>${esc(p.author?.name)}</b></a> ${p.author ? verifiedMark(p.author) : ''}<div class="xs muted">${esc(p.author?.title || '')}${p.author?.company ? ` at ${esc(p.author.company)}` : ''} - '${String(p.author?.batch || '').slice(2)} ${esc(p.author?.branch || '')}</div></div></div>
      <div class="prose" style="line-height:1.7;max-width:68ch">${paras(p.body)}</div>
      ${p.link ? `<p style="margin-top:12px"><a class="chip brand" href="${esc(p.link)}" target="_blank" rel="noopener noreferrer">Source link</a></p>` : ''}
      <div class="row wrap" style="margin:14px 0">${p.tags.map((g) => `<span class="chip">#${esc(g)}</span>`).join('')}</div>
      <div class="row wrap" style="gap:8px;padding:12px 0;border-block:1px solid var(--line)"><button class="btn sm ${p.liked ? 'primary' : ''}" id="lk">${p.liked ? 'Liked' : 'Like'} (${p.likes})</button><button class="btn sm ${p.saved ? 'primary' : ''}" id="sv">${p.saved ? 'Saved' : 'Save'}</button>${p.author?.id === me.id || me.role === 'admin' ? '<button class="btn sm ghost" id="rm">Remove</button>' : ''}</div>
      <h3 style="font-size:16px;margin:16px 0 8px">Discussion (${p.commentList.length})</h3>
      ${p.commentList.map((c) => `<div class="row" style="align-items:flex-start;gap:10px;margin-bottom:10px">${avatar(c.author, 30)}<div class="grow"><b class="sm">${esc(c.author?.name || 'Member')}</b> <span class="xs dim">${timeAgo(c.createdAt)}</span><p class="sm">${esc(c.body)}</p></div></div>`).join('') || '<p class="sm dim">Be the first to comment.</p>'}
      <form class="row" id="cf" style="margin-top:10px;align-items:flex-start"><textarea name="body" maxlength="800" placeholder="Add to the discussion..." style="min-height:54px" aria-label="Comment"></textarea><button class="btn primary sm">Post</button></form><div class="field-err" id="ce" role="alert"></div>`;
      $('#lk', m.el).onclick = async () => { const r = await api(`/posts/${p.id}/like`, { method: 'POST' }); p.liked = r.liked; p.likes = r.likes; draw(); };
      $('#sv', m.el).onclick = async () => { const r = await api(`/posts/${p.id}/save`, { method: 'POST' }); p.saved = r.saved; draw(); };
      $('#rm', m.el)?.addEventListener('click', async () => { if (!confirm('Remove this post for everyone?')) return; await api(`/posts/${p.id}`, { method: 'DELETE' }); m.close(); toast('Post removed'); refresh(); });
      $('#cf', m.el).onsubmit = async (e) => { e.preventDefault(); try { const c = await api(`/posts/${p.id}/comments`, { method: 'POST', body: { body: new FormData(e.target).get('body') } }); p.commentList.push(c); p.comments++; draw(); } catch (err) { $('#ce', m.el).textContent = err.message; } };
    };
    draw(); m.el.addEventListener('close', refresh);
  }

  function writeModal() {
    const m = modal(`<h3 style="margin-bottom:4px">Write for students and teachers</h3><p class="sm muted" style="margin-bottom:12px">Share something you learned, a trend you see at work, or a short take on the news. Be honest about what is your opinion. No phone numbers, emails or selling services.</p>
    <form class="col" id="wf" novalidate><div class="row wrap"><label class="f grow">Type<select name="kind"><option value="blog">Blog post</option><option value="take">Quick take</option></select></label><label class="f grow">Topic<select name="topic">${Object.entries(TOPIC_LABEL).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label></div>
    <label class="f">Title<input name="title" maxlength="140" required placeholder="A clear, specific title" /></label>
    <label class="f">Your post<textarea name="body" maxlength="12000" required style="min-height:200px" placeholder="Separate paragraphs with a blank line. Blog posts need at least 200 characters."></textarea></label>
    <div class="row wrap"><label class="f grow">Tags (comma separated)<input name="tags" placeholder="ml, careers" /></label><label class="f grow">Source link (optional)<input name="link" placeholder="https://..." /></label></div>
    <div class="field-err" id="we" role="alert"></div><button class="btn primary" type="submit">Publish</button></form>`, { wide: true });
    $('#wf', m.el).onsubmit = async (e) => {
      e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); f.tags = f.tags.split(',').map((x) => x.trim()).filter(Boolean);
      try { await api('/posts', { method: 'POST', body: f }); m.close(); toast('Published. +20 points'); tab = 'mine'; syncTabs(); refresh(); } catch (err) { $('#we', m.el).textContent = err.message; }
    };
  }

  const syncTabs = () => { $$('#instabs .tab').forEach((x) => x.classList.toggle('on', x.dataset.tab === tab)); $('#instools').style.display = tab === 'news' ? 'none' : ''; };
  const refresh = () => (tab === 'news' ? loadNews() : loadBlogs());
  const setTopic = (t) => { topic = t; if (tab === 'mine' || tab === 'saved') tab = 'blogs'; syncTabs(); $$('#instp .tab').forEach((x) => x.classList.toggle('on', x.dataset.t === t)); refresh(); };

  $('#instabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (!b) return; tab = b.dataset.tab; syncTabs(); refresh(); });
  $('#instp').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) setTopic(b.dataset.t); });
  $('#so').addEventListener('change', (e) => { sort = e.target.value; loadBlogs(); });
  $('#sq').addEventListener('input', (e) => { q = e.target.value; clearTimeout(timer); timer = setTimeout(loadBlogs, 250); });
  $('#write')?.addEventListener('click', writeModal);
  if (window.matchMedia('(max-width:900px)').matches) $('#inswrap').style.gridTemplateColumns = '1fr';
  await Promise.all([loadBlogs(), loadAside()]);
  return () => clearTimeout(timer);
}
