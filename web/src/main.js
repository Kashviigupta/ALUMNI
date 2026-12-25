import '@fontsource-variable/montserrat';
import '@fontsource-variable/source-sans-3';
import './styles.css';
import { api, session } from './api.js';
import { state, ROLE_LABEL } from './state.js';
import { $, $$, esc, icon, logoMark, applyBrand, toast, modal, avatar, reducedMotion, closeModals, themePick } from './ui.js';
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
  ...['forgot', 'reset', 'verify'].map((m) => [new RegExp(`^/${m}$`), L('account'), { mode: m }]),
  [/^\/passport\/(\w+)$/, L('passport'), { mode: 'public' }],
  [/^\/app\/passport$/, L('passport'), { app: true, title: 'Alumni Passport' }],
  [/^\/card\/(\w+)$/, L('account'), { mode: 'card' }],
  [/^\/certificate\/(\w+)$/, L('account'), { app: false, mode: 'certificate', login: true }],
  ...[['about', 'about'], ['how-it-works', 'how'], ['features', 'features'], ['institutions', 'institutions'], ['contact', 'contact'], ['privacy', 'privacy'], ['terms', 'terms']].map(([p, m]) => [new RegExp(`^/${p}$`), L('info'), { mode: m }]),
  [/^\/for\/(students|alumni|faculty)$/, L('info'), { mode: 'about' }],
  [/^\/portal\/([\w-]+)$/, L('portal'), {}],
  [/^\/app$/, L('dashboard'), { app: true, title: 'Home' }],
  [/^\/app\/people$/, L('people'), { app: true, title: 'People' }],
  [/^\/app\/people\/([\w-]+)$/, L('member'), { app: true, title: 'Profile' }],
  [/^\/app\/intros$/, L('intros'), { app: true, title: 'Introductions' }],
  [/^\/app\/(notifications|announcements)$/, L('updates'), { app: true, title: 'Updates' }],
  [/^\/app\/me$/, L('me'), { app: true, title: 'My profile' }],
  [/^\/app\/hub\/(business|requirement|course|resource|startup|offer|challenge|city)(?:\/([\w-]+))?$/, L('hub'), { app: true, title: 'Explore' }],
  [/^\/app\/directory$/, L('directory'), { app: true, title: 'Alumni Directory' }],
  [/^\/app\/directory\/([\w-]+)$/, L('profile'), { app: true, title: 'Profile' }],
  [/^\/app\/mentors$/, L('mentors'), { app: true, title: 'Mentorship & Office Hours' }],
  [/^\/app\/similar$/, L('similar'), { app: true, title: 'Seniors Who Were Like Me', roles: ['student', 'alumni'] }],
  [/^\/app\/roadmap$/, L('roadmap'), { app: true, title: 'My roadmap', roles: ['student'] }],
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
  [/^\/app\/network$/, L('network'), { app: true, title: 'Network map' }],
  [/^\/app\/admin$/, L('admin'), { app: true, title: 'Analytics & Admin', roles: ['admin'] }],
  [/^\/app\/settings$/, L('settings'), { app: true, title: 'Settings & Privacy' }],
];

export const nav = (p) => { if (location.hash === `#${p}`) route(); else location.hash = p; };
window.nav = nav;

function parse() {
  const raw = location.hash.slice(1) || '/'; const [path, qs] = raw.split('?');
  return { path, query: Object.fromEntries(new URLSearchParams(qs || '')) };
}

