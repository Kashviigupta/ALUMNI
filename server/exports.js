// Spreadsheet exports for the college: alumni, students and faculty as CSV.
// CSV opens directly in Excel (UTF-8 with a byte-order mark so names and cities display correctly).
import { db } from './store.js';

export const DATASETS = ['alumni', 'students', 'faculty'];
export const fileStatus = { live: false, files: {} }; // filled in by exportfiles.js when the server writes files

const iso = (v) => { const t = typeof v === 'number' ? v : Date.parse(v); return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : ''; };
const yn = (b) => (b ? 'Yes' : 'No');
const join = (a) => (Array.isArray(a) ? a.join('; ') : '');

const COLUMNS = {
  alumni: [
    ['Alumni ID', (u) => u.id], ['Name', (u) => u.name], ['Email', (u) => u.email], ['Phone', (u) => u.phone || ''], ['LinkedIn', (u) => u.linkedin || ''],
    ['Branch', (u) => u.branch], ['Graduation year', (u) => u.batch], ['City', (u) => u.city], ['Country', (u) => u.country || ''],
    ['Company', (u) => u.company || ''], ['Job title', (u) => u.title || ''], ['Career path', (u) => u.cluster || ''], ['Verified by college', (u) => yn(u.verified)],
    ['Resume uploaded', (u) => yn(u.resume)], ['Mentoring hours per month', (u) => u.hoursPerMonth ?? ''], ['Ways they can help', (u) => join(u.help)], ['Skills', (u) => join(u.skills)],
    ['Listed in directory', (u) => yn(u.consent?.directory)], ['Points', (u) => u.points ?? 0], ['Registered on', (u) => iso(u.createdAt)], ['Last active', (u) => iso(u.lastActive)],
  ],
  students: [
    ['Student ID', (u) => u.id], ['Name', (u) => u.name], ['Email', (u) => u.email], ['Phone', (u) => u.phone || ''], ['LinkedIn', (u) => u.linkedin || ''],
    ['Branch', (u) => u.branch], ['Year of study', (u) => u.year ?? ''], ['City', (u) => u.city], ['Career goal', (u) => u.goal || ''], ['Career path', (u) => u.cluster || ''],
    ['Skills', (u) => join(u.skills)], ['Interests', (u) => join(u.interests)], ['Resume uploaded', (u) => yn(u.resume)],
    ['Mentoring requests made', (u, d) => d.mentorships.filter((m) => m.studentId === u.id).length], ['Registered on', (u) => iso(u.createdAt)], ['Last active', (u) => iso(u.lastActive)],
  ],
  faculty: [
    ['Faculty ID', (u) => u.id], ['Name', (u) => u.name], ['Email', (u) => u.email], ['Phone', (u) => u.phone || ''], ['LinkedIn', (u) => u.linkedin || ''],
    ['Department', (u) => u.branch], ['Designation', (u) => u.title || ''], ['Industry coordinator', (u) => yn(u.coordinator)], ['City', (u) => u.city], ['Skills', (u) => join(u.skills)],
    ['Verified', (u) => yn(u.verified)], ['Registered on', (u) => iso(u.createdAt)], ['Last active', (u) => iso(u.lastActive)],
  ],
};
const ROLE = { alumni: 'alumni', students: 'student', faculty: 'faculty' };

export function table(dataset, instId, data = db) {
  const cols = COLUMNS[dataset];
  const people = data.users.filter((u) => u.instId === instId && u.role === ROLE[dataset]).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  return { header: cols.map((c) => c[0]), rows: people.map((u) => cols.map(([, f]) => f(u, data))) };
}

// Cells that start with = + - @ can run as formulas in Excel, so they are defused. Plain phone numbers and dates are left alone.
const cell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s) && !/^[+-]?\d[\d\s-]*$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = ({ header, rows }) => `\ufeff${[header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
export const csvFor = (dataset, instId, data = db) => toCsv(table(dataset, instId, data));

const newKey = () => [...globalThis.crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('');
const sameKey = (a, b) => { if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const clean = (p) => String(p || '').replace(/\.csv$/i, '');

// Public feed: Excel / Google Sheets can refresh from this URL on a schedule. Protected by a secret key the admin can rotate.
export function exportFeedRoutes(router, { limiter }) {
  router.get('/export/feed/:slug/:dataset', limiter(30, 60000), (req, res) => {
    const i = db.institutions.find((x) => x.slug === req.params.slug); const ds = clean(req.params.dataset);
    if (!i || !i.exportKey || !DATASETS.includes(ds) || !sameKey(i.exportKey, String(req.query.key || ''))) return res.status(404).json({ error: 'Not found.' });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
    res.send(csvFor(ds, i.id));
  });
}

export function exportAdminRoutes(router, { role, audit, inst }) {
  router.get('/admin/export-info', role('admin'), (req, res) => {
    const i = inst(req);
    res.json({
      slug: i.slug, key: i.exportKey || null, autoFiles: fileStatus.live,
      datasets: DATASETS.map((d) => ({ key: d, rows: db.users.filter((u) => u.instId === i.id && u.role === ROLE[d]).length, file: fileStatus.files[`${i.slug}/${d}`] || null })),
    });
  });
  router.get('/admin/export/:dataset', role('admin'), (req, res) => {
    const ds = clean(req.params.dataset); if (!DATASETS.includes(ds)) return res.status(404).json({ error: 'Unknown sheet.' });
    audit(req, 'export.download', ds);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', `attachment; filename="${inst(req).slug}-${ds}.csv"`);
    res.send(csvFor(ds, req.user.instId));
  });
  router.post('/admin/export-key', role('admin'), (req, res) => {
    const i = inst(req); i.exportKey = newKey(); audit(req, 'export.key.rotate', i.id); res.json({ key: i.exportKey });
  });
}
