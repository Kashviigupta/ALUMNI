// Data store. The app works on an in-memory copy and writes changes behind it:
//   DATABASE_URL set   -> PostgreSQL, one row per record (use this for a real deployment)
//   otherwise          -> data/db.json (local use, or a host with a persistent disk)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { seedDatabase } from './seed.js';
import { emptyDatabase } from './seedextras.js';
import { COLLECTIONS, ensureShape } from './shape.js';
import { scheduleExportWrite } from './exportfiles.js';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const FILE = process.env.ALUMNIVERSE_DB || path.join(dir, 'db.json');
const MEMORY = process.env.ALUMNIVERSE_DB === ':memory:';
export let db;
export let ready = false;
let timer = null; let pg = null;
const demo = () => (process.env.DEMO ? process.env.DEMO === '1' : process.env.NODE_ENV !== 'production');
const initial = () => (demo() ? seedDatabase() : emptyDatabase());

export function load({ fresh = false } = {}) {
  if (!fresh && !MEMORY) {
    let raw = null; try { raw = fs.readFileSync(FILE, 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    if (raw !== null) { db = ensureShape(JSON.parse(raw)); ready = true; scheduleExportWrite(db, true); return db; } // a damaged file stops the start instead of being overwritten
  }
  db = initial(); ready = true; save(true); if (!MEMORY) scheduleExportWrite(db, true);
  return db;
}
const writeFile = () => { try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); const tmp = `${FILE}.tmp`; fs.writeFileSync(tmp, JSON.stringify(db), { mode: 0o600 }); fs.renameSync(tmp, FILE); } catch (e) { console.error('persist failed', e.message); } };
export function save(now = false) {
  if (MEMORY || !ready) return;
  if (!pg) { if (now) return writeFile(); clearTimeout(timer); timer = setTimeout(writeFile, 300); }
  else if (!timer) timer = setTimeout(() => { timer = null; flush(); }, 250);
  scheduleExportWrite(db);
}

// ---------- PostgreSQL ----------
const hash = (s) => crypto.createHash('md5').update(s).digest('base64');
let known = new Map(); let busy = Promise.resolve();
const rows = () => { const out = new Map(); const put = (c, id, doc) => out.set(`${c}\u0001${id}`, JSON.stringify(doc)); COLLECTIONS.forEach((c) => db[c].forEach((x, i) => { x.id ||= `${c}_${Date.now().toString(36)}_${i}_${crypto.randomBytes(3).toString('hex')}`; put(c, x.id, { ...x, _o: i }); })); Object.entries(db.resumes).forEach(([k, v]) => put('resumes', k, v)); put('meta', 'meta', db.meta); return out; };
export function flush() {
  if (!pg) { if (!MEMORY && ready) { clearTimeout(timer); writeFile(); } return Promise.resolve(); }
  busy = busy.then(async () => {
    if (!ready) return; const cur = rows(); const next = new Map(); const up = []; cur.forEach((doc, k) => { const h = hash(doc); next.set(k, h); if (known.get(k) !== h) up.push([k, doc]); }); const gone = [...known.keys()].filter((k) => !cur.has(k)); if (!up.length && !gone.length) return;
    await pg.query('BEGIN');
    try {
      for (let i = 0; i < up.length; i += 200) { const part = up.slice(i, i + 200); await pg.query('INSERT INTO alumni_one_docs (collection, id, doc) SELECT * FROM unnest($1::text[], $2::text[], $3::jsonb[]) ON CONFLICT (collection, id) DO UPDATE SET doc = EXCLUDED.doc, updated_at = now()', [part.map(([k]) => k.split('\u0001')[0]), part.map(([k]) => k.split('\u0001')[1]), part.map(([, d]) => d)]); }
      if (gone.length) await pg.query('DELETE FROM alumni_one_docs d USING unnest($1::text[], $2::text[]) AS g(c, i) WHERE d.collection = g.c AND d.id = g.i', [gone.map((k) => k.split('\u0001')[0]), gone.map((k) => k.split('\u0001')[1])]);
      await pg.query('COMMIT'); known = next;
    } catch (e) { await pg.query('ROLLBACK').catch(() => {}); throw e; }
  }).catch((e) => { console.error('database write failed, will retry:', e.message); if (!timer) timer = setTimeout(() => { timer = null; flush(); }, 3000); });
  return busy;
}
export const pending = () => !!timer;
export async function connect() {
  const { default: PG } = await import('pg'); const url = process.env.DATABASE_URL;
  const c = new PG.Client({ connectionString: url, ...(process.env.PGSSL === '1' ? { ssl: { rejectUnauthorized: true } } : {}), keepAlive: true });
  c.on('error', (e) => { console.error('database connection lost, restarting:', e.message); process.exit(1); });
  await c.connect();
  // One server at a time owns the data. During a deploy the new one waits here until the old one has saved and left.
  await c.query("SELECT pg_advisory_lock(hashtext('alumni_one_writer'))");
  await c.query('CREATE TABLE IF NOT EXISTS alumni_one_docs (collection text NOT NULL, id text NOT NULL, doc jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (collection, id))');
  const { rows: rs } = await c.query('SELECT collection, id, doc FROM alumni_one_docs'); pg = c;
  if (rs.length) { const d = { resumes: {}, meta: {} }; rs.forEach((r) => { if (r.collection === 'resumes') d.resumes[r.id] = r.doc; else if (r.collection === 'meta') d.meta = r.doc; else (d[r.collection] ||= []).push(r.doc); }); Object.values(d).forEach((l) => { if (Array.isArray(l)) { l.sort((a, b) => a._o - b._o); l.forEach((x) => delete x._o); } }); db = ensureShape(d); } else db = initial();
  ready = true; await flush(); if (!known.size) throw new Error('could not write to the database'); scheduleExportWrite(db, true); return db;
}
export async function close() { if (timer) { clearTimeout(timer); timer = null; } await flush(); if (pg) { ready = false; await pg.end().catch(() => {}); } }
