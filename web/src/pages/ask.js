import { api } from '../api.js';
import { esc, $, $$, avatar, icon, toast, timeAgo, emptyState, chips } from '../ui.js';
import { pageHead, verifiedMark } from './_shared.js';

const TOPICS = ['all', 'placements', 'gate', 'abroad', 'upsc', 'startups', 'internships', 'careers', 'general'];

export default async function ask({ root, state, reload }) {
  const me = state.user; let topic = 'all'; let sort = 'top'; let q = ''; let timer;
  root.innerHTML = `${pageHead('Ask an Alum', 'Ask once, learn from many. Good answers become a searchable knowledge base that powers the AI assistant.', '<button class="btn primary" id="askbtn">Ask a question</button>')}
  <div class="row wrap between" style="margin-bottom:16px"><div class="tabs" id="tp">${TOPICS.map((t) => `<button class="tab ${t === topic ? 'on' : ''}" data-t="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div><div class="row"><div class="search"><span>${icon('search', 18)}</span><input id="sq" placeholder="Search answers..." aria-label="Search questions" /></div><select id="so" style="width:auto" aria-label="Sort"><option value="top">Top</option><option value="new">Newest</option></select></div></div>
  ${me.role !== 'student' ? '<div id="toans"></div>' : ''}<div id="list"></div>`;
  const load = async () => {
    const qs = new URLSearchParams({ sort }); if (topic !== 'all') qs.set('topic', topic); if (q) qs.set('q', q);
    const list = await api(`/questions?${qs}`); const el = $('#list');
    el.innerHTML = list.length ? list.map((x) => `<div class="card qa" data-q="${x.id}"><div class="row" style="align-items:flex-start;gap:16px"><div class="votes"><button data-vote aria-label="Upvote question">${icon('arrow', 14).replace('<svg', '<svg style="transform:rotate(-90deg)"')}</button><b>${x.votes}</b></div><div class="grow"><div class="row wrap" style="gap:8px"><span class="chip brand">${esc(x.topic)}</span><span class="xs dim">${esc(x.author?.name || 'A student')} - ${timeAgo(x.createdAt)} - ${x.answers.length} answer${x.answers.length === 1 ? '' : 's'}</span></div><h3 style="font-size:18px;margin:8px 0">${esc(x.title)}</h3>${x.body ? `<p class="sm muted">${esc(x.body)}</p>` : ''}
      ${x.answers.map((a) => `<div class="answer ${a.accepted ? 'acc' : ''}" data-a="${a.id}"><div class="row" style="align-items:flex-start;gap:12px">${avatar(a.author, 36)}<div class="grow"><div class="row wrap" style="gap:8px"><a href="#/app/directory/${esc(a.author?.id)}"><b>${esc(a.author?.name)}</b></a> ${a.author ? verifiedMark(a.author) : ''}<span class="xs muted">${esc(a.author?.title || '')} ${a.author?.company ? `at ${esc(a.author.company)}` : ''}</span>${a.accepted ? '<span class="chip good">Accepted answer</span>' : ''}</div><p style="margin-top:6px">${esc(a.body)}</p><div class="row" style="margin-top:8px"><button class="btn sm ghost" data-avote>Helpful (${a.votes})</button>${x.authorId === me.id && !a.accepted ? '<button class="btn sm ghost" data-accept>Accept</button>' : ''}</div></div></div></div>`).join('')}
      ${me.role !== 'student' && me.role !== 'admin' ? `<form class="row" style="margin-top:12px;align-items:flex-start" data-ans><textarea placeholder="Share what worked for you..." maxlength="2000" style="min-height:60px" aria-label="Your answer"></textarea><button class="btn primary sm">Answer</button></form>` : ''}</div></div></div>`).join('') : emptyState('No questions here yet', 'Be the first to ask.');
    $$('[data-vote]', el).forEach((b) => b.addEventListener('click', () => vote(b.closest('[data-q]').dataset.q)));
    $$('[data-avote]', el).forEach((b) => b.addEventListener('click', () => vote(b.closest('[data-q]').dataset.q, b.closest('[data-a]').dataset.a)));
    $$('[data-accept]', el).forEach((b) => b.addEventListener('click', async () => { try { await api(`/questions/${b.closest('[data-q]').dataset.q}/accept`, { method: 'POST', body: { answerId: b.closest('[data-a]').dataset.a } }); toast('Marked as accepted'); load(); } catch (e) { toast(e.message, 'err'); } }));
    $$('[data-ans]', el).forEach((f) => f.addEventListener('submit', async (e) => { e.preventDefault(); const t = $('textarea', f).value; try { await api(`/questions/${f.closest('[data-q]').dataset.q}/answers`, { method: 'POST', body: { body: t } }); toast('Answer posted. +15 points'); load(); } catch (err) { toast(err.message, 'err'); } }));
  };
  const vote = async (id, answerId) => { try { await api(`/questions/${id}/vote`, { method: 'POST', body: { answerId } }); load(); } catch (e) { toast(e.message, 'err'); } };
  if (me.role !== 'student') { const t = await api('/questions/to-answer').catch(() => []); if (t.length) $('#toans').innerHTML = `<div class="card" style="margin-bottom:16px"><h3>Waiting for an answer - matched to your skills</h3>${t.slice(0, 3).map((x) => `<div class="list-item"><div class="grow"><b>${esc(x.title)}</b><div class="xs muted">${esc(x.topic)} - ${timeAgo(x.createdAt)}</div></div></div>`).join('')}</div>`; }
  $('#tp').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (!b) return; topic = b.dataset.t; $$('#tp .tab').forEach((x) => x.classList.toggle('on', x === b)); load(); });
  $('#so').addEventListener('change', (e) => { sort = e.target.value; load(); }); $('#sq').addEventListener('input', (e) => { q = e.target.value; clearTimeout(timer); timer = setTimeout(load, 250); });
  $('#askbtn').addEventListener('click', () => {
    import('../ui.js').then(({ modal }) => {
      const md = modal(`<h3 style="margin-bottom:12px">Ask an Alum</h3><form class="col" id="qf" novalidate><label class="f">Topic<select name="topic">${TOPICS.slice(1).map((t) => `<option>${t}</option>`).join('')}</select></label><label class="f">Your question<input name="title" maxlength="200" required placeholder="Be specific - e.g. How do I prepare for product-company interviews in 6 months?" /></label><label class="f">Details (optional)<textarea name="body" maxlength="1000"></textarea></label><div id="sim"></div><div class="field-err" id="qe" role="alert"></div><button class="btn primary" type="submit">Post question</button></form><p class="xs dim" style="margin-top:8px">No phone numbers or emails please. We check for similar questions first so alumni answer once for many.</p>`);
      $('#qf', md.el).addEventListener('submit', async (e) => { e.preventDefault(); try { const r = await api('/questions', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); if (r.similar?.length) toast(`Posted. ${r.similar.length} similar question${r.similar.length > 1 ? 's' : ''} already exist - check them out.`); else toast('Question posted'); md.close(); load(); } catch (err) { $('#qe', md.el).textContent = err.message; } });
    });
  });
  await load(); return () => clearTimeout(timer);
}
