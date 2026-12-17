// Keeps ready-to-open CSV files up to date on disk: data/exports/<institution>/<sheet>.csv
// Rewritten (only when the content changed) shortly after any change to the data.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DATASETS, csvFor, fileStatus } from './exports.js';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'exports');
const last = new Map(); let timer;

export function writeExportFiles(db) {
  fileStatus.live = true;
  for (const inst of db.institutions) {
    const folder = path.join(dir, inst.slug);
    for (const ds of DATASETS) {
      try {
        const csv = csvFor(ds, inst.id, db); const key = `${inst.slug}/${ds}`;
        if (last.get(key) === csv && fs.existsSync(path.join(folder, `${ds}.csv`))) continue;
        fs.mkdirSync(folder, { recursive: true });
        const tmp = path.join(folder, `${ds}.csv.tmp`); fs.writeFileSync(tmp, csv); fs.renameSync(tmp, path.join(folder, `${ds}.csv`));
        last.set(key, csv); fileStatus.files[key] = { path: `data/exports/${key}.csv`, updatedAt: Date.now(), rows: Math.max(0, csv.split('\r\n').length - 2) };
      } catch (e) { console.error('export write failed', e.message); }
    }
  }
}
export function scheduleExportWrite(db, now = false) {
  if (process.env.ALUMNIVERSE_DB === ':memory:') return;
  clearTimeout(timer); if (now) return writeExportFiles(db);
  timer = setTimeout(() => writeExportFiles(db), 1500); timer.unref?.();
}
