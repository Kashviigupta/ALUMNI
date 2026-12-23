import { api } from '../api.js';
import { esc, icon, $, $$, logoMark, avatar, countUp, enableTilt, revealOnScroll, chips } from '../ui.js';
import { createGalaxy } from '../three/galaxy.js';
import { createGlobe } from '../three/globe.js';
import { createJourney, typeColor } from '../three/journey.js';
import { renderSankey } from './_sankey.js';
import { config } from './_net.js';
import { publicNav, publicFoot } from './_public.js';

const FEATURES = [
  ['users', 'Find the right person', 'Search in plain words. Each result tells you why it matched.'],
  ['spark', 'Mentoring that fits', 'Alumni set their own hours. Students book short calls or send a clear request.'],
  ['brief', 'Careers', 'Jobs, internships and projects from alumni, with the skills you have and need.'],
  ['trend', 'Business exchange', 'List a company, post a requirement or reply with a quote.'],
  ['book', 'Learning', 'Courses, guides and articles by alumni and faculty.'],
  ['flask', 'Innovation', 'Startups, research problems and student projects looking for partners.'],
  ['cal', 'College life', 'Events, reunions, city chapters and announcements.'],
  ['shield', 'Run by your college', 'Verification, reports and records for the Alumni Cell.'],
];

