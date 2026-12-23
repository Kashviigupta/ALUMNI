import { esc } from '../ui.js';

const COL_COLORS = ['#8b93b8', '#338ced', '#00a888', '#e76624']; // validated categorical slots, one per stage

// Interactive Sankey: stages left->right, link width = number of alumni. Accessible: nodes are buttons, table alternative below.
export function renderSankey(container, data, { onNode, selected } = {}) {
  const W = 920; const H = 440; const padY = 18; const nodeW = 16; const cols = 4;
  const byCol = Array.from({ length: cols }, () => []); data.nodes.forEach((n) => byCol[n.col].push(n));
  const total = Math.max(1, data.total); const usable = H - padY * 2;
  byCol.forEach((col) => { const gap = 12; const sum = col.reduce((s, n) => s + n.count, 0); const scale = (usable - gap * (col.length - 1)) / Math.max(sum, 1); let y = padY + (usable - (sum * scale + gap * (col.length - 1))) / 2; col.forEach((n) => { n.h = Math.max(6, n.count * scale); n.y = y; n.x = 14 + (n.col * (W - 28 - nodeW - 140)) / (cols - 1); n.out = 0; n.in = 0; y += n.h + gap; }); });
  const byId = new Map(data.nodes.map((n) => [n.id, n]));
  const links = [...data.links].sort((a, b) => byId.get(a.source).y - byId.get(b.source).y || byId.get(a.target).y - byId.get(b.target).y);
  const paths = links.map((l) => {
    const s = byId.get(l.source); const t = byId.get(l.target); if (!s || !t) return '';
    const h = Math.max(1.5, (l.value / s.count) * s.h); const ht = Math.max(1.5, (l.value / t.count) * t.h);
    const y0 = s.y + s.out + h / 2; const y1 = t.y + t.in + ht / 2; s.out += h; t.in += ht; const x0 = s.x + nodeW; const x1 = t.x; const cx = (x0 + x1) / 2;
    return `<path data-s="${s.id}" data-t="${t.id}" d="M${x0},${y0} C${cx},${y0} ${cx},${y1} ${x1},${y1}" stroke="${COL_COLORS[s.col + 1] || '#888'}" stroke-width="${Math.max(1.5, Math.min(h, ht))}" stroke-opacity="0.32"><title>${esc(s.name)} to ${esc(t.name)}: ${l.value} alumni</title></path>`;
  }).join('');
  const nodes = data.nodes.map((n) => `<g class="node ${selected === n.id ? 'sel' : ''}" data-id="${n.id}" tabindex="0" role="button" aria-label="${esc(n.name)}: ${n.count} alumni (${Math.round(n.count / total * 100)}%)"><rect x="${n.x}" y="${n.y}" width="${nodeW}" height="${n.h}" rx="4" fill="${COL_COLORS[n.col]}"/><text x="${n.col === cols - 1 ? n.x - 8 : n.x + nodeW + 8}" y="${n.y + n.h / 2}" dy="0.35em" text-anchor="${n.col === cols - 1 ? 'end' : 'start'}">${esc(n.name)} <tspan fill="var(--text-3)">${n.count}</tspan></text></g>`).join('');
  container.innerHTML = `<svg class="sankey" viewBox="0 0 ${W} ${H}" role="img" aria-label="Career pathway flow from branch to first step to career stage to location" style="width:100%;height:auto;display:block">${paths}${nodes}</svg>
  <div class="row wrap xs muted" style="gap:18px;margin-top:6px">${['Branch', 'First step', 'Career stage', 'Location'].map((t, i) => `<span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;background:${COL_COLORS[i]}"></i>${t}</span>`).join('')}</div>`;
  const svg = container.querySelector('svg');
  const hi = (id) => { svg.querySelectorAll('path').forEach((p) => { const on = !id || p.dataset.s == id || p.dataset.t == id; p.style.strokeOpacity = on ? (id ? 0.7 : 0.32) : 0.05; }); };
  svg.querySelectorAll('.node').forEach((g) => { const id = +g.dataset.id; g.addEventListener('mouseenter', () => hi(id)); g.addEventListener('mouseleave', () => hi(null)); g.addEventListener('focus', () => hi(id)); g.addEventListener('blur', () => hi(null)); const act = () => onNode?.(byId.get(id)); g.addEventListener('click', act); g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } }); });
}
