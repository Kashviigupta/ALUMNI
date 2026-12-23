import { api } from '../api.js';
import { esc, $, $$, icon, logoMark, applyBrand, toast, countUp } from '../ui.js';
import { afterAuth, brandWipe } from '../main.js';
import { config } from './_net.js';
import { LOGO } from './_public.js';

const PALETTES = [['#01d476', '#0a9bf5'], ['#8b5cf6', '#22d3ee'], ['#f59e0b', '#f43f5e'], ['#10b981', '#3b82f6'], ['#ec4899', '#8b5cf6'], ['#06b6d4', '#6366f1'], ['#ef4444', '#f59e0b']];

export default async function onboard({ root, nav }) {
  const d = { name: '', short: '', tagline: '', city: '', glyph: '', brand: '#01d476', brand2: '#0a9bf5', emailDomain: '', adminEmail: '', adminPassword: '', logo: null };
  let step = 0; const cfg = await config();
  root.innerHTML = `<div class="ambient"></div><div class="grain"></div><header class="nav solid"><a class="brand-lockup" href="#/">${LOGO}</a><a class="btn ghost sm" href="#/">Cancel</a></header>
  <div class="auth-wrap"><div class="grid g2" style="width:min(1060px,100%);gap:28px;align-items:start"><div class="glass auth-card" style="width:100%" id="wiz"></div><div><div class="preview-portal" id="pv"></div><p class="fab-note" style="margin-top:12px;text-align:center">Live preview - this is how your portal will look to alumni.</p></div></div></div>`;
  const preview = () => {
    const inst = { ...d, colors: { brand: d.brand, brand2: d.brand2 }, glyph: d.glyph || (d.short || d.name || 'A')[0] };
    $('#pv').innerHTML = `<div class="row" style="margin-bottom:18px">${logoMark(inst, 54)}<div><h3 style="font-size:21px">${esc(d.name || 'Your institution')}</h3><div class="muted sm">${esc(d.tagline || 'Your alumni network')}</div></div></div>
      <div class="grid g3" style="gap:10px;margin-bottom:14px">${[['0', 'Alumni'], ['0', 'Students'], ['0', 'Mentors']].map(([n, t]) => `<div class="card" style="padding:12px;text-align:center"><b style="font-size:20px">${n}</b><div class="xs muted">${t}</div></div>`).join('')}</div>
      <div class="row wrap"><span class="btn primary sm">Find a mentor</span><span class="btn sm">Ask an Alum</span><span class="chip brand">${esc(d.city || 'Your city')}</span></div>
      <div class="meter" style="margin-top:18px"><i style="width:64%"></i></div><div class="xs muted" style="margin-top:6px">Community setup 64%</div>`;
    applyBrand({ colors: { brand: d.brand, brand2: d.brand2 } });
  };
  const draw = () => {
    const bar = `<div class="steps-bar">${[0, 1, 2].map((i) => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>`; const w = $('#wiz');
    if (step === 0) {
      w.innerHTML = `${bar}<h2 style="font-size:26px;margin-bottom:6px">Tell us about your institution</h2><p class="muted sm" style="margin-bottom:18px">This becomes the name and identity of your alumni portal.</p><form class="col" id="f0" novalidate>
        <label class="f">Institution name<input name="name" required maxlength="80" value="${esc(d.name)}" placeholder="e.g. Riverbend Institute of Technology" /></label>
        <div class="grid g2"><label class="f">Short name<input name="short" maxlength="24" value="${esc(d.short)}" placeholder="Riverbend" /></label><label class="f">City<input name="city" maxlength="40" value="${esc(d.city)}" placeholder="Pune" /></label></div>
        <label class="f">Tagline<input name="tagline" maxlength="90" value="${esc(d.tagline)}" placeholder="One line about your college" /></label>
        <label class="f">College email domain<input name="emailDomain" required value="${esc(d.emailDomain)}" placeholder="riverbend.edu" /></label>
        <div class="field-err" id="e0" role="alert"></div><button class="btn primary lg" type="submit">Continue ${icon('arrow', 18)}</button></form>`;
      $('#f0').addEventListener('input', (e) => { d[e.target.name] = e.target.value; preview(); });
      $('#f0').addEventListener('submit', (e) => { e.preventDefault(); if (d.name.trim().length < 3) return ($('#e0').textContent = 'Enter your institution name.'); if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(d.emailDomain)) return ($('#e0').textContent = 'Enter a valid email domain such as college.edu.'); step = 1; draw(); });
    } else if (step === 1) {
      w.innerHTML = `${bar}<h2 style="font-size:26px;margin-bottom:6px">Make it yours</h2><p class="muted sm" style="margin-bottom:18px">Pick a palette, set your colours and add a logo. The whole interface adopts them instantly.</p><div class="col">
        <div class="swatches" role="radiogroup" aria-label="Palette presets">${PALETTES.map(([a, b]) => `<button type="button" class="swatch ${a === d.brand && b === d.brand2 ? 'on' : ''}" style="--a:${a};--b:${b}" data-a="${a}" data-b="${b}" aria-label="Palette ${a} and ${b}"></button>`).join('')}</div>
        <div class="grid g2"><label class="f">Primary colour<input type="color" id="c1" value="${d.brand}" /></label><label class="f">Accent colour<input type="color" id="c2" value="${d.brand2}" /></label></div>
        <div class="grid g2"><label class="f">Logo letter<input id="gl" maxlength="2" value="${esc(d.glyph)}" placeholder="R" /></label><label class="f">Or upload a logo (PNG/JPG, under 150 KB)<input type="file" id="lf" accept="image/png,image/jpeg,image/webp" /></label></div>
        <div class="field-err" id="e1" role="alert"></div><div class="row"><button class="btn" id="back">Back</button><button class="btn primary grow" id="next">Continue ${icon('arrow', 18)}</button></div></div>`;
      $$('.swatch', w).forEach((s) => s.addEventListener('click', () => { d.brand = s.dataset.a; d.brand2 = s.dataset.b; draw(); preview(); }));
      $('#c1').addEventListener('input', (e) => { d.brand = e.target.value; preview(); }); $('#c2').addEventListener('input', (e) => { d.brand2 = e.target.value; preview(); });
      $('#gl').addEventListener('input', (e) => { d.glyph = e.target.value; preview(); });
      $('#lf').addEventListener('change', (e) => { const f = e.target.files[0]; if (!f) return; if (f.size > 150000) { $('#e1').textContent = 'That logo is too large. Please use an image under 150 KB.'; e.target.value = ''; return; } const r = new FileReader(); r.onload = () => { d.logo = r.result; $('#e1').textContent = ''; preview(); }; r.readAsDataURL(f); });
      $('#back').onclick = () => { step = 0; draw(); }; $('#next').onclick = () => { step = 2; draw(); };
    } else {
      w.innerHTML = `${bar}<h2 style="font-size:26px;margin-bottom:6px">Create the administrator</h2><p class="muted sm" style="margin-bottom:18px">The Alumni Cell account verifies alumni, moderates content and runs events.</p><form class="col" id="f2" novalidate>
        ${cfg.demo ? '' : `<label class="f">Onboarding code<input name="code" required value="${esc(d.code || '')}" /></label>`}<label class="f">Admin email<input name="adminEmail" type="email" required autocomplete="email" value="${esc(d.adminEmail)}" /></label>
        <label class="f">Password (8+ characters)<input name="adminPassword" type="password" minlength="8" required autocomplete="new-password" /></label>
        <div class="field-err" id="e2" role="alert"></div><div class="row"><button class="btn" type="button" id="back">Back</button><button class="btn primary grow" type="submit">Launch my community ${icon('rocket', 18)}</button></div></form>`;
      $('#f2').addEventListener('input', (e) => { d[e.target.name] = e.target.value; });
      $('#back').onclick = () => { step = 1; draw(); };
      $('#f2').addEventListener('submit', async (e) => {
        e.preventDefault(); const btn = $('button[type=submit]', e.target); btn.disabled = true;
        try { const r = await api('/institutions', { method: 'POST', body: d }); brandWipe(); await afterAuth(r); toast(`${r.institution.short} is live!`); setTimeout(() => nav('/app'), 400); }
        catch (err) { $('#e2').textContent = err.message; btn.disabled = false; }
      });
    }
  };
  draw(); preview();
}
