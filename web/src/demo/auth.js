// Static-demo auth. Not secure: everything runs in the visitor's own browser
// against sample data, so there is nothing to protect. The real server uses scrypt + HMAC.
const h = (s) => { let a = 0x811c9dc5, b = 0x1b873593; for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 16777619); b = Math.imul(b + s.charCodeAt(i), 2246822519) ^ (b >>> 13); } return (a >>> 0).toString(16) + (b >>> 0).toString(16); };
export const hashPassword = (pw) => `demo:${h(String(pw))}`;
export const verifyPassword = (pw, stored) => stored === hashPassword(pw);
export const signToken = (payload, ttl = 604800) => btoa(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttl }));
export const verifyToken = (t) => { try { const p = JSON.parse(atob(t)); return p.exp > Date.now() / 1000 ? p : null; } catch { return null; } };
export const sha256 = (s) => h(String(s)) + h(`${s}#`);
export const randomToken = () => [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('');
export const newTotpSecret = () => null;
export const totpOk = () => false;
