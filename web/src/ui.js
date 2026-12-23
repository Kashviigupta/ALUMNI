// Small UI toolkit: escaping, formatting, avatars, toasts, modal.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const initials = (n) => String(n || '?').replace(/^Dr\.\s*/, '').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
// In the browser-only demo there is no server to load photos from, so the demo store supplies them.
const photoSrc = (k) => (import.meta.env.VITE_STATIC ? globalThis.demoPhoto?.(k) || '' : `/api/photos/${encodeURIComponent(k)}`);
export const avatar = (u, size = 40) => u?.photo ? `<img class="avatar" style="--s:${size}px" src="${photoSrc(u.photo)}" alt="" loading="lazy" />` : `<span class="avatar" style="--s:${size}px;--h:${u?.avatarHue ?? 260}" aria-hidden="true">${esc(initials(u?.name))}</span>`;

export const timeAgo = (t) => {
  const d = Date.now() - t; const m = Math.floor(d / 60000);
  if (m < 1) return 'just now'; if (m < 60) return `${m}m ago`; const h = Math.floor(m / 60); if (h < 24) return `${h}h ago`;
  const dd = Math.floor(h / 24); return dd < 30 ? `${dd}d ago` : new Date(t).toLocaleDateString('en', { month: 'short', day: 'numeric' });
};
export const fmtDate = (t) => new Date(t).toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' });
export const fmtTime = (t) => new Date(t).toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' });
export const inr = (n) => (n >= 100000 ? `INR ${(n / 100000).toFixed(1)}L` : `INR ${Number(n).toLocaleString('en-IN')}`);

export function toast(msg, kind = 'ok') {
  const el = document.createElement('div'); el.className = `toast ${kind}`; el.setAttribute('role', 'status');
  el.innerHTML = `<span class="dot"></span>${esc(msg)}`; document.getElementById('toasts').append(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 3800);
}

const open = new Set();
export const closeModals = () => [...open].forEach((f) => f());
export function modal(html, { title = '', wide = false } = {}) {
  const prev = document.activeElement;
  const wrap = document.createElement('div'); wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="modal glass ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><button class="icon-btn modal-x" aria-label="Close">&times;</button>${html}</div>`;
  document.body.append(wrap); document.body.classList.add('noscroll');
  const close = () => { wrap.remove(); document.body.classList.remove('noscroll'); prev?.focus?.(); document.removeEventListener('keydown', onKey); open.delete(close); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey); open.add(close);
  wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) close(); });
  $('.modal-x', wrap).addEventListener('click', close);
  const first = $('input,textarea,select,button:not(.modal-x)', wrap); first?.focus();
  return { el: wrap, close };
}

