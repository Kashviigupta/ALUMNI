import { api } from '../api.js';
import { esc, $, $$, icon, logoMark, applyBrand, toast } from '../ui.js';
import { afterAuth } from '../main.js';
import { BRANCHES_LIST } from './_const.js';
import { CLUSTER_NAMES } from '../state.js';
import { config } from './_net.js';
import { publicNav } from './_public.js';

const rgb = (h) => { const n = parseInt(h.slice(1), 16); return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`; };

export default async function auth({ root, mode, query, nav }) {
  const [institutions, cfg] = await Promise.all([api('/institutions'), config()]);
  const next = /^\/(app|certificate)(\/|$)/.test(query.next || '') ? query.next : '/app';
  root.innerHTML = `<div class="ambient"></div><div class="grain"></div>${publicNav()}<div class="auth-wrap"><div class="glass auth-card ${mode === 'login' && cfg.demo ? 'wide' : ''} reveal in" id="card"></div></div>`;
  const card = $('#card');

  if (!institutions.length) { card.innerHTML = '<h2>No colleges yet</h2><p class="muted" style="margin:10px 0 18px">This site is ready for its first college. Use your onboarding code to set it up.</p><div class="row wrap"><a class="btn primary" href="#/onboard">Set up a college</a><a class="btn" href="#/contact">Contact us</a></div>'; return; }
  if (mode === 'login') {
    let sel = institutions[0];
    const draw = () => {
      card.innerHTML = `<div class="grid ${cfg.demo ? 'g2' : ''}" style="gap:32px;align-items:start"><div><h2 style="font-size:30px;margin-bottom:6px">Welcome back</h2><p class="muted" style="margin-bottom:22px">Sign in to your college network.</p>
        <form class="col" id="lf" novalidate><label class="f">Email<input name="email" type="email" autocomplete="email" required placeholder="you@college.edu" /></label><label class="f">Password<input name="password" type="password" autocomplete="current-password" required /></label><label class="f" id="mfl" hidden>6-digit code<input name="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" /></label><div class="field-err" id="err" role="alert"></div><button class="btn primary lg" type="submit">Sign in</button></form><p class="sm" style="margin-top:12px"><a class="link" href="#/forgot">Forgot your password?</a></p>
        <p class="muted sm" style="margin-top:16px">New here? <a href="#/register" class="link">Create an account</a>.</p></div>
        ${cfg.demo ? `<div><h3 style="margin-bottom:4px">Try the demo</h3><p class="muted sm" style="margin-bottom:12px">One click, no password. The people are made up.</p>
        <div class="tabs" style="margin-bottom:12px">${institutions.map((i) => `<button type="button" class="tab ${i.slug === sel.slug ? 'on' : ''}" data-i="${i.slug}">${esc(i.short)}</button>`).join('')}</div>
        <div class="demo-grid">${[['student', 'Student', 'Aarav Patil - CSE'], ['alumni', 'Alum', 'Meera Kulkarni - Engineering Manager'], ['faculty', 'Faculty', 'Dr. Sunita Rao'], ['admin', 'Alumni Cell', 'Alumni Cell']].map(([r, t, s]) => `<button type="button" class="demo-btn" data-r="${r}"><b>${t}</b><div class="xs muted">${s}</div></button>`).join('')}</div>
        <p class="fab-note" style="margin-top:12px">Demo password for all personas: <span class="mono">alumni123</span></p></div>` : ''}</div>`;
      $$('.tab', card).forEach((t) => t.addEventListener('click', () => { sel = institutions.find((i) => i.slug === t.dataset.i); applyBrand(sel); draw(); }));
      $$('.demo-btn', card).forEach((b) => b.addEventListener('click', () => login(`${b.dataset.r === 'admin' ? 'admin' : b.dataset.r}@${sel.emailDomain}`, 'alumni123')));
      $('#lf').addEventListener('submit', (e) => { e.preventDefault(); const f = new FormData(e.target); login(f.get('email'), f.get('password'), f.get('code')); });
    };
    const login = async (email, password, code) => {
      const err = $('#err'); if (err) err.textContent = '';
      try { const d = await api('/auth/login', { method: 'POST', body: { email, password, code } }); await afterAuth(d); nav(next); }
      catch (e) { if (e.code === 'mfa') { $('#mfl').hidden = false; $('#mfl input').focus(); } if (err) err.textContent = e.message; else toast(e.message, 'err'); }
    };
    draw();
  } else {
    let inst = institutions[0]; let rolePick = 'student';
    const draw = () => {
      card.innerHTML = `<h2 style="font-size:28px;margin-bottom:6px">Join your institution</h2><p class="muted sm" style="margin-bottom:18px">Students and faculty use their college email. Alumni join through verification by the Alumni Cell.</p>
      <form class="col" id="rf" novalidate>
        <label class="f">Institution<select name="instSlug">${institutions.map((i) => `<option value="${i.slug}" ${i.slug === inst.slug ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</select></label>
        <div class="tabs" role="radiogroup" aria-label="Role">${[['student', 'Student'], ['alumni', 'Alum'], ['faculty', 'Faculty']].map(([v, t]) => `<button type="button" class="tab ${v === rolePick ? 'on' : ''}" data-r="${v}" role="radio" aria-checked="${v === rolePick}">${t}</button>`).join('')}</div>
        <label class="f">Full name<input name="name" required maxlength="60" autocomplete="name" /></label>
        <label class="f">Email ${rolePick !== 'alumni' ? `<span class="xs dim">(must end with @${esc(inst.emailDomain)})</span>` : ''}<input name="email" type="email" required autocomplete="email" /></label>
        <label class="f">Password (8+ characters)<input name="password" type="password" minlength="8" required autocomplete="new-password" /></label>
        <div class="grid g2"><label class="f">Branch<select name="branch">${BRANCHES_LIST.map((b) => `<option>${b}</option>`).join('')}</select></label>
        ${rolePick === 'student' ? '<label class="f">Year<select name="year"><option>1</option><option>2</option><option>3</option><option>4</option></select></label>' : ''}
        ${rolePick === 'alumni' ? '<label class="f">Graduation year<input name="batch" type="number" min="1950" max="${new Date().getFullYear() + 1}" value="2018" /></label>' : ''}</div>
        ${rolePick !== 'faculty' ? `<label class="f">Career goal<select name="cluster">${Object.entries(CLUSTER_NAMES).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>` : ''}
        ${rolePick === 'alumni' ? '<div class="grid g2"><label class="f">Company<input name="company" maxlength="60" /></label><label class="f">Job title<input name="title" maxlength="60" /></label></div>' : ''}
        ${!cfg.demo && rolePick !== 'student' ? '<label class="f">Something that helps your college confirm you<input name="proof" maxlength="120" placeholder="Roll number, or a teacher who knows you" /></label>' : ''}<label class="row" style="font-size:13px;color:var(--text-2)"><input type="checkbox" name="newsletter" style="width:auto" /> Send me the alumni newsletter (you can change this any time)</label>
        <p class="xs dim">By joining you agree to the <a class="link" href="#/terms">terms</a> and <a class="link" href="#/privacy">privacy notice</a>.</p><div class="field-err" id="err" role="alert"></div><button class="btn primary lg" type="submit">Create account</button></form>
      <p class="muted sm" style="margin-top:14px">Already a member? <a href="#/login" class="link">Sign in</a></p>`;
      $('select[name=instSlug]', card).addEventListener('change', (e) => { inst = institutions.find((i) => i.slug === e.target.value); applyBrand(inst); const keep = Object.fromEntries(new FormData($('#rf'))); draw(); Object.entries(keep).forEach(([k, v]) => { const el = $(`[name=${k}]`, card); if (el && el.type !== 'checkbox' && k !== 'instSlug') el.value = v; }); });
      $$('.tab', card).forEach((t) => t.addEventListener('click', () => { const keep = Object.fromEntries(new FormData($('#rf'))); rolePick = t.dataset.r; draw(); Object.entries(keep).forEach(([k, v]) => { const el = $(`[name=${k}]`, card); if (el && el.type !== 'checkbox' && k !== 'instSlug') el.value = v; }); }));
      $('#rf').addEventListener('submit', async (e) => {
        e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); f.role = rolePick; f.newsletter = !!f.newsletter; if (f.year) f.year = +f.year; if (f.batch) f.batch = +f.batch;
        const btn = $('button[type=submit]', e.target); btn.disabled = true;
        try { const d = await api('/auth/register', { method: 'POST', body: f }); await afterAuth(d); toast(d.pendingVerification ? 'Account created' : 'Welcome'); nav('/app'); }
        catch (err) { $('#err').textContent = err.message; btn.disabled = false; }
      });
    };
    applyBrand(inst); draw();
  }
}
