// Matching, retrieval and moderation logic.
// Deliberately transparent and dependency-free: lexical retrieval + rule-based scoring (the "cold start" path
// in the concept note). Every answer cites the alumni posts it came from; nothing is generated from thin air.

const STOP = new Set('a an the and or but of to in on for with is are was were be been how do does did i my me we you your it its this that these those what when where which who whom can could should would will shall at as by from if so not no yes about into than then there their they them our us have has had get got just very more most some any also want need like'.split(' '));

export const tokenize = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9+#&\s-]/g, ' ').split(/\s+/).filter((t) => t.length > 2 && !STOP.has(t));
export const jaccard = (a, b) => {
  const A = new Set(a); const B = new Set(b); if (!A.size || !B.size) return 0;
  let i = 0; A.forEach((x) => B.has(x) && i++); return i / (A.size + B.size - i);
};

// ---------- moderation: toxicity + early PII ----------
const TOXIC = ['idiot', 'stupid', 'moron', 'shut up', 'hate you', 'dumb', 'loser', 'kill yourself', 'bastard', 'bitch', 'asshole', 'fuck', 'shit'];
const PAID = /(pay me|paid (coaching|mentoring|course)|buy my (course|program|coaching)|whatsapp me for fees|send money)/i;
export function moderate(text) {
  const t = String(text || '').toLowerCase();
  if (TOXIC.some((w) => t.includes(w))) return { blocked: true, reason: 'That message looks abusive and was blocked. Please keep conversations respectful - the code of conduct applies to everyone.' };
  if (/(?:\+?\d[\s().-]?){10,}/.test(t)) return { blocked: true, reason: 'Please do not share phone numbers yet. Early conversations stay on the platform for everyone\'s safety.' };
  if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/.test(t)) return { blocked: true, reason: 'Please do not share email addresses yet. Early conversations stay on the platform for everyone\'s safety.' };
  if (PAID.test(t)) return { blocked: true, reason: 'Selling paid services to students is not allowed on this platform.' };
  return { blocked: false };
}

// ---------- recognition ----------
export function badgesFor(u) {
  const b = []; const p = u.points || 0;
  if (p >= 1000) b.push({ key: 'platinum', label: 'Platinum Guide' }); else if (p >= 600) b.push({ key: 'gold', label: 'Gold Guide' }); else if (p >= 300) b.push({ key: 'silver', label: 'Silver Guide' }); else if (p >= 100) b.push({ key: 'bronze', label: 'Bronze Guide' });
  if ((u.mentored || 0) >= 10) b.push({ key: 'mentor10', label: '10+ students mentored' });
  if ((u.responseRate || 0) >= 90) b.push({ key: 'responder', label: 'Quick responder' });
  if ((u.rating || 0) >= 4.7) b.push({ key: 'loved', label: 'Top rated' });
  return b;
}

// ---------- "Seniors Who Were Like Me" ----------
// Background similarity matters as much as branch: same hometown tier, first-generation, medium of schooling, career switch...
export function similarityScore(me, a) {
  const reasons = []; const shared = []; let s = 0;
  if (me.branch && a.branch === me.branch) { s += 22; reasons.push(`Same branch (${a.branch})`); }
  const mb = me.background || []; const ab = a.background || [];
  const common = mb.filter((x) => ab.includes(x));
  if (common.length) { s += Math.min(36, 20 + common.length * 8); common.forEach((c) => { shared.push(c); reasons.push(`Shares your background: ${c}`); }); }
  if (me.cluster && a.cluster === me.cluster) { s += 24; reasons.push('Walked the path you want'); }
  const mine = [...(me.skills || []), ...(me.interests || [])].map((x) => x.toLowerCase());
  const overlap = (a.skills || []).filter((x) => mine.includes(x.toLowerCase()));
  if (overlap.length) { s += Math.min(12, overlap.length * 6); reasons.push(`Skills in common: ${overlap.slice(0, 2).join(', ')}`); }
  if (me.home && a.city === me.home) { s += 6; reasons.push(`Based in ${a.city}, near your hometown`); }
  if (me.role === 'alumni' && me.batch) { const d = Math.abs(me.batch - a.batch); if (d <= 1) { s += 30; reasons.push(d === 0 ? 'Batchmate' : 'Within a year of your batch'); } }
  return { score: Math.min(99, Math.round(s)), reasons: reasons.slice(0, 4), shared };
}

export function rankMentors(me, pool, n = 5) {
  const ranked = pool.map((u) => {
    const sim = similarityScore(me, u); let s = sim.score * 0.65; const reasons = [...sim.reasons];
    const left = (u.hoursPerMonth || 0) - (u.hoursUsed || 0);
    if (left > 0) { s += 10; reasons.push('Has time this month'); } else s -= 15;
    s += ((u.rating || 4) - 3) * 4 + ((u.responseRate || 60) / 100) * 6;
    s += Math.max(0, 5 - (u.mentored || 0) * 0.4); // fairness: lift less-visible alumni, spread load
    return { user: u, score: Math.max(1, Math.min(99, Math.round(s))), reasons: reasons.slice(0, 3) };
  }).sort((a, b) => b.score - a.score);
  return ranked.slice(0, n);
}

