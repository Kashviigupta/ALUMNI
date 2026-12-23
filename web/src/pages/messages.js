import { api } from '../api.js';
import { esc, $, $$, avatar, icon, toast, timeAgo, fmtTime, emptyState } from '../ui.js';
import { pageHead } from './_shared.js';

export default async function messages({ root, params, query, state }) {
  const me = state.user; let peer = params[0] || null; let timer; let active = true;
  root.innerHTML = `${pageHead('Messages', 'Early conversations stay on the platform. Phone numbers and emails are blocked until you both choose to share them.')}<div class="glass chat"><div class="convs" id="cv"></div><div class="thread" id="th"></div></div>`;
  const convs = async () => {
    const c = await api('/conversations'); if (peer && !c.find((x) => x.peer.id === peer)) { try { const d = await api(`/messages/${peer}`); c.unshift({ peer: d.peer, last: { body: 'Start the conversation', at: Date.now() }, unread: 0 }); } catch { peer = null; } }
    if (!active) return; $('#cv').innerHTML = c.length ? c.map((x) => `<button class="conv ${x.peer.id === peer ? 'on' : ''}" data-p="${esc(x.peer.id)}">${avatar(x.peer, 40)}<div class="grow" style="min-width:0"><div class="row between"><b>${esc(x.peer.name)}</b>${x.unread ? `<span class="badge-dot" style="position:static">${x.unread}</span>` : ''}</div><div class="xs muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(x.last.body)}</div></div></button>`).join('') : emptyState('No conversations', 'Message an alum from their profile.');
    $$('.conv', root).forEach((b) => b.addEventListener('click', () => { peer = b.dataset.p; history.replaceState(null, '', `#/app/messages/${peer}`); $('#th').innerHTML = ''; thread(); convs(); }));
    if (!peer && c[0]) { peer = c[0].peer.id; thread(); }
  };
  const thread = async () => {
    if (!peer) { $('#th').innerHTML = emptyState('Select a conversation'); return; }
    const d = await api(`/messages/${peer}`); if (!active) return; const box = $('#msgs'); const atBottom = !box || box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    if (!$('#msgs')) { $('#th').innerHTML = `<div class="row" style="padding:12px 16px;border-bottom:1px solid var(--line)">${avatar(d.peer, 38)}<div><a href="#/app/people/${esc(d.peer.id)}"><b>${esc(d.peer.name)}</b></a><div class="xs muted">${esc(d.peer.title || d.peer.role)} ${d.peer.company ? `- ${esc(d.peer.company)}` : ''}</div></div></div><div class="msgs" id="msgs"></div><form class="composer" id="cf"><input name="body" maxlength="1000" placeholder="Write a message..." autocomplete="off" required aria-label="Message" /><button class="btn primary">Send</button></form>`; $('#cf').addEventListener('submit', async (e) => { e.preventDefault(); const inp = $('input', e.target); try { await api('/messages', { method: 'POST', body: { to: peer, body: inp.value } }); inp.value = ''; thread(); convs(); } catch (err) { toast(err.message, 'err'); } }); }
    $('#msgs').innerHTML = d.messages.length ? d.messages.map((m) => `<div class="bubble ${m.from === me.id ? 'me' : ''}">${esc(m.body)}<small>${fmtTime(m.at)}</small></div>`).join('') : '<p class="muted sm" style="text-align:center;margin-top:30px">Say hello. Keep it clear and respectful.</p>';
    if (atBottom) $('#msgs').scrollTop = 1e7;
  };
  await convs(); if (peer) await thread(); if (query?.text && $('#cf input')) { $('#cf input').value = query.text.slice(0, 200); $('#cf input').focus(); }
  timer = setInterval(() => { thread(); convs(); }, 6000);
  return () => { active = false; clearInterval(timer); };
}