export default async function landing({ root, nav }) {
  const [stats, institutions, preview, cfg] = await Promise.all([api('/stats'), api('/institutions'), api('/public/preview'), config()]);
  const demo = cfg.demo; const big = stats.alumni >= 20;
  root.innerHTML = `${publicNav()}<main id="main"><section class="hero" id="hero"><div class="hero-inner"><h1>One network.<br/>A lifetime of opportunities.</h1><p class="lead">ALUMNI ONE connects students, faculty and alumni of your college in one trusted place, from the first semester to the last promotion.</p><div class="row wrap" style="justify-content:center;gap:14px"><a class="btn primary lg" href="#/register">Join your college</a><a class="btn lg" href="#/login">${demo ? 'Try the demo' : 'Sign in'}</a></div>
    ${big ? `<div class="hero-stats"><div><b data-count="${stats.alumni}">0</b><span>${demo ? 'Sample alumni' : 'Verified alumni'}</span></div><div><b data-count="${stats.mentoring}">0</b><span>Mentoring sessions</span></div><div><b data-count="${stats.cities}">0</b><span>Cities</span></div><div><b data-count="${stats.questions}">0</b><span>Questions answered</span></div></div>` : ''}</div></section>
  <section class="block" id="features"><div class="sec-head"><h2>Built around people helping people</h2><p>Every member is verified by their college. Contact details stay private until someone chooses to share them.</p></div><div class="grid g4">${FEATURES.map(([ic, t, d]) => `<div class="card feature">${icon(ic, 30)}<h3>${t}</h3><p>${d}</p></div>`).join('')}</div></section>
  ${institutions.length ? `<section class="block" id="portals" style="padding-top:0"><div class="sec-head"><h2>Each college, its own home</h2><p>${demo ? 'These three colleges are made up for the demo.' : 'Choose your college to see its page.'}</p></div><div class="grid auto">${institutions.map((i) => `<button class="portal-card" data-slug="${esc(i.slug)}" style="--c1:${rgb(i.colors.brand)};--c2:${rgb(i.colors.brand2)}"><div class="row"><span style="--brand:${esc(i.colors.brand)}">${logoMark(i, 48)}</span><div><b>${esc(i.name)}</b><div class="muted sm">${esc(i.city)}</div></div></div><p class="muted" style="margin:14px 0">${esc(i.tagline)}</p><div class="row wrap"><span class="chip">${i.counts.alumni} alumni</span><span class="chip">${i.counts.students} students</span><span class="chip">${i.counts.faculty} faculty</span></div></button>`).join('')}</div></section>` : ''}
  ${demo && preview.featured?.length ? `<section class="block" id="preview" style="padding-top:0"><div class="sec-head"><h2>Look around</h2><p>Sample data from the demo colleges.</p></div><div class="tabs" id="ptabs"><button class="tab on" data-t="dir">Alumni</button><button class="tab" data-t="path">Career pathways</button><button class="tab" data-t="globe">Around the world</button></div><div id="pview" style="margin-top:18px"></div></section>` : ''}
  ${preview.journey ? `<section class="block" id="journey" style="padding-top:0"><div class="split"><div class="sec-head" style="margin:0"><h2>See the path, not just the job title</h2><p>Every alum’s profile shows how they got there: first role, switches, promotions and studies. Students can follow the steps of someone who started where they are.</p></div><div><div class="stage" id="jstage" style="height:400px"></div><p class="xs muted" style="margin-top:10px">${esc(preview.journey.name)}, ${esc(preview.journey.title)}. Drag to rotate.</p></div></div></section>` : ''}
  <section class="block" style="padding-top:0"><div class="cta-band"><h2>Bring your college home</h2><p>Set up your own branded network, import your alumni list and invite people the same day.</p><div class="row wrap" style="justify-content:center"><a class="btn primary lg" href="#/contact">Ask for a setup</a><a class="btn lg" href="#/institutions">What colleges get</a></div></div></section></main>${publicFoot()}`;

  // ---- hero galaxy (hubs = real institutions; people are decorative but labelled by role) ----
  const R = (n) => Math.floor(Math.random() * n);
  const roles = ['alumni', 'alumni', 'alumni', 'student', 'student', 'faculty']; const comps = ['Google', 'ISRO', 'Razorpay', 'Stanford', 'Tata Motors', 'a startup', 'Atlassian', 'ONGC', 'NVIDIA', 'Bosch'];
  const nodes = []; const edges = [];
  const hubs = institutions.length ? institutions : [{ name: 'Your college', short: 'Your college', slug: 'c', colors: { brand: '#01d476', brand2: '#0a9bf5' } }];
  hubs.forEach((inst) => { for (let i = 0; i < 34; i++) { const role = roles[R(roles.length)]; nodes.push({ id: `${inst.slug}${i}`, group: inst.name, role, name: role === 'alumni' ? 'An alum' : role === 'student' ? 'A student' : 'A professor', sub: `${inst.short} - ${role === 'alumni' ? `now at ${comps[R(comps.length)]}` : role === 'student' ? 'looking for a mentor' : 'inviting industry'}` }); } });
  for (let i = 0; i < nodes.length; i++) { const per = 34; const base = Math.floor(i / per) * per; if (Math.random() < 0.7) edges.push({ a: nodes[i].id, b: nodes[base + R(per)].id, kind: 'mentor' }); if (Math.random() < 0.08) edges.push({ a: nodes[i].id, b: nodes[R(nodes.length)].id, kind: 'group' }); }
  const hero = $('#hero');
  const galaxy = createGalaxy(hero, { mode: 'hero', data: { nodes, edges, hubs: hubs.map((i) => ({ name: i.name, c1: i.colors.brand, c2: i.colors.brand2 })) }, scrollDriven: true });
  $$('[data-count]').forEach((el) => countUp(el, +el.dataset.count));

  $$('.portal-card[data-slug]').forEach((b) => b.addEventListener('click', () => nav(`/portal/${b.dataset.slug}`)));
  enableTilt(root); const stopReveal = revealOnScroll(root);

  // ---- interactive previews ----
  const pview = $('#pview'); let current = null; if (!pview) { const j0 = preview.journey ? createJourney($('#jstage'), preview.journey.events) : null; return () => { galaxy.dispose(); j0?.dispose(); stopReveal(); }; }
  const show = (tab) => {
    current?.(); current = null; $$('#ptabs .tab').forEach((t) => t.classList.toggle('on', t.dataset.t === tab));
    if (tab === 'dir') {
      pview.innerHTML = `<div class="grid auto">${preview.featured.map((a) => `<div class="card tilt shine"><div class="person">${avatar(a, 48)}<div class="grow"><div class="nm">${esc(a.name)} <span class="verified" title="Verified alum">${icon('check', 14)}</span></div><div class="rl">${esc(a.title)} at ${esc(a.company)}</div><div class="xs dim">${esc(a.inst)}, ${esc(a.branch)} ${a.batch}, ${esc(a.city)}</div></div></div><div class="reasons">${chips(a.help.slice(0, 2), 'brand')}${chips(a.skills.slice(0, 2))}</div></div>`).join('')}</div>`;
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

  return () => { galaxy.dispose(); journey?.dispose(); current?.(); stopReveal(); };
}
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`; };