let shownPath = null; let branded = null; // whose colours are on screen
async function route() {
  const token = ++navToken; const { path, query } = parse();
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  closeAssistant(); if (path !== shownPath) closeModals(); shownPath = path;
  const hit = routes.map(([re, loader, meta]) => ({ m: path.match(re), loader, meta })).find((r) => r.m);
  if (!hit) { return renderNotFound(); }
  if (hit.meta.login && !session.token) return nav(`/login?next=${encodeURIComponent(path)}`);
  if (hit.meta.app) {
    if (!session.token) { return nav(`/login?next=${encodeURIComponent(path)}`); }
    if (!state.user) { try { await loadMe(); } catch (e) { if (e.status === 401) { session.token = null; return nav('/login'); } app.innerHTML = `<div class="empty" style="min-height:80vh"><strong>${esc(e.message)}</strong><button class="btn" data-reload>Try again</button></div>`; return; } }
    if (token !== navToken) return;
    // someone waiting for approval may have just been approved, so ask again before deciding what to show
    if (!state.user.verified) { await loadMe().catch(() => {}); if (token !== navToken) return; if (state.user?.verified) shellMounted = false; }
    if (!state.user.verified && !/^\/app(\/(me|settings|notifications|announcements))?$/.test(path)) return nav('/app');
    if (hit.meta.roles && ![state.user.role, ...(state.user.extraRoles || [])].some((r) => hit.meta.roles.includes(r))) { toast('That page is not available for your role.', 'err'); return nav('/app'); }
    if (branded !== state.inst.id) { applyBrand(state.inst); branded = state.inst.id; } mountShell(path, hit.meta.title);
    $('#view').innerHTML = '<div class="grid auto-l"><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>';
    document.title = `${hit.meta.title} - ${state.inst.short} | ALUMNI ONE`;
  } else {
    unmountShell(); document.title = 'ALUMNI ONE | One network. A lifetime of opportunities.';
    branded = null; if (!path.startsWith('/portal/')) applyBrand(DEFAULT_BRAND);
  }
  try {
    const mod = await hit.loader(); if (token !== navToken) return;
    // each page draws into its own element, so a slow page that was left behind can never overwrite the next one
    const root = document.createElement('div'); root.className = 'page page-in'; (hit.meta.app ? $('#view') : app).replaceChildren(root);
    const c = await mod.default({ root, params: hit.m.slice(1), query, mode: hit.meta.mode, nav, state, reload: route });
    if (token !== navToken) { c?.(); return; }
    cleanup = typeof c === 'function' ? c : null;
    if (!hit.meta.app) window.scrollTo(0, 0); else { window.scrollTo(0, 0); $('.side')?.classList.remove('open'); }
  } catch (e) {
    if (token !== navToken) return;
    console.error(e);
    (hit.meta.app ? $('#view') : app).innerHTML = `<div class="empty" style="min-height:50vh"><strong>Something went wrong</strong><span>${esc(e.message || 'Please try again.')}</span><button class="btn" data-reload>Reload</button></div>`;
  }
}

function renderNotFound() { unmountShell(); app.innerHTML = '<div class="auth-wrap"><div class="glass auth-card col" style="text-align:center"><h2 class="grad-text">Page not found</h2><p class="muted">The link may be old, or it may have a typo.</p><a class="btn primary" href="#/">Go to the home page</a></div></div>'; }

export async function loadMe() {
  const d = await api('/me'); state.user = d.user; state.inst = d.institution; applyBrand(d.institution);
}
export async function afterAuth(data) {
  session.token = data.token; state.user = data.user; state.inst = data.institution; applyBrand(data.institution);
}
export function logout() { session.token = null; state.user = null; state.inst = null; shellMounted = false; clearInterval(unreadTimer); nav('/'); }

