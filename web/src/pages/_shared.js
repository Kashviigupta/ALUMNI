import { api } from '../api.js';
import { esc, $, $$, avatar, icon, chips, modal, toast, timeAgo, fmtDate, fmtTime } from '../ui.js';
import { badgeChips } from './_badges.js';

export const score = (n) => `<span class="score" style="--p:${n}" title="Match score ${n}%"><span>${n}</span></span>`;
export const verifiedMark = (u) => (u.verified ? `<span class="verified" title="Verified alum">${icon('check', 14)}</span>` : '');
export const pageHead = (title, sub, right = '') => `<div class="page-head row between wrap"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div>${right}</div>`;

export function personCard(u, { actions = '', extra = '' } = {}) {
  return `<div class="card hover tilt shine" data-id="${esc(u.id)}"><div class="person">${avatar(u, 52)}<div class="grow"><div class="nm"><a href="#/app/${u.role && u.role !== 'alumni' ? 'people' : 'directory'}/${esc(u.id)}">${esc(u.name)}</a> ${verifiedMark(u)}</div><div class="rl">${esc(u.title || '')}${u.company ? ` at ${esc(u.company)}` : ''}</div><div class="xs dim">${u.batch ? `'${String(u.batch).slice(2)} - ` : ''}${esc(u.branch || '')} - ${esc(u.city || '')}</div></div>${u.score !== undefined ? score(u.score) : ''}</div>${extra}${actions ? `<div class="row wrap" style="margin-top:14px">${actions}</div>` : ''}</div>`;
}

// Request a mentor / resume review / micro-call, with an AI-drafted first message
export function openRequestModal(a, { kind = 'mentor', onDone } = {}) {
  const KINDS = [['mentor', 'Mentoring'], ['micro', '15-min micro-mentoring'], ['resume', 'Resume review'], ['mock', 'Mock interview'], ['referral', 'Referral request']];
  const m = modal(`<h3 style="margin-bottom:4px">Reach out to ${esc(a.name)}</h3><p class="muted sm" style="margin-bottom:14px">${esc(a.title || '')} ${a.company ? `at ${esc(a.company)}` : ''}. A clear, specific message gets answered.</p>
    <form class="col" id="rq" novalidate><label class="f">What do you need?<select name="kind">${KINDS.map(([v, t]) => `<option value="${v}" ${v === kind ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="f"><span class="row between"><span>Your message</span><button type="button" class="btn sm" id="draft">${icon('spark', 14)} Draft with AI</button></span><textarea name="message" required maxlength="600" placeholder="Introduce yourself, say what you want to achieve and what specifically you would like help with."></textarea></label>
    <p class="xs dim">Keep it on the platform: phone numbers and emails are blocked until you both agree to share them.</p><div class="field-err" id="rqe" role="alert"></div><button class="btn primary" type="submit">Send request</button></form>`, { title: 'Request' });
  $('#draft', m.el).onclick = async () => { try { const d = await api('/assistant/draft', { method: 'POST', body: { alumniId: a.id } }); $('textarea', m.el).value = d.draft; } catch (e) { toast(e.message, 'err'); } };
  $('#rq', m.el).addEventListener('submit', async (e) => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); const btn = $('button[type=submit]', m.el); btn.disabled = true;
    try { await api('/mentorships', { method: 'POST', body: { alumniId: a.id, ...f } }); m.close(); toast(`Request sent to ${a.name.split(' ')[0]}`); onDone?.(); }
    catch (err) { $('#rqe', m.el).textContent = err.message; btn.disabled = false; }
  });
}

export const statusChip = (s) => `<span class="chip ${{ pending: 'warn', accepted: 'good', completed: 'good', declined: 'bad', applied: '', referred: 'brand', interview: 'brand', offer: 'good', rejected: 'bad', open: 'good', closed: '', published: 'good', draft: 'warn', 'guide approved': 'brand', 'college verified': 'brand', cancelled: '', sent: 'warn', disputed: 'bad' }[s] || ''}">${esc(s)}</span>`;
export { badgeChips, esc, timeAgo, fmtDate, fmtTime };

// LinkedIn / phone / resume block shown on profiles. `viewer` decides whether the resume is visible.
export function contactBlock(u, viewer) {
  const canResume = u.resumeName && (viewer.id === u.id || ['alumni', 'faculty', 'admin'].includes(viewer.role));
  const bits = [
    u.linkedin ? `<a class="btn sm" href="${esc(u.linkedin)}" target="_blank" rel="noopener noreferrer">LinkedIn profile</a>` : '',
    u.phone ? `<a class="btn sm" href="tel:${esc(u.phone.replace(/[^\d+]/g, ''))}">Call ${esc(u.phone)}</a>` : '',
    canResume ? `<button class="btn sm" data-resume="${esc(u.id)}">View resume (PDF)</button>` : '',
  ].filter(Boolean);
  return bits.length ? `<div class="row wrap" style="gap:8px;margin-top:14px">${bits.join('')}</div>` : '';
}
export function bindResume(root) {
  $$('[data-resume]', root).forEach((b) => b.addEventListener('click', async () => {
    try {
      const r = await api(`/resume/${b.dataset.resume}`); const bin = atob(r.data); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })); const w = window.open(url, '_blank', 'noopener');
      if (!w) { const a = document.createElement('a'); a.href = url; a.download = r.name; a.click(); }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) { toast(e.message, 'err'); }
  }));
}