export const icons = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
  device: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  send: '<path d="M4 11.5L20 4l-6 16-3-7zM11 13l9-9"/>',
  trend: '<path d="M4 17l5.5-6 4 3.5L20 7M15 7h5v5"/>',
  pulse: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  dots: '<circle cx="6" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18" cy="12" r="1"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>',
  book: '<path d="M4 5.5C6 4 9 4 12 6c3-2 6-2 8-.5V19c-2-1.5-5-1.5-8 .5-3-2-6-2-8-.5zM12 6v13"/>',
  home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6"/>',
  spark: '<path d="M12 3l2.2 6.3L21 12l-6.8 2.7L12 21l-2.2-6.3L3 12l6.8-2.7z"/>',
  route: '<circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8 18h7a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h7"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  msg: '<path d="M3 6l9 7 9-7M3 6v12h18V6z"/>',
  brief: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3M3 13h18"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  flask: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  heart: '<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  rocket: '<path d="M5 19c0-4 2-6 4-8m4-7c4 0 7 3 7 7-3 4-6 6-9 7l-3-3c1-3 3-6 5-11zM4 20l3-1-2-2z"/>',
  grad: '<path d="M2 9l10-5 10 5-10 5zM6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5"/>',
  logout: '<path d="M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4M15 8l4 4-4 4M19 12H9"/>',
};
export const icon = (n, s = 20) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[n] || ''}</svg>`;

// Apply an institution's brand to the whole UI (colors cascade through CSS variables).
// Light, dark or follow the device. theme.js stores the choice and applies it.
const isDark = () => document.documentElement.dataset.theme === 'dark';
export const themePick = () => `<div class="theme-pick" role="group" aria-label="Theme">${[['light', 'Light', 'sun'], ['dark', 'Dark', 'moon'], ['auto', 'Device', 'device']].map(([k, t, i]) => `<button type="button" data-theme-set="${k}" aria-pressed="${window.theme.get() === k}">${icon(i, 17)}${t}</button>`).join('')}</div>`;
export const themeToggle = () => `<button type="button" class="icon-btn" data-theme-toggle aria-label="Switch between light and dark theme" title="Light or dark theme">${icon(isDark() ? 'sun' : 'moon', 19)}</button>`;
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-theme-set], [data-theme-toggle]'); if (b) window.theme.set(b.dataset.themeSet || (isDark() ? 'light' : 'dark'));
});
window.addEventListener('themechange', () => {
  $$('[data-theme-set]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.themeSet === window.theme.get()));
  $$('[data-theme-toggle]').forEach((x) => { x.innerHTML = icon(isDark() ? 'sun' : 'moon', 19); });
});
export function applyBrand(inst) {
  const r = document.documentElement.style;
  const brand = inst?.colors?.brand || '#01d476'; const b2 = inst?.colors?.brand2 || '#0a9bf5';
  r.setProperty('--brand', brand); r.setProperty('--brand-2', b2);
  r.setProperty('--brand-rgb', hexToRgb(brand).join(',')); r.setProperty('--brand2-rgb', hexToRgb(b2).join(','));
  const c = hexToRgb(brand); const towards = (to, bg, min) => { let x = c; for (let k = 0; k < 40 && contrast(x, bg) < min; k++) x = x.map((v) => Math.round(v + (to - v) * 0.06)); return `rgb(${x.join(',')})`; };
  r.setProperty('--brand-ink-l', towards(0, [241, 241, 244], 5)); r.setProperty('--brand-ink-d', towards(255, [45, 46, 52], 5)); r.setProperty('--brand-lt', towards(255, [33, 33, 33], 5)); r.setProperty('--on-brand', contrast(c, [255, 255, 255]) >= 4.5 ? '#fff' : '#0c1712');
  window.dispatchEvent(new CustomEvent('brandchange', { detail: { brand, b2 } }));
}
const lum = (c) => c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
export function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

export const logoMark = (inst, size = 36) => inst?.logo
  ? `<img class="logo-img" style="--s:${size}px" src="${esc(inst.logo)}" alt="" />`
  : `<span class="logo-glyph" style="--s:${size}px">${esc(inst?.glyph || 'A')}</span>`;

export function skeleton(n = 3) { return Array.from({ length: n }, () => '<div class="skel"></div>').join(''); }
export const emptyState = (t, s = '') => `<div class="empty"><div class="empty-orb"></div><strong>${esc(t)}</strong><span>${esc(s)}</span></div>`;
export const chips = (arr, cls = '') => (arr || []).map((x) => `<span class="chip ${cls}">${esc(x)}</span>`).join('');
export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Count-up animation for hero numbers.
export function countUp(el, to, { dur = 1200, prefix = '' } = {}) {
  if (reducedMotion()) { el.textContent = prefix + to.toLocaleString('en-IN'); return; }
  const t0 = performance.now();
  const step = (t) => { const p = Math.min(1, (t - t0) / dur); el.textContent = prefix + Math.round(to * (1 - Math.pow(1 - p, 3))).toLocaleString('en-IN'); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

// 3D tilt + light sheen on cards
export function enableTilt(root = document, sel = '.tilt') {
  if (reducedMotion()) return;
  $$(sel, root).forEach((el) => {
    el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width; const y = (e.clientY - r.top) / r.height; el.style.transform = `perspective(800px) rotateX(${(0.5 - y) * 9}deg) rotateY(${(x - 0.5) * 11}deg) translateY(-3px)`; el.style.setProperty('--mx', `${x * 100}%`); el.style.setProperty('--my', `${y * 100}%`); });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}
// Scroll-triggered reveal
export function revealOnScroll(root = document) {
  const els = $$('.reveal', root);
  if (!('IntersectionObserver' in window) || reducedMotion()) { els.forEach((e) => e.classList.add('in')); return () => {}; }
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  els.forEach((e) => io.observe(e)); return () => io.disconnect();
}
