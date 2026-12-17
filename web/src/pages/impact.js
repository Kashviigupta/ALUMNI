import { api } from '../api.js';
import { esc, $, $$, avatar, icon, countUp, enableTilt, timeAgo, inr, emptyState } from '../ui.js';
import { pageHead, badgeChips } from './_shared.js';

export default async function impact({ root }) {
  const [d, lb] = await Promise.all([api('/impact'), api('/leaderboard')]);
  const kp = [[d.studentsMentored, 'Students mentored'], [d.mentoringSessions, 'Mentoring sessions'], [d.jobsReferred, 'Jobs referred'], [d.lecturesDelivered, 'Lectures and events'], [d.alumniOnPlatform, 'Alumni on the platform'], [d.citiesReached, 'Cities reached'], [d.projectsPublished, 'Projects published'], [d.fundsPledged, 'Funds pledged (INR)']];
  const maxPts = Math.max(1, ...lb.departments.map((x) => x.points));
  root.innerHTML = `${pageHead('Wall of Impact', 'Proof that giving back works. Every number comes from real mentoring, referral, lecture and project records on the platform.')}
  <div class="grid g4 stagger">${kp.map(([n, t]) => `<div class="card kpi tilt shine"><b class="grad-text" style="font-size:36px" data-count="${n}">0</b><span>${t}</span></div>`).join('')}</div>
  <div class="grid g2" style="margin-top:22px"><div class="card"><h3>Alumni Mentor of the Year - leaderboard</h3>${d.mentorOfTheYear.map((a, i) => `<div class="list-item"><b style="width:24px;color:${i === 0 ? 'var(--warn)' : 'var(--text-3)'}">${i + 1}</b>${avatar(a, 42)}<div class="grow"><a href="#/app/directory/${esc(a.id)}"><b>${esc(a.name)}</b></a><div class="xs muted">${esc(a.title)} at ${esc(a.company)}</div><div class="row wrap" style="gap:4px;margin-top:4px">${badgeChips(a.badges.slice(0, 2))}</div></div><b>${a.points}</b><span class="xs dim">pts</span></div>`).join('')}</div>
  <div class="card"><h3>Department leaderboard</h3><p class="sub" style="margin-bottom:12px">Recognition points earned by alumni of each department.</p>${lb.departments.map((x) => `<div style="margin:10px 0"><div class="row between sm"><span>${esc(x.branch)} <span class="xs dim">${x.alumni} alumni</span></span><b>${x.points}</b></div><div class="meter"><i style="width:${Math.round(x.points / maxPts * 100)}%"></i></div></div>`).join('')}</div></div>
  <div class="grid g2" style="margin-top:18px"><div class="card"><h3>Recent thank-yous</h3>${d.thanks.length ? d.thanks.map((t) => `<div class="list-item" style="align-items:flex-start">${avatar(t.from, 34)}<div><div class="sm">"${esc(t.note)}"</div><div class="xs dim">${esc(t.from?.name || 'A student')} thanked <a href="#/app/directory/${esc(t.alumni?.id)}">${esc(t.alumni?.name)}</a> - ${timeAgo(t.at)}</div></div></div>`).join('') : emptyState('No thank-yous yet')}</div>
  <div class="card"><h3>Alumni achievements</h3>${d.achievements.length ? d.achievements.map((a) => `<div class="list-item">${avatar(a, 38)}<div class="grow"><a href="#/app/directory/${esc(a.id)}"><b>${esc(a.name)}</b></a><div class="xs muted">${esc(a.note)}</div></div><span class="chip good">${a.mentored}</span></div>`).join('') : emptyState('Achievements appear as alumni give back')}</div></div>`;
  $$('[data-count]', root).forEach((el) => countUp(el, +el.dataset.count)); enableTilt(root);
}