// ----- shell -----
// Five sections in the top bar. The active section's pages sit in the card on the left.
const has = (...r) => [state.user.role, ...(state.user.extraRoles || [])].some((x) => r.includes(x));
const sections = () => (!state.user.verified ? [['Dashboard', 'grid', [['/app', 'grid', 'Dashboard']]], ['My profile', 'users', [['/app/me', 'users', 'My profile']]], ['Announcements', 'bell', [['/app/announcements', 'bell', 'Announcements']]]] : [
  ['Dashboard', 'grid', [['/app', 'grid', 'Dashboard']]],
  ['Network', 'users', [['/app/people', 'search', 'Find people'], ['/app/intros', 'users', 'Requests'], has('student', 'alumni') && ['/app/mentors', 'spark', 'Mentoring'], ['/app/directory', 'grad', 'Alumni directory'], has('student', 'alumni') && ['/app/similar', 'heart', has('student') ? 'Seniors like me' : 'Peers like me'], ['/app/community', 'chat', 'Groups and chapters'], ['/app/network', 'globe', 'Network map']]],
  ['Discover', 'trend', [['', '', 'Career'], ['/app/jobs', 'brief', 'Jobs and projects'], has('student') && ['/app/roadmap', 'route', 'My roadmap'], ['/app/pathways', 'arrow', 'Career pathways'], has('faculty', 'alumni', 'admin') && ['/app/faculty', 'grad', 'Faculty requests'], ['', '', 'Exchange'], ['/app/hub/business', 'brief', 'Businesses'], ['/app/hub/requirement', 'chat', 'Requirements'], ['/app/hub/startup', 'rocket', 'Startups'], ['/app/hub/challenge', 'flask', 'Innovation'], ['/app/hub/offer', 'star', 'Member offers'], ['/app/hub/city', 'globe', 'City concierge']]],
  ['Insights', 'pulse', [['', '', 'Learn'], ['/app/insights', 'pulse', 'Articles and news'], ['/app/hub/course', 'grad', 'Courses'], ['/app/hub/resource', 'book', 'Knowledge bank'], ['/app/ask', 'chat', 'Ask an alum'], ['', '', 'College'], ['/app/passport', 'shield', 'Alumni Passport'], ['/app/events', 'cal', 'Events'], ['/app/announcements', 'bell', 'Announcements'], ['/app/projects', 'flask', 'Student projects'], ['/app/impact', 'heart', 'Wall of impact']]],
  ['Messaging', 'msg', [['/app/messages', 'msg', 'Messages']]],
  has('admin') && ['Admin', 'shield', [['/app/admin', 'shield', 'Admin']]],
].filter(Boolean).map(([a, b, c]) => [a, b, c.filter(Boolean)]));

function mountShell(path, title) {
  if (!shellMounted || !$('.shell')) {
    app.innerHTML = `<div class="shell"><header class="topbar"><div class="bar"><a class="bar-logo" href="#/app" aria-label="${esc(state.inst.name)}, dashboard">${logoMark(state.inst, 36)}<span class="t">${esc(state.inst.short)}</span></a><form class="search topsearch" id="tsf" role="search">${icon('search', 16)}<input id="tsq" maxlength="200" placeholder="Search anyone..." aria-label="Search people" /></form><nav class="topnav" id="tnav" aria-label="Main"></nav><a class="icon-btn" href="#/app/notifications" aria-label="Notifications" id="ntbtn">${icon('bell')}</a></div><button class="me-pill" id="me-btn" aria-label="Account menu"></button></header>
      <div class="body" id="body"><aside class="sidecol"><div id="sidex" class="col"></div><nav class="side" id="side" aria-label="Section"></nav></aside><main id="main"><div id="view"></div></main></div></div>
      <nav class="tabbar" id="tabbar" aria-label="Main"></nav>
      <button class="assistant-fab" id="afab" aria-label="Open career assistant" title="Career assistant">${icon('spark', 26)}</button>
      <div class="assistant-panel glass" id="apanel" role="dialog" aria-label="Career assistant"></div>`;
    shellMounted = true; $('#afab').hidden = !state.user.verified; $('#afab').onclick = toggleAssistant; initAssistant(); startUnread();
    $('#me-btn').onclick = accountMenu;
    $('#tsf').addEventListener('submit', (e) => { e.preventDefault(); const q = $('#tsq').value.trim(); if (q) { $('#tsq').value = ''; nav(`/app/people?q=${encodeURIComponent(q)}`); } });
  }
  document.body.classList.toggle('dark', path === '/app'); renderNav(path);
  const u = state.user; $('#me-btn').innerHTML = `${avatar(u, 40)}<span><b>${esc(u.name)}</b><small>${esc(ROLE_LABEL[u.role])}</small></span>${icon('arrow', 15)}`;
}
function unmountShell() { shellMounted = false; clearInterval(unreadTimer); document.body.classList.remove('dark'); }

