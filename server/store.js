import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { seedDatabase } from './seed.js';
import { scheduleExportWrite } from './exportfiles.js';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const FILE = process.env.ALUMNIVERSE_DB || path.join(dir, 'db.json');
export let db;
let timer = null;

export function load({ fresh = false } = {}) {
  if (!fresh) { try { db = JSON.parse(fs.readFileSync(FILE, 'utf8')); scheduleExportWrite(db, true); return db; } catch { /* seed below */ } }
  db = seedDatabase();
  save(true); scheduleExportWrite(db, true);
  return db;
}
export function save(now = false) {
  if (process.env.ALUMNIVERSE_DB === ':memory:') return;
  const write = () => { try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); const tmp = `${FILE}.tmp`; fs.writeFileSync(tmp, JSON.stringify(db)); fs.renameSync(tmp, FILE); } catch (e) { console.error('persist failed', e.message); } };
  if (now) return write();
  clearTimeout(timer); timer = setTimeout(write, 300); scheduleExportWrite(db);
}
