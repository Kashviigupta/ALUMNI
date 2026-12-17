import { api } from '../api.js';
import { esc, $, $$, avatar, icon, toast, timeAgo, emptyState } from '../ui.js';
import { pageHead } from './_shared.js';

const KIND = { batch: 'Batch group', chapter: 'City chapter', circle: 'Interest circle' };

export default async function community({ root, state, reload }) {
  const list = await api('/groups'); let sel = null;
  root.innerHTML = `${pageHead('Communities', 'Batch reunions, city chapters and circles for startups, higher studies and placements - where alumni stay connected to each other too.')}
  <div class="grid g2" style="grid-template-columns:1fr 1.3fr;align-items:start"><div class="col">${['batch', 'chapter', 'circle'].map((k) => `<div class="xs dim" style="text-transform:uppercase;letter-spacing:.1em;margin-top:6px">${KIND[k]}s</div>${list.filter((g) => g.kind === k).map((g) => `<button class="card hover" data-g="${g.id}" style="text-align:left;color:inherit;width:100%"><div class="row between"><b>${esc(g.name)}</b>${g.joined ? '<span class="chip good">Joined</span>' : ''}</div><div class="row" style="margin-top:8px">${g.preview.slice(0, 4).map((p) => `<span style="margin-right:-8px">${avatar(p, 26)}</span>`).join('')}<span class="xs dim" style="margin-left:16px">${g.count} members</span></div></button>`).join('') || '<p class="xs dim">None yet.</p>'}`).join('')}</div><div class="card" id="gv" style="position:sticky;top:90px">${emptyState('Pick a community', 'Join to read and post.')}</div></div>`;
  const open = async (id) => {
    const g = await api(`/groups/${id}`); sel = id; $$('[data-g]', root).forEach((b) => b.style.borderColor = b.dataset.g === id ? 'var(--brand)' : '');
    $('#gv').innerHTML = `<div class="row between"><div><h3 style="font-size:20px">${esc(g.name)}</h3><div class="xs muted">${KIND[g.kind]} - ${g.count} members</div></div><button class="btn ${g.joined ? '' : 'primary'} sm" id="jn">${g.joined ? 'Leave' : 'Join'}</button></div>
    ${g.joined ? `<form class="row" id="pf" style="margin:14px 0"><input name="body" maxlength="800" placeholder="Share something with the group..." required aria-label="Post to group" /><button class="btn primary sm">Post</button></form>` : '<p class="sm muted" style="margin:14px 0">Join to post.</p>'}
    <div>${g.posts.map((p) => `<div class="list-item" style="align-items:flex-start">${avatar(p.author, 36)}<div><b>${esc(p.author?.name)}</b> <span class="xs dim">${timeAgo(p.at)}</span><div class="sm">${esc(p.body)}</div></div></div>`).join('') || '<p class="muted sm">No posts yet.</p>'}</div>`;
    $('#jn').onclick = async () => { await api(`/groups/${id}/join`, { method: 'POST' }); toast(g.joined ? 'Left the group' : 'Joined!'); const cur = sel; reload(); };
    $('#pf')?.addEventListener('submit', async (e) => { e.preventDefault(); try { await api(`/groups/${id}/posts`, { method: 'POST', body: { body: new FormData(e.target).get('body') } }); open(id); } catch (err) { toast(err.message, 'err'); } });
  };
  $$('[data-g]', root).forEach((b) => b.addEventListener('click', () => open(b.dataset.g)));
}
