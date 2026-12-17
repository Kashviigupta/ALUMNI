import { api } from '../api.js';
import { esc, $, $$, avatar, icon, emptyState } from '../ui.js';
import { pageHead } from './_shared.js';
import { renderSankey } from './_sankey.js';

export default async function pathways({ root, state }) {
  let branch = ''; let selected = null;
  root.innerHTML = `${pageHead('Career Pathway Explorer', 'Where do graduates actually go? Trace a path from branch to first step, career stage and location - then click any step to message the alumni on it.')}
  <div class="tabs" id="br" style="margin-bottom:16px"></div><div class="grid g3" style="grid-template-columns:2fr 1fr;align-items:start"><div class="card"><div id="sk"></div></div><div class="card" id="pside"></div></div>`;
  const load = async () => {
    const d = await api(`/pathways${branch ? `?branch=${encodeURIComponent(branch)}` : ''}`);
    $('#br').innerHTML = ['', ...d.branches].map((b) => `<button class="tab ${b === branch ? 'on' : ''}" data-b="${esc(b)}">${b || 'All branches'}</button>`).join('');
    $$('#br .tab').forEach((t) => t.addEventListener('click', () => { branch = t.dataset.b; selected = null; load(); }));
    if (!d.total) { $('#sk').innerHTML = emptyState('No alumni on record for this branch yet'); $('#pside').innerHTML = ''; return; }
    const draw = () => renderSankey($('#sk'), d, { selected, onNode: (n) => { selected = n.id; show(n); draw(); } });
    const show = (n) => { $('#pside').innerHTML = `<h3>${esc(n.name)}</h3><p class="sub">${n.count} of ${d.total} alumni (${Math.round(n.count / d.total * 100)}%)${n.avgMonthsToPromotion ? ` - first promotion after about ${Math.round(n.avgMonthsToPromotion / 12 * 10) / 10} years` : ''}</p><div style="margin-top:12px">${n.alumni.map((a) => `<div class="list-item">${avatar(a, 38)}<div class="grow"><a href="#/app/directory/${esc(a.id)}"><b>${esc(a.name)}</b></a><div class="xs muted">${esc(a.title)} - ${esc(a.company)}</div></div><a class="btn sm" href="#/app/messages/${esc(a.id)}">Message</a></div>`).join('')}</div>`; };
    draw(); $('#pside').innerHTML = `<h3>Pick a step</h3><p class="sub">Click any block in the flow to see how many alumni took it and who they are.</p><p class="xs dim" style="margin-top:12px">Pathways are built from ${d.total} verified alumni career histories. Hover to trace a flow.</p>`;
  };
  await load();
}
