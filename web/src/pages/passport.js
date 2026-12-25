import qrcode from 'qrcode-generator';
import { api } from '../api.js';
import { esc, $, $$, avatar, icon, logoMark, initials, toast, modal, emptyState, applyBrand, hexToRgb } from '../ui.js';
import { pageHead } from './_shared.js';
import { ROLE, config, save, confirmBox } from './_net.js';
import { publicNav } from './_public.js';

const KIND = { member: ['check', 'Member'], event: ['cal', 'Attended'], host: ['spark', 'Host'], mentor: ['users', 'Mentoring'], course: ['grad', 'Learning'], chapter: ['globe', 'Chapter'], project: ['flask', 'Project'] };
const link = (code) => `${location.origin}${location.pathname}#/passport/${code}`;
const day = (t) => new Date(t).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' });
const makeQr = (text) => { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q; };
const qrSvg = (q) => { const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`; return `<svg class="qr" viewBox="0 0 ${n + 8} ${n + 8}" role="img" aria-label="QR code that opens this passport" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#111"/></svg>`; };
const facts = (p) => [['Role', ROLE[p.role]], ['Batch', p.batch], ['Year', p.year], ['Department', p.branch], ['Member since', p.since && new Date(p.since).getFullYear()], ['Now', [p.title, p.company].filter(Boolean).join(', ')]].filter(([, v]) => v);

const identity = (p) => `<section class="pp-id" aria-label="Identity page"><header><span class="row" style="gap:12px">${logoMark(p, 40)}<b>${esc(p.institution)}</b></span><span class="pp-word">ALUMNI PASSPORT</span></header>
  <div class="pp-main">${avatar(p, 112)}<div class="grow"><h2>${esc(p.name)}</h2><p class="pp-ok ${p.valid ? '' : 'no'}">${icon(p.valid ? 'check' : 'shield', 16)} ${p.valid ? 'Verified by the college' : 'Not verified'}</p><dl>${facts(p).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div>${qrSvg(makeQr(link(p.code)))}</div>
  <footer class="mono">${esc(p.code)}</footer></section>`;
const stampList = (l) => `<ul class="stamps">${l.map((s) => `<li class="stamp k-${s.kind}"><span>${icon(KIND[s.kind][0], 22)}</span><small>${KIND[s.kind][1]}</small><b>${esc(s.title)}</b><em>${esc(s.detail)}</em>${s.at ? `<time>${day(s.at)}</time>` : ''}</li>`).join('')}</ul>`;
const journey = (l, own) => (l.length ? `<ol class="pp-line">${l.map((s) => `<li><b>${esc(s.year)}</b><div><strong>${esc(s.title)}</strong><span class="sm muted">${esc([s.org, s.label].filter(Boolean).join(', '))}</span></div>${own ? `<button class="icon-btn" data-del="${s.i}" aria-label="Remove ${esc(s.title)}">&times;</button>` : ''}</li>`).join('')}</ol>` : `<p class="sm muted">${own ? 'Add your degree, first job or any step you are proud of.' : 'Nothing shared yet.'}</p>`);

// Draws the identity page as a picture people can post or send
async function picture(p) {
  await document.fonts?.ready; const W = 1200, H = 760; const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const font = (w, s) => { x.font = `${w} ${s}px "Montserrat Variable", Montserrat, sans-serif`; };
  const fit = (t, w, s, max, min = 18) => { do { font(w, s); s -= 2; } while (x.measureText(t).width > max && s >= min); while (x.measureText(t).width > max && t.length > 4) t = `${t.slice(0, -4)}...`; return t; };
  const hex = p.colors?.brand || '#01d476'; const rgb = hexToRgb(hex).join(',');
  x.fillStyle = '#17181b'; x.fillRect(0, 0, W, H); const g = x.createLinearGradient(0, H * 0.4, W, H); g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(1, `rgba(${rgb},.45)`); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = '#fff'; x.fillText(fit(p.institution, 700, 34, 720), 60, 92); x.textAlign = 'right'; font(600, 22); x.fillStyle = '#d6d8de'; x.fillText('ALUMNI PASSPORT', W - 60, 88); x.textAlign = 'left';
  const cx = 170, cy = 300, r = 110; x.save(); x.beginPath(); x.arc(cx, cy, r, 0, 7); x.clip(); const img = $('.pp-id img.avatar');
  if (img?.complete && img.naturalWidth) x.drawImage(img, cx - r, cy - r, 2 * r, 2 * r); else { x.fillStyle = `hsl(${p.avatarHue ?? 260} 45% 38%)`; x.fillRect(cx - r, cy - r, 2 * r, 2 * r); x.fillStyle = '#fff'; font(700, 76); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(initials(p.name), cx, cy + 4); } x.restore();
  x.fillStyle = '#fff'; x.fillText(fit(p.name, 700, 54, 460, 30), 320, 250); font(600, 24); x.fillStyle = '#d6d8de'; x.fillText(p.valid ? 'Verified by the college' : 'Not verified', 320, 292);
  facts(p).forEach(([k, v], i) => { const fx = 320 + (i % 2) * 240, fy = 352 + Math.floor(i / 2) * 84; x.fillStyle = '#b4b7c1'; font(500, 19); x.fillText(k, fx, fy); x.fillStyle = '#fff'; x.fillText(fit(String(v), 600, 25, k === 'Now' ? 460 - (i % 2) * 240 : 222), fx, fy + 32); });
  const q = makeQr(link(p.code)); const n = q.getModuleCount(); const u = Math.floor(300 / (n + 8)); const s = u * (n + 8); const qx = W - 60 - s, qy = 180; x.fillStyle = '#fff'; x.fillRect(qx, qy, s, s); x.fillStyle = '#111'; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (q.isDark(a, b)) x.fillRect(qx + (b + 4) * u, qy + (a + 4) * u, u, u);
  x.fillStyle = '#d6d8de'; font(500, 20); x.textAlign = 'center'; x.fillText('Scan to check', qx + s / 2, qy + s + 34); x.textAlign = 'left'; x.fillStyle = '#fff'; font(600, 28); x.fillText(p.code, 60, H - 60); x.textAlign = 'right'; font(600, 24); x.fillText(`${p.stamps?.length || 0} stamps`, W - 60, H - 60);
  return new Promise((ok) => c.toBlob(ok, 'image/png'));
}

export default async function passport({ root, params, mode, reload }) {
  if (mode === 'public') {
    let p; try { p = await api(`/passport/${encodeURIComponent(params[0])}`); } catch (e) { const c = await config().catch(() => ({})); root.innerHTML = `${publicNav()}<div class="auth-wrap"><main class="glass auth-card col" id="main"><h1>Passport not found</h1><p class="muted">${esc(e.message)}</p>${c.demo ? '<p class="sm muted">This is the demo. A demo passport opens only in the browser where it was made.</p>' : ''}</main></div>`; return; }
    applyBrand({ colors: p.colors });
    root.innerHTML = `${publicNav()}<main class="pp-wrap" id="main">${identity(p)}${p.shared ? `${p.stamps ? `<section><h2>Stamps (${p.stamps.length})</h2>${stampList(p.stamps)}</section>` : ''}${p.journey ? `<section class="card"><h2>Journey</h2>${journey(p.journey)}</section>` : ''}` : `<p class="muted">${p.valid ? `${esc(p.name)} is a verified member. They have not shared the rest of their passport.` : 'This membership is not verified at the moment.'}</p>`}<p class="sm muted">Checking someone in person? Ask for photo ID if you are unsure.</p></main>`;
    return;
  }
  const [p, cfg] = await Promise.all([api('/me/passport'), config()]); const url = link(p.code);
  const sw = (k, t, d) => `<label class="pp-sw"><input type="checkbox" data-sh="${k}" ${p.share[k] ? 'checked' : ''} ${k !== 'on' && !p.share.on ? 'disabled' : ''}/><span><b>${t}</b><small>${d}</small></span></label>`;
  root.innerHTML = `${pageHead('Alumni Passport', 'Your proof of membership, and a record of what you have done with your college.', `<div class="row wrap noprint"><button class="btn" id="pdf">Print or save as PDF</button><button class="btn primary" id="png">Download picture</button></div>`)}
  ${identity(p)}
  <div class="grid pp-cols"><div class="col"><section class="card"><h3>Stamps (${p.stamps.length})</h3><p class="sm muted" style="margin:4px 0 16px">Added for you when they are earned, so everyone can trust them.</p>${stampList(p.stamps)}${p.stamps.length < 3 ? '<p class="sm" style="margin-top:14px">Next: <a class="link" href="#/app/events">go to an event</a>, <a class="link" href="#/app/hub/course">finish a course</a> or <a class="link" href="#/app/community">join a city chapter</a>.</p>' : ''}</section></div>
  <div class="col noprint-gap"><section class="card noprint"><h3>Sharing</h3>${sw('on', 'Share my passport', 'Anyone with the link or QR code can open it.')}${sw('photo', 'Photo', 'Show my photo.')}${sw('stamps', 'Stamps', 'Show what I have earned.')}${sw('journey', 'Journey', 'Show my timeline.')}<p class="xs dim">With sharing off, the QR code shows only your name, role, batch, college and whether you are verified. Details you hide in your profile stay hidden.${p.hiddenJourney ? ' Your journey is hidden because you hide your company or job title.' : ''}</p>${cfg.demo ? '<p class="xs dim">This is the demo, so the link and QR code work only in the browser or server they were made on.</p>' : ''}<button class="btn" id="cp">Copy link</button><a class="btn ghost" href="#/passport/${esc(p.code)}">See what others see</a></section>
  <section class="card"><div class="row between"><h3>Journey</h3><button class="btn sm noprint" id="st">Add a step</button></div>${journey(p.journey, true)}</section></div></div>`;
  $('#pdf').onclick = () => window.print();
  $('#png').onclick = async () => { try { const b = await picture(p); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'alumni-passport.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } catch { toast('The picture could not be made. Try Print instead.', 'err'); } };
  $('#cp').onclick = async () => { try { await navigator.clipboard.writeText(url); toast(p.share.on ? 'Link copied' : 'Link copied. Sharing is off, so it only confirms membership.'); } catch { modal(`<h3 style="margin-bottom:12px">Your passport link</h3><input readonly value="${esc(url)}" aria-label="Passport link" />`, { title: 'Link' }); } };
  $$('[data-sh]', root).forEach((i) => i.addEventListener('change', async () => { const r = await save(() => api('/me/passport', { method: 'PATCH', body: { [i.dataset.sh]: i.checked } }), 'Saved'); if (!r) { i.checked = !i.checked; return; } Object.assign(p.share, r); $$('[data-sh]', root).forEach((x) => { if (x.dataset.sh !== 'on') x.disabled = !p.share.on; }); }));
  $$('[data-del]', root).forEach((b) => b.addEventListener('click', () => confirmBox('Remove this step?', 'It also goes from your profile timeline.', 'Remove', async () => { if (await save(() => api(`/me/passport/steps/${b.dataset.del}`, { method: 'DELETE' }), 'Step removed')) reload(); })));
  $('#st').onclick = () => { const m = modal(`<h3 style="margin-bottom:12px">Add a step</h3><form class="col" id="sf2"><div class="grid g2"><label class="f">Year<input type="number" name="year" min="1950" max="${new Date().getFullYear() + 1}" value="${new Date().getFullYear()}" required /></label><label class="f">Type<select name="type">${Object.entries(p.stepTypes).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label></div><label class="f">What happened<input name="title" maxlength="80" required placeholder="Role, degree or achievement" /></label><label class="f">Where (optional)<input name="org" maxlength="80" /></label><div class="field-err" id="se" role="alert"></div><button class="btn primary">Add step</button></form>`, { title: 'Add a step' });
    $('#sf2', m.el).addEventListener('submit', async (e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); try { await api('/me/passport/steps', { method: 'POST', body: { ...f, year: +f.year } }); m.close(); toast('Step added'); reload(); } catch (err) { $('#se', m.el).textContent = err.message; } }); };
}

// Check-in window for the host of an event and the Alumni Cell
export async function checkIn(e) {
  let d; try { d = await api(`/events/${e.id}/attendees`); } catch (err) { return toast(err.message, 'err'); }
  const m = modal(`<h3 style="margin-bottom:4px">Check-in</h3><p class="sm muted" style="margin-bottom:14px">${esc(e.title)}</p>${d.open ? '<form class="row wrap" id="cif"><input class="grow" name="code" maxlength="200" placeholder="Passport number, like A1B2C3D4E5" aria-label="Passport number" style="width:auto" required /><button class="btn primary">Check in</button></form><p class="xs dim" style="margin:8px 0 0">Each person checked in gets a stamp in their passport.</p>' : '<p class="sm">Check-in opens two hours before the start.</p>'}<div id="cil" style="margin-top:14px"></div>`, { title: 'Check-in' });
  const go = async (body) => { const r = await save(() => api(`/events/${e.id}/checkin`, { method: 'POST', body })); if (!r) return draw(); d.items = r.items; toast(r.attended ? `${r.name} is checked in` : `${r.name} is no longer checked in`); draw(); };
  const draw = () => { $('#cil', m.el).innerHTML = d.items.length ? `<p class="sm">${d.items.filter((x) => x.attended).length} of ${d.items.length} here</p>${d.items.map((x) => `<label class="list-item row"><input type="checkbox" data-u="${esc(x.id)}" ${x.attended ? 'checked' : ''} ${d.open ? '' : 'disabled'}/>${avatar(x, 34)}<span class="grow">${esc(x.name)}</span></label>`).join('')}` : emptyState('Nobody has signed up yet'); $$('[data-u]', m.el).forEach((i) => i.addEventListener('change', () => go({ userId: i.dataset.u, present: i.checked }))); };
  draw(); $('#cif', m.el)?.addEventListener('submit', async (ev) => { ev.preventDefault(); const i = ev.target.code; const code = i.value.trim(); i.value = ''; await go({ code }); i.focus(); });
}
