import { api } from '../api.js';
import { esc, $, $$, avatar, icon, toast, countUp } from '../ui.js';
import { pageHead } from './_shared.js';

export default async function roadmap({ root, query, nav }) {
  const r = await api(`/roadmap${query.cluster ? `?cluster=${encodeURIComponent(query.cluster)}` : ''}`);
  const stat = { done: 'Done', behind: 'Behind', current: 'Now', upcoming: 'Next' };
  root.innerHTML = `${pageHead('My AI Roadmap', 'A semester-by-semester plan built from the career paths of alumni who started like you. Every step shows who followed it - so each milestone is a conversation starter.')}
  <div class="grid g2" style="margin-bottom:20px"><div class="card"><label class="f">Career goal<select id="goal">${Object.entries(r.clusters).map(([k, v]) => `<option value="${k}" ${k === r.cluster ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label><p class="sub" style="margin-top:12px">${esc(r.note)}</p></div>
  <div class="card"><div class="row between"><h3>Progress</h3><b class="grad-text" style="font-size:28px"><span data-count="${r.progress}">0</span>%</b></div><div class="meter" style="margin:12px 0"><i style="width:${r.progress}%"></i></div>${r.replan ? `<div class="chip warn" style="white-space:normal;line-height:1.4">Re-planned: ${esc(r.replan)}</div>` : '<span class="chip good">On track</span>'}<p class="xs dim" style="margin-top:10px">Based on ${r.peers} alumni on this path. You are in semester ${r.currentSemester}.</p></div></div>
  <div id="steps">${r.steps.map((s) => `<div class="step ${s.status}"><div class="sem">Sem<b>${s.sem}</b></div><div><div class="row wrap" style="gap:8px"><h3 style="font-size:17px">${esc(s.title)}</h3><span class="chip ${s.status === 'current' ? 'brand' : s.status === 'behind' ? 'warn' : s.status === 'done' ? 'good' : ''}">${stat[s.status]}</span></div><p class="sm muted" style="margin:4px 0 10px">${esc(s.resource)}</p>
    ${s.alumni.length ? `<div class="row wrap"><span class="xs dim">${s.evidence}% of alumni on this path did this - ask:</span>${s.alumni.map((a) => `<a class="chip brand" href="#/app/directory/${esc(a.id)}" title="${esc(a.title)} at ${esc(a.company)}">${esc(a.name)}</a>`).join('')}</div>` : '<span class="xs dim">No alum has logged this step yet - blueprint step.</span>'}</div>
    <button class="check ${s.done ? 'on' : ''}" data-step="${s.key}" aria-pressed="${s.done}" aria-label="Mark '${esc(s.title)}' ${s.done ? 'not done' : 'done'}">${icon('check', 16)}</button></div>`).join('')}</div>`;
  $$('[data-count]', root).forEach((el) => countUp(el, +el.dataset.count));
  $('#goal', root).addEventListener('change', (e) => nav(`/app/roadmap?cluster=${e.target.value}`));
  $$('[data-step]', root).forEach((b) => b.addEventListener('click', async () => { const on = !b.classList.contains('on'); try { await api('/roadmap/progress', { method: 'POST', body: { cluster: r.cluster, step: b.dataset.step, done: on } }); toast(on ? 'Milestone completed - nice!' : 'Marked as not done'); nav(`/app/roadmap?cluster=${r.cluster}&t=${Date.now()}`); } catch (e) { toast(e.message, 'err'); } }));
}
