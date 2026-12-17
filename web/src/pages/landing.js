import { api } from '../api.js';
import { esc, icon, $, $$, logoMark, avatar, countUp, enableTilt, revealOnScroll, chips } from '../ui.js';
import { createGalaxy } from '../three/galaxy.js';
import { createGlobe } from '../three/globe.js';
import { createJourney, typeColor } from '../three/journey.js';
import { renderSankey } from './_sankey.js';
import { session } from '../api.js';

const FEATURES = [
  ['spark', 'Mentorship that respects time', 'Matched, well-framed requests. Alumni set their own monthly limit; students book 15-minute micro-mentoring slots.'],
  ['users', 'A verified alumni network', 'Search by batch, branch, company, city and skills. Consent-based profiles - phone numbers and emails stay private.'],
  ['brief', 'Jobs, referrals and careers', 'Alumni post openings and refer students. Track every application from applied to offer.'],
  ['flask', 'Student project showcase', 'Faculty-approved, college-verified projects. Alumni endorse skills, mentor teams and pledge funding.'],
  ['grad', 'Faculty-industry connect', 'Guest lectures, curriculum review, live problems and research partners, one request away.'],
  ['cal', 'Events, chapters and reunions', 'City chapters, batch groups and circles for startups, higher studies and placements.'],
  ['star', 'Institutional impact', 'Wall of Impact and NAAC / NBA / NIRF-ready reports built from real engagement data.'],
  ['route', 'AI roadmaps from real careers', 'Semester-wise plans mined from alumni who started like you - every step links to the alum who did it.'],
];

