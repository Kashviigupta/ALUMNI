import { api } from '../api.js';
import { esc, $, $$, icon, chips, emptyState, enableTilt } from '../ui.js';
import { personCard, openRequestModal, pageHead } from './_shared.js';
import { createGalaxy } from '../three/galaxy.js';
import { CLUSTER_NAMES } from '../state.js';

export default async function directory({ root, state, nav }) {
  const f = { q: '', branch: '', city: '', batch: '', cluster: '', help: '' }; let view = 'grid'; let galaxy = null; let net = null; let timer;
  root.innerHTML = `${pageHead('Verified Alumni Directory', 'Search by batch, branch, company, city and skills. Every alum is verified by the Alumni Cell and listed with consent.', `<div class="tabs" role="tablist"><button class="tab on" data-v="grid" role="tab">${icon('grid', 16)} Cards</button><button class="tab" data-v="galaxy" role="tab">${icon('globe', 16)} Galaxy</button></div>`)}
  <div class="filters" id="flt"><div class="search"><span>${icon('search', 18)}</span><input id="q" placeholder="Search name, company, skill, city..." aria-label="Search alumni" /></div>
    <select id="branch" aria-label="Branch"><option value="">All branches</option></select><select id="city" aria-label="City"><option value="">All cities</option></select><select id="batch" aria-label="Batch"><option value="">All batches</option></select><select id="cluster" aria-label="Path"><option value="">Any career path</option>${Object.entries(CLUSTER_NAMES).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select><select id="help" aria-label="How they can help"><option value="">Any help</option>${['Mentor', 'Review resumes', 'Mock interviews', 'Guest lecture', 'Post jobs', 'Refer candidates', '15-min calls', 'Answer questions'].map((h) => `<option>${h}</option>`).join('')}</select></div>
  <div class="row between" style="margin-bottom:14px"><span class="stat-pill" id="count"></span><button class="btn sm ghost" id="clear">Clear filters</button></div><div id="out"></div>`;
  const fill = (id, items, key) => { const el = $(`#${id}`); const keep = el.value; el.innerHTML = el.options[0].outerHTML + items.map((x) => `<option value="${esc(x.name)}">${esc(x.name)} (${x.count})</option>`).join(''); el.value = keep; };
  let facetsDone = false;
  const load = async () => {
    const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)); qs.set('limit', '60');
    const d = await api(`/directory?${qs}`);
    if (!facetsDone) { const all = await api('/directory?limit=1'); fill('branch', all.facets.branch); fill('city', all.facets.city); fill('batch', all.facets.batch.sort((a, b) => b.name - a.name)); facetsDone = true; }
    $('#count').textContent = `${d.total} verified alumni`;
    const out = $('#out'); galaxy?.dispose(); galaxy = null;
    if (!d.items.length) { out.innerHTML = emptyState('No alumni match', 'Try removing a filter.'); return; }
    if (view === 'grid') {
      out.innerHTML = `<div class="grid auto-l stagger">${d.items.map((u) => personCard(u, { extra: `<div class="reasons">${chips((u.help || []).slice(0, 2), 'brand')}${chips((u.skills || []).slice(0, 2))}</div><div class="row between xs muted" style="margin-top:12px"><span>${u.hoursLeft > 0 ? `${u.hoursLeft}h left this month` : 'At limit - micro calls only'}</span><span>${u.rating ? `${u.rating.toFixed(1)} rating` : ''}</span></div>`, actions: state.user.role === 'student' ? `<button class="btn primary sm" data-req="${esc(u.id)}">Request</button><a class="btn sm" href="#/app/directory/${esc(u.id)}">Journey</a>` : `<a class="btn sm" href="#/app/directory/${esc(u.id)}">View profile</a><a class="btn sm ghost" href="#/app/messages/${esc(u.id)}">Message</a>` })).join('')}</div>`;
      $$('[data-req]', out).forEach((b) => b.addEventListener('click', () => openRequestModal(d.items.find((x) => x.id === b.dataset.req))));
      enableTilt(out);
    } else {
      out.innerHTML = `<div class="stage" id="gs" style="height:min(640px,70vh)"><div class="legend"><span><i style="background:var(--brand-2)"></i>Alumni</span><span><i style="background:var(--brand)"></i>Students</span><span><i style="background:#fbbf24"></i>Faculty</span><span>Cluster = department - click a star to open a profile</span></div></div>`;
      net ||= await api('/network'); const keep = new Set(d.items.map((x) => x.id));
      const nodes = net.nodes.filter((n) => n.role !== 'alumni' || keep.has(n.id)).map((n) => ({ id: n.id, role: n.role, group: n.branch || 'Other', name: n.name, points: n.points, sub: n.role === 'alumni' ? `${n.company || ''} - '${String(n.batch).slice(2)} ${n.branch}` : `${n.role === 'student' ? 'Student' : 'Faculty'} - ${n.branch}` }));
      const ids = new Set(nodes.map((n) => n.id));
      galaxy = createGalaxy($('#gs'), { mode: 'network', data: { nodes, edges: net.edges.filter((e) => ids.has(e.a) && ids.has(e.b)) }, onPick: (n) => n.role === 'alumni' && nav(`/app/directory/${n.id}`) });
    }
  };
  $$('[data-v]', root).forEach((t) => t.addEventListener('click', () => { view = t.dataset.v; $$('[data-v]', root).forEach((x) => x.classList.toggle('on', x === t)); load(); }));
  $('#flt').addEventListener('input', (e) => { f[e.target.id] = e.target.value; clearTimeout(timer); timer = setTimeout(load, e.target.id === 'q' ? 250 : 0); });
  $('#clear').onclick = () => { Object.keys(f).forEach((k) => { f[k] = ''; const el = $(`#${k}`); if (el) el.value = ''; }); load(); };
  await load();
  return () => { galaxy?.dispose(); clearTimeout(timer); };
}
