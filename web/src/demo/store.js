// Static-demo store: seeded in the browser, saved to localStorage so a reload keeps your changes.
import { seedDatabase } from '../../../server/seed.js';
const KEY = 'alumniverse_demo_db_v1';
export let db;
let timer;
export function load() {
  try { const s = localStorage.getItem(KEY); if (s) { db = JSON.parse(s); return db; } } catch { /* seed below */ }
  db = seedDatabase(); save(true); return db;
}
export function save(now = false) {
  const w = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* storage full or blocked */ } };
  if (now) return w();
  clearTimeout(timer); timer = setTimeout(w, 300);
}
export function resetDemo() { try { localStorage.removeItem(KEY); } catch { /* ignore */ } location.reload(); }