function renderNav(path) {
  const here = ([p]) => p && (path === p || (p !== '/app' && path.startsWith(`${p}/`))); const secs = sections(); const cur = secs.find(([, , l]) => l.some(here));
  const links = secs.map(([t, ic, l]) => { const go = l.find(([p]) => p)[0]; const on = cur && cur[0] === t; return `<a href="#${go}" class="${on ? 'on' : ''}" ${on ? 'aria-current="page"' : ''} data-s="${t}" title="${t}">${icon(ic, 19)}<span class="t">${t}</span></a>`; }).join('');
  $('#tnav').innerHTML = links; $('#tabbar').innerHTML = links; $('#sidex').innerHTML = '';
  const many = cur && cur[2].filter(([p]) => p).length > 1; $('#body').classList.toggle('full', !many); $('#afab').classList.toggle('off', path.startsWith('/app/messages'));
  $('#side').innerHTML = many ? `<h2>${cur[0]}</h2>${cur[2].map((it) => (it[0] ? `<a class="item ${here(it) ? 'on' : ''}" href="#${it[0]}" ${here(it) ? 'aria-current="page"' : ''}>${icon(it[1], 18)}<span>${it[2]}</span>${it[0] === '/app/intros' ? '<span class="n" id="inpill" hidden></span>' : ''}</a>` : `<div class="group">${it[2]}</div>`)).join('')}` : '';
  const a = $('#side .on'); if (a && innerWidth <= 960) $('#side').scrollLeft = a.offsetLeft - 40; paintBadges();
}

function accountMenu() {
  const u = state.user;
  const m = modal(`<div class="col"><div class="row">${avatar(u, 54)}<div><h3>${esc(u.name)}</h3><div class="muted sm">${esc(ROLE_LABEL[u.role])} at ${esc(state.inst.name)}</div></div></div>${u.verified ? '' : '<span class="chip warn">Awaiting verification by the Alumni Cell</span>'}${themePick()}<a class="btn primary" href="#/app/me">Edit my profile</a>${u.verified ? `<a class="btn" href="#/app/passport">${icon('shield', 18)} Alumni Passport</a>` : ''}<a class="btn" href="#/app/people/${esc(u.id)}">See my public profile</a><a class="btn" href="#/app/settings">Settings and privacy</a><button class="btn" id="fbk">Send feedback</button><div id="mbs"></div><button class="btn" id="psw">Visit another college</button><button class="btn danger" id="lo">Sign out</button></div>`, { title: 'Account' });
  $('#psw', m.el).onclick = () => { m.close(); portalSwitcher(); }; $('#lo', m.el).onclick = () => { m.close(); logout(); }; $$('a.btn', m.el).forEach((a) => a.addEventListener('click', m.close));
  $('#fbk', m.el).onclick = () => { m.close(); const f = modal('<h3 style="margin-bottom:12px">How is it going?</h3><form class="col" id="fbform"><label class="f">Rating<select name="rating"><option value="5">5, love it</option><option value="4">4, good</option><option value="3" selected>3, fine</option><option value="2">2, needs work</option><option value="1">1, not useful</option></select></label><label class="f">What should we improve?<textarea name="body" maxlength="1000" required></textarea></label><p class="xs dim">Your Alumni Cell sees your role with this, not your name.</p><button class="btn primary">Send</button></form>', { title: 'Feedback' }); $('#fbform', f.el).addEventListener('submit', async (e) => { e.preventDefault(); const d = new FormData(e.target); try { await api('/feedback', { method: 'POST', body: { rating: +d.get('rating'), body: d.get('body') } }); f.close(); toast('Thank you'); } catch (err) { toast(err.message, 'err'); } }); };
  api('/me/memberships').then((l) => { if (l.length < 2 || !$('#mbs', m.el)) return; $('#mbs', m.el).innerHTML = `<div class="xs dim" style="margin-bottom:6px">My colleges</div>${l.map((x) => `<button class="btn sm" data-ms="${esc(x.id)}" ${x.current ? 'disabled' : ''}>${esc(x.institution.short)} (${esc(ROLE_LABEL[x.role])})</button>`).join(' ')}`; $$('[data-ms]', m.el).forEach((b) => b.addEventListener('click', async () => { const r = await api(`/me/memberships/${b.dataset.ms}/switch`, { method: 'POST' }); session.token = r.token; m.close(); await loadMe(); shellMounted = false; nav('/app'); route(); })); }).catch(() => {});
}

