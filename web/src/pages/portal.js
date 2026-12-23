import { api, session } from '../api.js';
import { esc, $, $$, icon, logoMark, applyBrand, themeToggle, avatar, countUp, enableTilt, revealOnScroll } from '../ui.js';

export default async function portal({ root, params, nav }) {
  let i;
  try { i = await api(`/institutions/${params[0]}`); } catch { root.innerHTML = '<div class="auth-wrap"><div class="glass auth-card col" style="text-align:center"><h2>Portal not found</h2><a class="btn primary" href="#/">Back</a></div></div>'; return; }
  applyBrand(i); document.title = `${i.name} Alumni | ALUMNI ONE`;
  const m = i.impact;
  root.innerHTML = `<div class="ambient"></div><div class="grain"></div>
  <header class="nav solid"><a class="brand-lockup" href="#/portal/${esc(i.slug)}">${logoMark(i, 34)}${esc(i.short)} Alumni</a><div class="row">${themeToggle()}<a class="btn ghost sm" href="#/">All institutions</a>${session.token ? '<a class="btn primary sm" href="#/app">Open my portal</a>' : '<a class="btn ghost sm" href="#/login">Sign in</a><a class="btn primary sm" href="#/register">Join</a>'}</div></header>
  <section class="block" style="padding-top:130px"><div class="hero-card reveal in"><span class="eyebrow">Official alumni community - est. ${i.founded} - ${esc(i.city)}</span><h1 style="font-size:clamp(34px,6vw,68px);margin:18px 0 12px" class="grad-text">${esc(i.name)}</h1><p class="muted" style="font-size:19px;max-width:640px">${esc(i.tagline)}. Connect with ${m.alumniOnPlatform} verified alumni across ${m.countries} countries.</p><div class="row wrap" style="margin-top:24px"><a class="btn primary lg" href="#/register">Join the community</a><a class="btn lg" href="#/login">Sign in</a></div></div></section>
  <section class="block" style="padding-top:20px"><div class="sec-head reveal"><span class="kicker">Wall of Impact</span><h2>What our alumni community has done</h2></div><div class="grid g4">${[[m.studentsMentored, 'Students mentored'], [m.mentoringSessions, 'Mentoring sessions'], [m.jobsReferred, 'Jobs referred'], [m.lecturesDelivered, 'Lectures and events']].map(([n, t], k) => `<div class="card tilt shine reveal" style="--d:${k * 0.08}s"><div class="kpi"><b data-count="${n}">0</b><span>${t}</span></div></div>`).join('')}</div></section>
  <section class="block" style="padding-top:20px"><div class="sec-head reveal"><span class="kicker">Role models</span><h2>Alumni who give back</h2></div><div class="grid auto-l">${i.stories.map((s) => `<div class="card tilt shine reveal"><div class="person">${avatar(s, 52)}<div><div class="nm">${esc(s.name)}</div><div class="rl">${esc(s.title)} at ${esc(s.company)}</div><div class="xs dim">${esc(i.short)} '${String(s.batch).slice(2)} - ${esc(s.branch)}</div></div></div>${s.quote ? `<p class=\"sm\" style=\"margin-top:12px\">A student wrote: \"${esc(s.quote)}\"</p>` : ''}</div>`).join('')}</div></section>
  <footer class="site"><span>${esc(i.name)} Alumni Cell - on ALUMNI ONE. </span><span>${i.counts.alumni} alumni - ${i.counts.students} students - ${i.counts.faculty} faculty</span></footer>`;
  $$('[data-count]').forEach((el) => countUp(el, +el.dataset.count)); enableTilt(root); const stop = revealOnScroll(root); return stop;
}
