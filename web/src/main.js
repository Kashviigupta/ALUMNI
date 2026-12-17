import './styles.css';
import { api, session } from './api.js';
import { state, ROLE_LABEL } from './state.js';
import { $, $$, esc, icon, logoMark, applyBrand, toast, modal, avatar, reducedMotion } from './ui.js';
import { DEFAULT_BRAND } from './state.js';

const app = document.getElementById('app');
let cleanup = null; let shellMounted = false; let unreadTimer = null; let navToken = 0;

// ----- route table: [regex, loader, {app, roles}] -----
const L = (p) => () => import(`./pages/${p}.js`);
const routes = [
  [/^\/$/, L('landing'), {}],
  [/^\/login$/, L('auth'), { mode: 'login' }],
  [/^\/register$/, L('auth'), { mode: 'register' }],
  [/^\/onboard$/, L('onboard'), {}],
  [/^\/portal\/([\w-]+)$/, L('portal'), {}],
  [/^\/app$/, L('dashboard'), { app: true, title: 'Home' }],
  [/^\/app\/directory$/, L('directory'), { app: true, title: 'Alumni Directory' }],
  [/^\/app\/directory\/([\w-]+)$/, L('profile'), { app: true, title: 'Profile' }],
  [/^\/app\/mentors$/, L('mentors'), { app: true, title: 'Mentorship & Office Hours' }],
  [/^\/app\/similar$/, L('similar'), { app: true, title: 'Seniors Who Were Like Me', roles: ['student', 'alumni'] }],
  [/^\/app\/roadmap$/, L('roadmap'), { app: true, title: 'My AI Roadmap', roles: ['student'] }],
  [/^\/app\/pathways$/, L('pathways'), { app: true, title: 'Career Pathway Explorer' }],
  [/^\/app\/insights$/, L('blog'), { app: true, title: 'Insights' }],
  [/^\/app\/ask$/, L('ask'), { app: true, title: 'Ask an Alum' }],
  [/^\/app\/projects$/, L('projects'), { app: true, title: 'Project Showcase' }],
  [/^\/app\/faculty$/, L('faculty'), { app: true, title: 'Faculty-Industry Connect' }],
  [/^\/app\/jobs$/, L('jobs'), { app: true, title: 'Jobs, Internships & Referrals' }],
  [/^\/app\/events$/, L('events'), { app: true, title: 'Events & Reunions' }],
  [/^\/app\/community$/, L('community'), { app: true, title: 'Communities' }],
  [/^\/app\/messages(?:\/([\w-]+))?$/, L('messages'), { app: true, title: 'Messages' }],
  [/^\/app\/impact$/, L('impact'), { app: true, title: 'Wall of Impact' }],
  [/^\/app\/network$/, L('network'), { app: true, title: 'Alumni Universe' }],
  [/^\/app\/admin$/, L('admin'), { app: true, title: 'Analytics & Admin', roles: ['admin'] }],
  [/^\/app\/settings$/, L('settings'), { app: true, title: 'Settings & Privacy' }],
];

export const nav = (p) => { if (location.hash === `#${p}`) route(); else location.hash = p; };
window.nav = nav;

function parse() {
  const raw = location.hash.slice(1) || '/'; const [path, qs] = raw.split('?');
  return { path, query: Object.fromEntries(new URLSearchParams(qs || '')) };
}

async function route() {
  const token = ++navToken; const { path, query } = parse();
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  closeAssistant();
  const hit = routes.map(([re, loader, meta]) => ({ m: path.match(re), loader, meta })).find((r) => r.m);
  if (!hit) { return renderNotFound(); }
  if (hit.meta.app) {
    if (!session.token) { return nav(`/login?next=${encodeURIComponent(path)}`); }
    if (!state.user) { try { await loadMe(); } catch { session.token = null; return nav('/login'); } }
    if (token !== navToken) return;
    if (hit.meta.roles && !hit.meta.roles.includes(state.user.role)) { toast('That page is not available for your role.', 'err'); return nav('/app'); }
    mountShell(path, hit.meta.title);
    $('#view').innerHTML = '<div class="grid auto-l"><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>';
    document.title = `${hit.meta.title} - ${state.inst.short} Alumniverse`;
  } else {
    unmountShell(); document.title = 'Alumniverse - Your Past Connects to Your Future';
    if (path === '/' || path === '/login' || path === '/register' || path === '/onboard') applyBrand(DEFAULT_BRAND);
  }
  try {
    const mod = await hit.loader(); if (token !== navToken) return;
    const root = hit.meta.app ? $('#view') : app; if (hit.meta.app) root.innerHTML = ''; else app.innerHTML = '';
    root.classList.add('page-in');
    const c = await mod.default({ root, params: hit.m.slice(1), query, mode: hit.meta.mode, nav, state, reload: route });
    if (token !== navToken) { c?.(); return; }
    cleanup = typeof c === 'function' ? c : null;
    if (!hit.meta.app) window.scrollTo(0, 0); else { window.scrollTo(0, 0); $('.side')?.classList.remove('open'); }
  } catch (e) {
    console.error(e);
    (hit.meta.app ? $('#view') : app).innerHTML = `<div class="empty" style="min-height:50vh"><strong>Something went wrong</strong><span>${esc(e.message || 'Please try again.')}</span><button class="btn" onclick="location.reload()">Reload</button></div>`;
  }
}

