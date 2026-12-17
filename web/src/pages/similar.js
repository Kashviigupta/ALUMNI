import { api } from '../api.js';
import { esc, $, $$, icon, chips, enableTilt, emptyState } from '../ui.js';
import { personCard, openRequestModal, pageHead } from './_shared.js';

export default async function similar({ root, state, reload }) {
  const d = await api('/match/similar'); const me = state.user;
  root.innerHTML = `${pageHead('Seniors Who Were Like Me', 'Branch is only part of the story. We match on where you started - hometown, first-generation, schooling, career switches - because you relate most to someone with a similar start.')}
  <div class="card" style="margin-bottom:20px"><div class="row between wrap"><div><h3>Your background tags</h3><p class="sub">Shared with consent. Only used for matching - never shown publicly.</p></div><a class="btn sm" href="#/app/settings">Edit</a></div><div class="row wrap" style="margin-top:12px">${d.mine.length ? chips(d.mine, 'brand') : '<span class="muted sm">Add tags in Settings to get sharper matches.</span>'}</div></div>
  ${d.items.length ? `<div class="grid auto-l stagger">${d.items.map((u) => personCard(u, { extra: `<p class="sm muted" style="margin-top:12px">${esc(u.bio || '')}</p><div class="reasons">${u.reasons.map((r) => `<span class="chip ${r.startsWith('Shares') ? 'good' : 'brand'}">${esc(r)}</span>`).join('')}</div>`, actions: me.role === 'student' ? `<button class="btn primary sm" data-req="${esc(u.id)}">Request</button><a class="btn sm" href="#/app/directory/${esc(u.id)}">Their journey</a>` : `<a class="btn sm" href="#/app/directory/${esc(u.id)}">Profile</a>` })).join('')}</div>` : emptyState('No matches yet')}`;
  $$('[data-req]', root).forEach((b) => b.addEventListener('click', () => openRequestModal(d.items.find((x) => x.id === b.dataset.req), { onDone: reload }))); enableTilt(root);
}