// ---------- AI roadmap grounded in alumni career events ----------
export function roadmapFor(me, cluster, pool, blueprint, doneKeys) {
  const curSem = Math.min(8, Math.max(1, ((me.year || 1) * 2) - 1));
  const peers = pool.filter((a) => a.cluster === cluster);
  const steps = blueprint.map((b, i) => {
    const key = `s${i}`;
    const who = peers.filter((a) => (a.careerPath || []).some((e) => e.tag === b.tag))
      .map((a) => ({ a, m: similarityScore({ ...me, cluster }, a).score })).sort((x, y) => y.m - x.m).slice(0, 3).map((x) => x.a);
    const done = doneKeys.includes(key);
    const status = done ? 'done' : b.sem < curSem ? 'behind' : b.sem <= curSem + 1 ? 'current' : 'upcoming';
    const followed = peers.filter((a) => (a.careerPath || []).some((e) => e.tag === b.tag)).length;
    return { key, ...b, done, status, alumni: who, followedBy: followed, evidence: peers.length ? Math.round((followed / peers.length) * 100) : 0 };
  });
  const behind = steps.filter((s) => s.status === 'behind').length;
  return {
    steps, currentSemester: curSem, peers: peers.length,
    progress: Math.round((steps.filter((s) => s.done).length / steps.length) * 100),
    note: peers.length < 3 ? 'Few alumni have walked this path yet, so this plan uses the standard blueprint until more career data arrives.' : `Built from ${peers.length} alumni who followed this path. Percentages show how many of them completed each step.`,
    replan: behind ? `${behind} earlier milestone${behind > 1 ? 's are' : ' is'} pending. Re-planned: finish the easiest one this month and move the rest into your next semester.` : null,
  };
}

// ---------- retrieval-grounded assistant ----------
export function answerQuestion(msg, questions, alumni, me) {
  const qt = tokenize(msg);
  const docs = []; questions.forEach((q) => q.answers.forEach((a) => docs.push({ q, a, tokens: tokenize(q.title + ' ' + a.body) })));
  const df = {}; docs.forEach((d) => new Set(d.tokens).forEach((t) => { df[t] = (df[t] || 0) + 1; }));
  const N = Math.max(1, docs.length);
  const scored = docs.map((d) => {
    const set = new Set(d.tokens); let s = 0; qt.forEach((t) => { if (set.has(t)) s += Math.log(1 + N / (1 + (df[t] || 0))); });
    return { d, s: s + (d.a.accepted ? 0.4 : 0) };
  }).filter((x) => x.s > 1.2).sort((x, y) => y.s - x.s).slice(0, 2);
  const mine = new Set(qt);
  const suggested = alumni.filter((u) => u.id !== me.id).map((u) => ({ u, s: [...(u.skills || []), u.title || '', u.company || '', u.cluster || ''].join(' ').toLowerCase().split(/\W+/).filter((w) => mine.has(w)).length + (u.cluster === me.cluster ? 0.5 : 0) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 3).map((x) => x.u);
  if (!scored.length) return { grounded: false, confidence: 0, answer: 'I could not find a good answer in past alumni replies, and I do not want to guess. Post it on Ask an Alum so someone who has been there can answer - or message one of the alumni below.', sources: [], suggested: suggested.map((u) => u.id) };
  const top = scored[0]; const conf = Math.min(95, Math.round(40 + top.s * 12));
  const lead = top.d.a.body.length > 360 ? top.d.a.body.slice(0, 357).replace(/\s+\S*$/, '') + '...' : top.d.a.body;
  return {
    grounded: true, confidence: conf,
    answer: `Based on what alumni have shared here: ${lead}`,
    sources: scored.map((x) => ({ questionId: x.d.q.id, title: x.d.q.title, authorId: x.d.a.authorId, snippet: x.d.a.body.slice(0, 140) + (x.d.a.body.length > 140 ? '...' : '') })),
    suggested: [...new Set([...scored.map((x) => x.d.a.authorId), ...suggested.map((u) => u.id)])].slice(0, 3),
  };
}

export function draftMessage(me, a, ask) {
  const first = a.name.split(' ')[0];
  const goal = (me.goal || 'build a career in my field').replace(/^./, (c) => c.toLowerCase());
  const bg = (me.background || [])[0] ? ` I am also ${me.background[0].toLowerCase().replace('learner', 'learner')}, so your journey feels close to mine.` : '';
  const what = ask || `a quick piece of advice on ${(a.skills && a.skills[0]) || 'getting started'}`;
  return `Hi ${first}, I am ${me.name.split(' ')[0]}, a year ${me.year || ''} ${me.branch || ''} student. I want to ${goal}, and I noticed you went from ${a.branch} here to ${a.title} at ${a.company}.${bg} Could I ask for ${what}? Even 15 minutes would help, and I will come prepared with specific questions. Thank you for your time!`.replace(/\s{2,}/g, ' ');
}