function renderNotFound() { unmountShell(); app.innerHTML = '<div class="auth-wrap"><div class="glass auth-card col" style="text-align:center"><h2 class="grad-text">Lost in space</h2><p class="muted">That page does not exist.</p><a class="btn primary" href="#/">Back to Alumniverse</a></div></div>'; }

export async function loadMe() {
  const d = await api('/me'); state.user = d.user; state.inst = d.institution; applyBrand(d.institution);
}
export async function afterAuth(data) {
  session.token = data.token; state.user = data.user; state.inst = data.institution; applyBrand(data.institution);
}
export function logout() { session.token = null; state.user = null; state.inst = null; shellMounted = false; clearInterval(unreadTimer); nav('/'); }

// ----- shell -----
const NAV = {
  student: [['Overview', [['/app', 'home', 'Home'], ['/app/directory', 'users', 'Alumni Directory'], ['/app/similar', 'heart', 'Seniors Like Me'], ['/app/mentors', 'spark', 'Mentors & Office Hours']]], ['Grow', [['/app/roadmap', 'route', 'My AI Roadmap'], ['/app/pathways', 'globe', 'Career Pathways'], ['/app/insights', 'spark', 'Insights & News'], ['/app/ask', 'chat', 'Ask an Alum'], ['/app/jobs', 'brief', 'Jobs & Referrals'], ['/app/projects', 'flask', 'Project Showcase']]], ['Community', [['/app/events', 'cal', 'Events'], ['/app/community', 'grid', 'Communities'], ['/app/messages', 'msg', 'Messages'], ['/app/impact', 'star', 'Wall of Impact'], ['/app/network', 'globe', 'Alumni Universe']]]],
  alumni: [['Overview', [['/app', 'home', 'Home'], ['/app/mentors', 'spark', 'Requests & Office Hours'], ['/app/directory', 'users', 'Batchmates & Directory'], ['/app/similar', 'heart', 'Peers Like Me']]], ['Give back', [['/app/insights', 'spark', 'Write & Insights'], ['/app/ask', 'chat', 'Ask an Alum'], ['/app/jobs', 'brief', 'Post Jobs & Refer'], ['/app/faculty', 'grad', 'Faculty Connect'], ['/app/projects', 'flask', 'Student Projects'], ['/app/pathways', 'globe', 'Career Pathways']]], ['Community', [['/app/events', 'cal', 'Events'], ['/app/community', 'grid', 'Chapters & Circles'], ['/app/messages', 'msg', 'Messages'], ['/app/impact', 'star', 'Wall of Impact'], ['/app/network', 'globe', 'Alumni Universe']]]],
  faculty: [['Overview', [['/app', 'home', 'Home'], ['/app/faculty', 'grad', 'Faculty-Industry Connect'], ['/app/directory', 'users', 'Industry Directory']]], ['Teach', [['/app/projects', 'flask', 'Projects to Guide'], ['/app/pathways', 'globe', 'Career Pathways'], ['/app/insights', 'spark', 'Insights & News'], ['/app/ask', 'chat', 'Ask an Alum'], ['/app/events', 'cal', 'Guest Lecture Calendar']]], ['Community', [['/app/community', 'grid', 'Communities'], ['/app/messages', 'msg', 'Messages'], ['/app/impact', 'star', 'Wall of Impact'], ['/app/network', 'globe', 'Alumni Universe']]]],
  admin: [['Overview', [['/app', 'home', 'Home'], ['/app/admin', 'shield', 'Analytics & Admin'], ['/app/directory', 'users', 'Directory']]], ['Run', [['/app/events', 'cal', 'Events'], ['/app/community', 'grid', 'Chapters & Circles'], ['/app/projects', 'flask', 'Project Approvals'], ['/app/faculty', 'grad', 'Faculty Requests'], ['/app/jobs', 'brief', 'Jobs']]], ['Community', [['/app/insights', 'spark', 'Insights & News'], ['/app/messages', 'msg', 'Messages'], ['/app/impact', 'star', 'Wall of Impact'], ['/app/network', 'globe', 'Alumni Universe'], ['/app/pathways', 'globe', 'Career Pathways']]]],
};