// Switch between institution portals with a branded wipe transition
async function portalSwitcher(ev) {
  let list = state.institutions; if (!list.length) list = state.institutions = await api('/institutions');
  const m = modal(`<h3 style="margin-bottom:6px">Colleges on ALUMNI ONE</h3><p class="muted sm" style="margin-bottom:16px">Each college has its own look, members and data.</p><div class="col">${list.map((i) => `<button class="portal-card" data-slug="${esc(i.slug)}" style="--c1:${hexRgb(i.colors.brand)};--c2:${hexRgb(i.colors.brand2)}"><div class="row">${logoMark(i, 44)}<div class="grow"><b>${esc(i.name)}</b><div class="muted sm">${esc(i.tagline)}</div></div>${i.id === state.inst.id ? '<span class="chip good">Current</span>' : ''}</div></button>`).join('')}</div>`, { title: 'Switch portal' });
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
  const tick = async () => { if (document.hidden) return; try { const [n, v] = await Promise.all([api('/notifications'), state.user?.verified ? Promise.all([api('/conversations'), api('/intros')]) : [[], []]]); badges.nt = n.unread; badges.msg = v[0].reduce((s, x) => s + x.unread, 0); badges.intro = v[1].filter((x) => !x.mine && x.status === 'pending').length; paintBadges(); } catch (e) { if (e.status === 401 && session.token) { logout(); toast('You were signed out. Please sign in again.', 'err'); } } };
  refreshBadges = tick; tick(); unreadTimer = setInterval(tick, 20000);
}
const badges = { nt: 0, msg: 0, intro: 0 }; let refreshBadges = () => {}; window.addEventListener('refresh-badges', () => refreshBadges());
function paintBadges() { const p = $('#inpill'); if (p) { p.hidden = !badges.intro; p.textContent = badges.intro; } const dot = (b, n) => { if (!b) return; $('.badge-dot', b)?.remove(); if (n) b.insertAdjacentHTML('beforeend', `<span class="badge-dot">${n > 99 ? '99+' : n}</span>`); }; dot($('#ntbtn'), badges.nt); $$('[data-s="Messaging"]').forEach((x) => dot(x, badges.msg)); }

// ----- AI assistant (retrieval-grounded over Ask an Alum answers) -----
function initAssistant() {
  $('#apanel').innerHTML = `<div class="row between" style="padding:14px 16px;border-bottom:1px solid var(--line)"><div class="row">${icon('spark')}<div><b>Career assistant</b><div class="xs dim">Answers come only from alumni posts, with sources</div></div></div><button class="icon-btn" id="aclose" aria-label="Close assistant">&times;</button></div>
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
      box.insertAdjacentHTML('beforeend', `<div class="bubble">${esc(r.answer)}${r.grounded ? `<small>From ${r.sources.length} alumni answer${r.sources.length > 1 ? 's' : ''}</small>` : ''}${r.sources.map((s, i) => `<a class="src" href="#/app/ask">From ${esc(r.authors[i]?.name || 'an alum')}: "${esc(s.title)}"</a>`).join('')}${r.suggested?.length ? `<div class="row wrap" style="margin-top:8px">${r.suggested.map((id) => `<a class="chip brand" href="#/app/directory/${esc(id)}">Connect with an alum</a>`).join('')}</div>` : ''}</div>`);
    } catch (err) { $('#athink')?.remove(); box.insertAdjacentHTML('beforeend', `<div class="bubble">${esc(err.message)}</div>`); }
    box.scrollTop = 1e6;
  });
}
function toggleAssistant() { const p = $('#apanel'); p.classList.toggle('open'); if (p.classList.contains('open')) $('#ain').focus(); }
function closeAssistant() { $('#apanel')?.classList.remove('open'); }

// ----- boot -----
document.addEventListener('click', (e) => { if (e.target.closest('[data-reload]')) location.reload(); if (e.target.closest('.skip')) { e.preventDefault(); const m = $('#main') || $('main') || app; m.tabIndex = -1; m.focus(); } });
document.addEventListener('focusin', (e) => { if (e.target.matches?.('input[readonly]')) e.target.select(); });
window.addEventListener('hashchange', route);
if ('serviceWorker' in navigator && import.meta.env.PROD) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
window.addEventListener('offline', () => toast('You are offline. Pages you opened before may still work.', 'err'));
(async () => { applyBrand(DEFAULT_BRAND); if (session.token) { try { await loadMe(); } catch (e) { if (e.status === 401) session.token = null; } } route(); })();
