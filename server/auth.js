import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
let SECRET = process.env.ALUMNIVERSE_SECRET;
if (!SECRET) {
  const f = path.join(dir, '.secret');
  try { SECRET = fs.readFileSync(f, 'utf8'); } catch {
    SECRET = crypto.randomBytes(32).toString('hex');
    try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(f, SECRET, { mode: 0o600 }); } catch { /* ephemeral secret */ }
  }
}

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(pw, salt, 32);
  return `${salt.toString('hex')}:${h.toString('hex')}`;
}
export function verifyPassword(pw, stored) {
  const [s, h] = String(stored || '').split(':');
  if (!s || !h) return false;
  const a = crypto.scryptSync(pw, Buffer.from(s, 'hex'), 32);
  const b = Buffer.from(h, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const b64 = (x) => Buffer.from(x).toString('base64url');
export function signToken(payload, ttlSec = 60 * 60 * 24 * 7) {
  const body = b64(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec }));
  const sig = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}
export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const exp = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  const a = Buffer.from(sig); const b = Buffer.from(exp);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try { const p = JSON.parse(Buffer.from(body, 'base64url').toString()); return p.exp > Date.now() / 1000 ? p : null; } catch { return null; }
}

export const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
export const randomToken = () => crypto.randomBytes(24).toString('hex');

// ---------- two-step sign-in (TOTP, RFC 6238) ----------
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const newTotpSecret = () => [...crypto.randomBytes(32)].map((b) => B32[b & 31]).join('');
function hotp(secret, counter) {
  let bits = ''; for (const c of secret) bits += B32.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2))); const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', key).update(msg).digest(); const o = h[19] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}
export const totpOk = (secret, code, now = Date.now()) => { const c = Math.floor(now / 30000); return /^\d{6}$/.test(code) && [-1, 0, 1].some((d) => crypto.timingSafeEqual(Buffer.from(hotp(secret, c + d)), Buffer.from(code))); };
export const totpNow = (secret) => hotp(secret, Math.floor(Date.now() / 30000));