function mountShell(path, title) {
  if (!shellMounted || !$('.shell')) {
    app.innerHTML = `<div class="ambient"></div><div class="shell">
      <aside class="side" id="side" aria-label="Main navigation"></aside>
      <div class="main"><header class="topbar"><button class="icon-btn burger" aria-label="Open menu" id="burger">${icon('grid')}</button><h1 id="ptitle"></h1><span class="grow"></span><a class="icon-btn" href="#/app/messages" aria-label="Messages" id="msgbtn">${icon('msg')}</a><button class="icon-btn" id="me-btn" aria-label="Account menu"></button></header><main id="main"><div id="view"></div></main></div></div>
      <button class="assistant-fab" id="afab" aria-label="Open AI career assistant" title="AI career assistant">${icon('spark', 26)}</button>
      <div class="assistant-panel glass" id="apanel" role="dialog" aria-label="AI career assistant"></div>`;
    shellMounted = true; $('#burger').onclick = () => $('#side').classList.toggle('open');
    $('#afab').onclick = toggleAssistant; initAssistant(); startUnread();
    $('#me-btn').onclick = accountMenu;
  }
  renderSide(path); $('#ptitle').textContent = title;
  $('#me-btn').innerHTML = avatar(state.user, 38);
}
function unmountShell() { shellMounted = false; clearInterval(unreadTimer); }

function renderSide(path) {
  const groups = NAV[state.user.role];
  $('#side').innerHTML = `
    <button class="portal-switch" id="psw" aria-label="Switch institution portal">${logoMark(state.inst, 40)}<span class="grow"><span class="nm">${esc(state.inst.short)}</span><br/><span class="sm">${esc(ROLE_LABEL[state.user.role])} - switch portal</span></span>${icon('arrow', 16)}</button>
    ${groups.map(([g, items]) => `<div class="group">${g}</div>${items.map(([p, ic, label]) => `<a class="item ${path === p || (p !== '/app' && path.startsWith(p + '/')) ? 'on' : ''}" href="#${p}" ${path === p ? 'aria-current="page"' : ''}>${icon(ic, 19)}<span>${label}</span>${p === '/app/messages' ? '<span class="pill" id="msgpill" hidden></span>' : ''}</a>`).join('')}`).join('')}
    <div class="grow"></div>
    <a class="item ${path === '/app/settings' ? 'on' : ''}" href="#/app/settings">${icon('settings', 19)}<span>Settings & Privacy</span></a>
    <button class="item" style="border:0;background:none;text-align:left;cursor:pointer" id="logout">${icon('logout', 19)}<span>Sign out</span></button>`;
  $('#psw').onclick = portalSwitcher; $('#logout').onclick = logout;
  $$('#side a.item').forEach((a) => a.addEventListener('click', () => $('#side').classList.remove('open')));
}

function accountMenu() {
  const u = state.user;
  const m = modal(`<div class="col"><div class="row">${avatar(u, 54)}<div><h3>${esc(u.name)}</h3><div class="muted sm">${esc(ROLE_LABEL[u.role])} at ${esc(state.inst.name)}</div></div></div>${u.verified ? '' : '<span class="chip warn">Awaiting verification by the Alumni Cell</span>'}<a class="btn" href="#/app/settings">Settings & privacy</a><button class="btn danger" id="lo">Sign out</button></div>`, { title: 'Account' });
  $('#lo', m.el).onclick = () => { m.close(); logout(); };
}

