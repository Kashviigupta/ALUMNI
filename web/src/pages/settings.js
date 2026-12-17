import { api, session } from '../api.js';
import { esc, $, $$, icon, toast, modal } from '../ui.js';
import { pageHead } from './_shared.js';
import { CLUSTER_NAMES } from '../state.js';
import { logout } from '../main.js';

const BG = ['First-generation learner', 'Hindi-medium schooling', 'Tier-2 city', 'Career switch', 'Scholarship student', 'Rural background', 'Hostel life', 'Late bloomer'];
const HELP = ['Answer questions', 'Mentor', 'Review resumes', 'Mock interviews', 'Guest lecture', 'Post jobs', 'Refer candidates', '15-min calls'];

export default async function settings({ root, state }) {
  const u = state.user; const set = (arr) => new Set(arr || []);
  root.innerHTML = `${pageHead('Settings & Privacy', 'You control what is visible. Data is collected only for stated purposes under the DPDP Act, 2023. Phone numbers and personal emails stay hidden unless you choose otherwise.')}
  <form class="grid g2" id="sf" style="align-items:start"><div class="card col"><h3>Profile</h3><label class="f">Name<input name="name" value="${esc(u.name)}" maxlength="60" /></label><label class="f">City<input name="city" value="${esc(u.city || '')}" maxlength="40" /></label><label class="f">LinkedIn profile link<input name="linkedin" type="url" value="${esc(u.linkedin || '')}" maxlength="200" placeholder="https://www.linkedin.com/in/your-name" /></label><label class="f">Phone number (optional)<input name="phone" type="tel" value="${esc(u.phone || '')}" maxlength="24" placeholder="+91 98765 43210" autocomplete="tel" /></label>${u.role === 'alumni' ? `<label class="f">Bio<textarea name="bio" maxlength="400">${esc(u.bio || '')}</textarea></label><div class="grid g2"><label class="f">Company<input name="company" value="${esc(u.company || '')}" /></label><label class="f">Title<input name="title" value="${esc(u.title || '')}" /></label></div>` : ''}
    <label class="f">Skills (comma separated)<input name="skills" value="${esc((u.skills || []).join(', '))}" /></label>${u.role !== 'faculty' && u.role !== 'admin' ? `<label class="f">Career path<select name="cluster">${Object.entries(CLUSTER_NAMES).map(([k, v]) => `<option value="${k}" ${u.cluster === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>` : ''}
    ${u.role === 'alumni' ? `<div><div class="xs dim" style="margin-bottom:8px">How I can help (the Give-Back Menu)</div><div class="row wrap" id="help">${HELP.map((h) => `<button type="button" class="chip ${set(u.help).has(h) ? 'on' : ''}" data-h="${h}" aria-pressed="${set(u.help).has(h)}">${h}</button>`).join('')}</div></div><label class="f">Monthly mentoring limit (hours)<input name="hoursPerMonth" type="number" min="0" max="40" value="${u.hoursPerMonth}" /></label>` : ''}
    ${u.role !== 'admin' && u.role !== 'faculty' ? `<div><div class="xs dim" style="margin-bottom:8px">Background tags - used only to match you with people who started like you</div><div class="row wrap" id="bg">${BG.map((h) => `<button type="button" class="chip ${set(u.background).has(h) ? 'on' : ''}" data-b="${h}" aria-pressed="${set(u.background).has(h)}">${h}</button>`).join('')}</div></div>` : ''}
    <button class="btn primary" type="submit">Save profile</button></div>
  <div class="col"><div class="card col"><h3>Consent</h3>${[['directory', 'List me in the alumni directory', 'Others in your institution can find your profile.'], ['contact', 'Show my email to people I message', 'Off by default.'], ['phone', 'Show my phone number on my profile', 'Off by default. Your college can always see it in its own records.'], ['newsletter', 'Send me the alumni newsletter', 'Campus news and success stories.']].map(([k, t, s]) => `<label class="row" style="align-items:flex-start"><input type="checkbox" name="c_${k}" style="width:auto;margin-top:4px" ${u.consent?.[k] ? 'checked' : ''} /><span><b>${t}</b><div class="xs muted">${s}</div></span></label>`).join('')}<p class="xs dim">You can change any consent at any time. Saving applies it immediately.</p></div>
  <div class="card col"><h3>Resume</h3><p class="sm muted">Upload a PDF (max 400 KB). Alumni and faculty at your college can open it, for example when you ask for a referral or a resume review. Students cannot see other students' resumes.</p><div id="rs"></div><div class="row wrap"><input type="file" id="rf" accept="application/pdf,.pdf" hidden /><button type="button" class="btn" id="rup">Upload PDF</button><button type="button" class="btn ghost" id="rrm" hidden>Remove</button></div></div>
  <div class="card col"><h3>Your data</h3><p class="sm muted">View, download or delete everything we hold about you.</p><div class="row wrap"><button type="button" class="btn" id="exp">Download my data</button><button type="button" class="btn danger" id="del">Delete my account</button></div><p class="xs dim">Questions or complaints? Contact your institution's grievance officer via the Alumni Cell.</p></div></div></form>`;
  const toggle = (sel, attr) => $$(sel, root).forEach((b) => b.addEventListener('click', () => { const on = !b.classList.contains('on'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }));
  toggle('#help .chip'); toggle('#bg .chip');
  const drawResume = () => { $('#rs').innerHTML = state.user.resumeName ? `<div class="chip good">Uploaded: ${esc(state.user.resumeName)}</div>` : '<div class="xs dim">No resume uploaded yet.</div>'; $('#rrm').hidden = !state.user.resumeName; $('#rup').textContent = state.user.resumeName ? 'Replace PDF' : 'Upload PDF'; };
  drawResume();
  $('#rup').onclick = () => $('#rf').click();
  $('#rf').onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    if (f.size > 400 * 1024) return toast('Please keep the resume under 400 KB.', 'err');
    const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(f); });
    try { const r = await api('/me/resume', { method: 'PUT', body: { name: f.name, data } }); state.user.resumeName = r.resume.name; drawResume(); toast('Resume uploaded'); } catch (err) { toast(err.message, 'err'); }
  };
  $('#rrm').onclick = async () => { await api('/me/resume', { method: 'DELETE' }); delete state.user.resumeName; drawResume(); toast('Resume removed'); };
  $('#sf').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); const body = { name: f.name, city: f.city, skills: f.skills.split(',').map((s) => s.trim()).filter(Boolean), linkedin: f.linkedin, phone: f.phone, consent: { directory: !!f.c_directory, contact: !!f.c_contact, phone: !!f.c_phone, newsletter: !!f.c_newsletter } };
    if (f.bio !== undefined) body.bio = f.bio; if (f.company !== undefined) body.company = f.company; if (f.title !== undefined) body.title = f.title; if (f.cluster) body.cluster = f.cluster; if (f.hoursPerMonth !== undefined) body.hoursPerMonth = +f.hoursPerMonth;
    if ($('#help')) body.help = $$('#help .chip.on').map((b) => b.dataset.h); if ($('#bg')) body.background = $$('#bg .chip.on').map((b) => b.dataset.b);
    try { const r = await api('/me', { method: 'PATCH', body }); Object.assign(state.user, r.user); toast('Settings saved'); } catch (err) { toast(err.message, 'err'); }
  });
  $('#exp').onclick = async () => { const res = await api('/me/export', { raw: true }); const blob = await res.blob(); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'my-alumniverse-data.json'; a.click(); URL.revokeObjectURL(a.href); toast('Download started'); };
  $('#del').onclick = () => { const m = modal(`<h3 style="margin-bottom:8px">Delete your account?</h3><p class="muted sm" style="margin-bottom:16px">This permanently removes your profile, messages and mentoring records. This cannot be undone.</p><div class="row"><button class="btn" id="no">Keep my account</button><button class="btn danger" id="yes">Delete permanently</button></div>`); $('#no', m.el).onclick = m.close; $('#yes', m.el).onclick = async () => { try { await api('/me', { method: 'DELETE' }); m.close(); toast('Account deleted'); logout(); } catch (e) { toast(e.message, 'err'); } }; };
}
