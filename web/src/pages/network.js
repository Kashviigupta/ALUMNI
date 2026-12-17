import { api } from '../api.js';
import { esc, $, $$, icon, chips } from '../ui.js';
import { pageHead } from './_shared.js';
import { createGalaxy } from '../three/galaxy.js';
import { createGlobe } from '../three/globe.js';

export default async function network({ root, nav }) {
  const net = await api('/network'); let cur = null; let tab = 'galaxy';
  root.innerHTML = `${pageHead('Alumni Universe', 'An interactive view of everyone in your community. Stars are people, clusters are departments, glowing lines are mentoring, guidance and shared groups.', `<div class="tabs"><button class="tab on" data-t="galaxy">${icon('spark', 16)} Alumni Galaxy</button><button class="tab" data-t="globe">${icon('globe', 16)} Global network</button></div>`)}
  <div class="stage" id="st" style="height:min(680px,72vh)"></div><div class="row wrap" style="margin-top:14px" id="chips"></div>`;
  const show = (t) => {
    cur?.(); cur = null; tab = t; $$('[data-t]', root).forEach((b) => b.classList.toggle('on', b.dataset.t === t)); const st = $('#st'); $$('canvas,.node-tip,.legend', st).forEach((e) => e.remove());
    if (t === 'galaxy') {
      st.insertAdjacentHTML('beforeend', '<div class="legend"><span><i style="background:var(--brand-2)"></i>Alumni</span><span><i style="background:var(--brand)"></i>Students</span><span><i style="background:#fbbf24"></i>Faculty</span><span>Drag to orbit - hover a star - click an alum to open their journey</span></div>');
      const nodes = net.nodes.map((n) => ({ id: n.id, role: n.role, group: n.branch || 'Other', name: n.name, points: n.points, sub: n.role === 'alumni' ? `${n.company || ''} - '${String(n.batch).slice(2)} ${n.branch}` : `${n.role === 'student' ? 'Student' : 'Faculty'} - ${n.branch}` }));
      const g = createGalaxy(st, { mode: 'network', data: { nodes, edges: net.edges }, onPick: (n) => n.role === 'alumni' && nav(`/app/directory/${n.id}`) }); cur = () => g.dispose();
      $('#chips').innerHTML = `<span class="stat-pill">${net.nodes.length} people</span><span class="stat-pill">${net.edges.length} connections</span>`;
    } else {
      st.insertAdjacentHTML('beforeend', '<div class="legend"><span><i style="background:#fff"></i>Campus</span><span><i style="background:var(--brand-2)"></i>Alumni city (size = alumni count)</span><span>Drag to rotate - scroll to zoom - click a city</span></div>');
      const g = createGlobe(st, { cities: net.cities, home: net.home, onPick: (c) => nav(`/app/directory?city=${encodeURIComponent(c.city)}`) }); cur = () => g.dispose();
      $('#chips').innerHTML = [...net.cities].sort((a, b) => b.count - a.count).slice(0, 12).map((c) => `<a class="chip brand" href="#/app/directory">${esc(c.city)} - ${c.count}</a>`).join('');
    }
  };
  $$('[data-t]', root).forEach((b) => b.addEventListener('click', () => show(b.dataset.t))); show('galaxy');
  return () => cur?.();
}