export default async function landing({ root, nav }) {
  const [stats, institutions, preview] = await Promise.all([api('/stats'), api('/institutions'), api('/public/preview')]);
  const signedIn = !!session.token;
  root.innerHTML = `<div class="ambient"></div><div class="grain"></div>
  <header class="nav" id="nav"><a class="brand-lockup" href="#/"><span class="orb-logo"></span>Alumniverse</a>
    <nav class="nav-links" aria-label="Sections"><a href="#/" data-s="portals">Institutions</a><a href="#/" data-s="features">Features</a><a href="#/" data-s="preview">Explore</a><a href="#/" data-s="journey">Journeys</a></nav>
    <div class="row">${signedIn ? '<a class="btn primary sm" href="#/app">Open my portal</a>' : '<a class="btn ghost sm" href="#/login">Sign in</a><a class="btn primary sm" href="#/onboard">Create your community</a>'}</div></header>

  <section class="hero" id="hero"><div class="hero-inner">
    <span class="eyebrow"><i></i>${institutions.length} institutions - ${stats.alumni} verified alumni - ${stats.countries} countries</span>
    <h1><span class="grad-text">Your Past Connects</span><br/>to Your Future.</h1>
    <p class="lead">Alumniverse gives every college its own branded alumni universe: verified directories, mentoring, career pathways, projects and a living global network - in one beautiful place.</p>
    <div class="row wrap" style="justify-content:center;gap:14px"><a class="btn primary lg" href="#/onboard">Create your alumni community ${icon('arrow', 18)}</a><a class="btn lg" href="#/login">Explore a live demo</a></div>
    <div class="hero-stats">
      <div><b data-count="${stats.alumni}">0</b><span>Verified alumni</span></div><div><b data-count="${stats.mentoring}">0</b><span>Mentoring sessions</span></div><div><b data-count="${stats.cities}">0</b><span>Cities worldwide</span></div><div><b data-count="${stats.questions}">0</b><span>Questions answered</span></div></div>
  </div><div class="hero-hint"><span>Drag the galaxy - scroll to travel</span><i></i></div></section>

  <section class="block" id="portals"><div class="sec-head reveal"><span class="kicker">Multi-institution</span><h2>One universe. Every college its own world.</h2><p>Each institution launches with its own logo, colours, community and data. Switch between portals and the whole interface re-themes instantly.</p></div>
    <div class="grid auto reveal">${institutions.map((i) => `<button class="portal-card tilt shine" data-slug="${esc(i.slug)}" style="--c1:${rgb(i.colors.brand)};--c2:${rgb(i.colors.brand2)}"><div class="row">${logoMark(i, 48)}<div><b style="font-size:17px">${esc(i.name)}</b><div class="muted sm">${esc(i.city)} - est. ${i.founded}</div></div></div><p class="muted" style="margin:14px 0">${esc(i.tagline)}</p><div class="row wrap"><span class="chip">${i.counts.alumni} alumni</span><span class="chip">${i.counts.students} students</span><span class="chip">${i.counts.faculty} faculty</span></div></button>`).join('')}
      <a class="portal-card tilt shine" href="#/onboard" style="--c1:255,255,255;--c2:139,92,246;display:grid;place-items:center;text-align:center;min-height:210px"><div><div class="icon-btn" style="margin:0 auto 12px;width:52px;height:52px">${icon('rocket', 24)}</div><b style="font-size:17px">Launch your institution</b><p class="muted sm" style="margin-top:6px">Brand it, invite alumni, go live.</p></div></a></div></section>

  <section class="block" id="features"><div class="sec-head reveal"><span class="kicker">Everything alumni need</span><h2>Built around real help, not just fundraising.</h2><p>Three relationships power the platform: Student - Alumni, Teacher - Alumni and Alumni - Institution.</p></div>
    <div class="grid g4 stagger-reveal">${FEATURES.map(([ic, t, d], i) => `<div class="card feature tilt shine reveal" style="--d:${(i % 4) * 0.08}s">${icon(ic, 30)}<h3>${t}</h3><p>${d}</p></div>`).join('')}</div></section>

  <section class="block" id="preview"><div class="sec-head reveal"><span class="kicker">Interactive preview</span><h2>Explore the network before you sign in.</h2><p>This is live data from our demo institutions - the directory, the career pathways and the global alumni map.</p></div>
    <div class="reveal"><div class="tabs" role="tablist" id="ptabs"><button class="tab on" role="tab" data-t="dir">Alumni directory</button><button class="tab" role="tab" data-t="path">Career pathways</button><button class="tab" role="tab" data-t="globe">Global network</button></div>
    <div id="pview" style="margin-top:18px"></div></div></section>

  <section class="block" id="journey"><div class="split"><div class="reveal"><span class="kicker sec-head" style="display:block;margin-bottom:14px"><span class="kicker">Career journeys</span></span><div class="sec-head" style="margin-bottom:20px"><h2>Every career is a path you can walk.</h2><p>See how alumni moved from campus to first job, promotions, switches and higher studies - as a 3D journey through time. Click any person on the platform and fly along their path.</p></div>
    <div class="col">${['Milestones are mined from real alumni career events', 'Match with seniors who started like you: same hometown tier, first-generation, medium of schooling', 'Each roadmap step links to the alum who followed it'].map((t) => `<div class="row" style="align-items:flex-start"><span style="color:var(--good);margin-top:2px">${icon('check', 18)}</span><span class="muted">${t}</span></div>`).join('')}</div></div>
    <div class="reveal"><div class="stage" id="jstage" style="height:430px"></div><div class="row wrap" style="margin-top:12px;gap:8px">${Object.entries({ education: 'Education', intern: 'Internship', milestone: 'Milestone', job: 'Job', promotion: 'Promotion', switch: 'Switch', higher: 'Higher studies' }).map(([k, v]) => `<span class="chip"><i style="width:8px;height:8px;border-radius:50%;background:${typeColor(k)};display:inline-block"></i>${v}</span>`).join('')}</div><p class="xs dim" style="margin-top:8px">${esc(preview.journey?.name || '')} - ${esc(preview.journey?.title || '')}, ${esc(preview.journey?.company || '')}. Hover the glowing nodes; drag to rotate.</p></div></div></section>

  <section class="block"><div class="cta-band reveal"><h2 class="grad-text">Give your alumni a home worth returning to.</h2><p>Launch a branded portal in minutes. Verified directory, mentoring, events, analytics and accreditation reports included.</p><div class="row wrap" style="justify-content:center"><a class="btn primary lg" href="#/onboard">Create your alumni community ${icon('arrow', 18)}</a><a class="btn lg" href="#/login">Try the demo</a></div></div></section>
  <footer class="site"><span>Alumniverse - built for colleges that want their alumni to give back and their students to go further.</span><span>DPDP-aligned privacy - consent-based directory - audit logs</span></footer>`;

  // ---- hero galaxy (hubs = real institutions; people are decorative but labelled by role) ----
  const R = (n) => Math.floor(Math.random() * n);
  const roles = ['alumni', 'alumni', 'alumni', 'student', 'student', 'faculty']; const comps = ['Google', 'ISRO', 'Razorpay', 'Stanford', 'Tata Motors', 'a startup', 'Atlassian', 'ONGC', 'NVIDIA', 'Bosch'];
  const nodes = []; const edges = [];
  institutions.forEach((inst) => { for (let i = 0; i < 34; i++) { const role = roles[R(roles.length)]; nodes.push({ id: `${inst.slug}${i}`, group: inst.name, role, name: role === 'alumni' ? 'An alum' : role === 'student' ? 'A student' : 'A professor', sub: `${inst.short} - ${role === 'alumni' ? `now at ${comps[R(comps.length)]}` : role === 'student' ? 'looking for a mentor' : 'inviting industry'}` }); } });
  for (let i = 0; i < nodes.length; i++) { const per = 34; const base = Math.floor(i / per) * per; if (Math.random() < 0.7) edges.push({ a: nodes[i].id, b: nodes[base + R(per)].id, kind: 'mentor' }); if (Math.random() < 0.08) edges.push({ a: nodes[i].id, b: nodes[R(nodes.length)].id, kind: 'group' }); }
  const hero = $('#hero');
  const galaxy = createGalaxy(hero, { mode: 'hero', data: { nodes, edges, hubs: institutions.map((i) => ({ name: i.name, c1: i.colors.brand, c2: i.colors.brand2 })) }, scrollDriven: true });
  $$('[data-count]').forEach((el) => countUp(el, +el.dataset.count));

  // nav behaviour + smooth section links
  const navEl = $('#nav'); const onScroll = () => navEl.classList.toggle('solid', scrollY > 40); window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  $$('.nav-links a').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); document.getElementById(a.dataset.s)?.scrollIntoView({ behavior: 'smooth' }); }));
  $$('.portal-card[data-slug]').forEach((b) => b.addEventListener('click', () => nav(`/portal/${b.dataset.slug}`)));
  enableTilt(root); const stopReveal = revealOnScroll(root);

  // ---- interactive previews ----
  const pview = $('#pview'); let current = null;
  const show = (tab) => {
    current?.(); current = null; $$('#ptabs .tab').forEach((t) => t.classList.toggle('on', t.dataset.t === tab));
    if (tab === 'dir') {
      pview.innerHTML = `<div class="grid auto">${preview.featured.map((a) => `<div class="card tilt shine"><div class="person">${avatar(a, 48)}<div class="grow"><div class="nm">${esc(a.name)} <span class="verified" title="Verified alum">${icon('check', 14)}</span></div><div class="rl">${esc(a.title)} at ${esc(a.company)}</div><div class="xs dim">${esc(a.inst)} '${String(a.batch).slice(2)} - ${esc(a.branch)} - ${esc(a.city)}</div></div></div><div class="reasons">${chips(a.help.slice(0, 2), 'brand')}${chips(a.skills.slice(0, 2))}</div></div>`).join('')}</div><p class="xs dim" style="margin-top:14px">Sign in to search by batch, branch, company, city and skills, or switch to the interactive galaxy view.</p>`;
      enableTilt(pview);
    } else if (tab === 'path') {
      pview.innerHTML = `<div class="card"><div class="row between wrap"><div><h3>Where do our graduates go?</h3><p class="sub">Branch to first step to career stage to location - ${preview.pathways.total} alumni. Hover a node to trace its flow.</p></div></div><div id="sk" style="margin-top:12px"></div></div>`;
      renderSankey($('#sk', pview), preview.pathways);
    } else {
      pview.innerHTML = `<div class="stage" id="gstage" style="height:520px"><div class="legend"><span><i style="background:#fff"></i>Campus</span><span><i style="background:var(--brand-2)"></i>Alumni city (size = alumni count)</span><span>Drag to rotate - scroll to zoom</span></div></div>`;
      const g = createGlobe($('#gstage'), { cities: preview.cities, home: preview.home }); current = () => g.dispose();
    }
  };
  $$('#ptabs .tab').forEach((t) => t.addEventListener('click', () => show(t.dataset.t))); show('dir');

  // ---- journey ----
  const journey = preview.journey ? createJourney($('#jstage'), preview.journey.events) : null;

  return () => { galaxy.dispose(); journey?.dispose(); current?.(); stopReveal(); window.removeEventListener('scroll', onScroll); };
}
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`; };
