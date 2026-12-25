// Static-demo store: seeded in the browser, saved to localStorage so a reload keeps your changes.
import { seedDatabase } from '../../../server/seed.js';
import { ensureShape } from '../../../server/shape.js';
const KEY = 'alumni_one_demo_db_v4';
try { localStorage.removeItem('alumni_one_demo_db_v3'); } catch { /* storage blocked */ } // older sample data
export let db;
let timer;
globalThis.demoPhoto = (k) => { const p = db?.photos.find((x) => x.id === k); return p ? `data:image/jpeg;base64,${p.data}` : ''; };
export function load() {
  try { const s = localStorage.getItem(KEY); if (s) { db = ensureShape(JSON.parse(s)); return db; } } catch { /* seed below */ }
  db = seedDatabase(); save(true); return db;
}
const w = () => { timer = null; try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* storage full or blocked */ } };
export function save(now = false) {
  if (now) return w();
  clearTimeout(timer); timer = setTimeout(w, 300);
}
// do not lose the last change when the tab is closed or reloaded straight away
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { if (timer) { clearTimeout(timer); w(); } });
export function resetDemo() { clearTimeout(timer); timer = null; try { localStorage.removeItem(KEY); } catch { /* ignore */ } location.reload(); }