// Switch between institution portals with a branded wipe transition
async function portalSwitcher(ev) {
  let list = state.institutions; if (!list.length) list = state.institutions = await api('/institutions');
  const m = modal(`<h3 style="margin-bottom:6px">Switch portal</h3><p class="muted sm" style="margin-bottom:16px">Each institution has its own branding, community and data.</p><div class="col">${list.map((i) => `<button class="portal-card" data-slug="${esc(i.slug)}" style="--c1:${hexRgb(i.colors.brand)};--c2:${hexRgb(i.colors.brand2)}"><div class="row">${logoMark(i, 44)}<div class="grow"><b>${esc(i.name)}</b><div class="muted sm">${esc(i.tagline)}</div></div>${i.id === state.inst.id ? '<span class="chip good">Current</span>' : ''}</div></button>`).join('')}</div><p class="fab-note" style="margin-top:12px">Demo accounts jump straight to the matching persona in the other portal. Real accounts belong to one institution.</p>`, { title: 'Switch portal' });
  $$('.portal-card', m.el).forEach((b) => b.addEventListener('click', async () => {
    const slug = b.dataset.slug; if (slug === state.inst.slug) return m.close();
    try {
      const d = await api('/auth/switch', { method: 'POST', body: { instSlug: slug } });
      brandWipe(ev?.clientX, ev?.clientY); m.close();
      setTimeout(async () => { await afterAuth(d); shellMounted = false; toast(`Welcome to ${d.institution.short}`); nav('/app'); route(); }, 350);
    } catch (e) { if (e.status === 403) { m.close(); toast('Opening the public portal. Sign in there with your own account.'); nav(`/portal/${slug}`); } else toast(e.message, 'err'); }
  }));
}
const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`; };
export function brandWipe(x = innerWidth / 2, y = innerHeight / 2) { if (reducedMotion()) return; const el = document.createElement('div'); el.className = 'brand-transition'; el.style.setProperty('--x', `${x}px`); el.style.setProperty('--y', `${y}px`); document.body.append(el); setTimeout(() => el.remove(), 1000); }

// ----- unread badge -----
function startUnread() {
  clearInterval(unreadTimer);
  const tick = async () => { try { const c = await api('/conversations'); const n = c.reduce((s, x) => s + x.unread, 0); const p = $('#msgpill'); if (p) { p.hidden = !n; p.textContent = n; } const b = $('#msgbtn'); if (b) { $('.badge-dot', b)?.remove(); if (n) b.insertAdjacentHTML('beforeend', `<span class="badge-dot">${n}</span>`); } } catch { /* offline */ } };
  tick(); unreadTimer = setInterval(tick, 12000);
}

// ----- AI assistant (retrieval-grounded over Ask an Alum answers) -----
function initAssistant() {
  $('#apanel').innerHTML = `<div class="row between" style="padding:14px 16px;border-bottom:1px solid var(--line)"><div class="row">${icon('spark')}<div><b>Career assistant</b><div class="xs dim">Answers only from alumni posts - with sources</div></div></div><button class="icon-btn" id="aclose" aria-label="Close assistant">&times;</button></div>
  <div class="msgs" id="amsgs"><div class="bubble">Hi ${esc(state.user.name.split(' ')[0])}! Ask me about placements, GATE, MS abroad, startups... I search what alumni have already answered and show you who said it.</div></div>
  <div class="row wrap" style="padding:0 14px 8px;gap:6px">${['How do I prepare for placements?', 'Should I do GATE?', 'How to start MS abroad prep?'].map((q) => `<button class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
  <form class="composer" id="aform"><input id="ain" placeholder="Ask anything about your career..." maxlength="400" autocomplete="off" aria-label="Ask the assistant" /><button class="btn primary sm" type="submit">Ask</button></form>`;
  $('#aclose').onclick = closeAssistant;
  $$('#apanel [data-q]').forEach((b) => b.addEventListener('click', () => { $('#ain').value = b.dataset.q; $('#aform').requestSubmit(); }));
  $('#aform').addEventListener('submit', async (e) => {
    e.preventDefault(); const inp = $('#ain'); const q = inp.value.trim(); if (!q) return; inp.value = '';
    const box = $('#amsgs'); box.insertAdjacentHTML('beforeend', `<div class="bubble me">${esc(q)}</div><div class="bubble" id="athink">Thinking<span class="dim"> ...</span></div>`); box.scrollTop = 1e6;
    try {
      const r = await api('/assistant', { method: 'POST', body: { message: q } }); $('#athink').remove();
      box.insertAdjacentHTML('beforeend', `<div class="bubble">${esc(r.answer)}${r.grounded ? `<small>Grounded in ${r.sources.length} alumni answer${r.sources.length > 1 ? 's' : ''} - confidence ${r.confidence}%</small>` : ''}${r.sources.map((s, i) => `<a class="src" href="#/app/ask">From ${esc(r.authors[i]?.name || 'an alum')}: "${esc(s.title)}"</a>`).join('')}${r.suggested?.length ? `<div class="row wrap" style="margin-top:8px">${r.suggested.map((id) => `<a class="chip brand" href="#/app/directory/${esc(id)}">Connect with an alum</a>`).join('')}</div>` : ''}</div>`);
    } catch (err) { $('#athink')?.remove(); box.insertAdjacentHTML('beforeend', `<div class="bubble">${esc(err.message)}</div>`); }
    box.scrollTop = 1e6;
  });
}
function toggleAssistant() { const p = $('#apanel'); p.classList.toggle('open'); if (p.classList.contains('open')) $('#ain').focus(); }
function closeAssistant() { $('#apanel')?.classList.remove('open'); }

// ----- boot -----
window.addEventListener('hashchange', route);
(async () => { applyBrand(DEFAULT_BRAND); if (session.token) { try { await loadMe(); } catch { session.token = null; } } route(); })();
