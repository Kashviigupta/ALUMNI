// Signed webhooks. Only public https addresses are allowed, checked at connect time so DNS tricks cannot reach internal hosts.
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import crypto from 'node:crypto';
import { db, save } from './store.js';

const priv = new net.BlockList();
[['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]].forEach(([a, b]) => priv.addSubnet(a, b));
export const publicIp = (ip) => { if (net.isIPv4(ip)) return !priv.check(ip); const s = ip.toLowerCase(); return /^[23]/.test(s) && !s.startsWith('2002:') && !s.startsWith('2001:0:') && !s.startsWith('2001::') && !s.startsWith('2001:db8'); };
export function hookUrlOk(v) { try { const u = new URL(v); return u.protocol === 'https:' && !u.username && (!u.port || u.port === '443') && !net.isIP(u.hostname.replace(/^\[|\]$/g, '')) && u.hostname.includes('.'); } catch { return false; } }
const lookup = (host, opts, cb) => dns.lookup(host, { ...opts, all: true }, (e, list) => { if (e) return cb(e); const ok = list.filter((a) => publicIp(a.address)); if (!ok.length || ok.length !== list.length) return cb(new Error('address not allowed')); return opts.all ? cb(null, ok) : cb(null, ok[0].address, ok[0].family); });
export function emitWebhook(instId, event, data) {
  db.webhooks.filter((w) => w.instId === instId && (w.events.includes(event) || event === 'ping')).forEach((w) => {
    const body = JSON.stringify({ event, at: new Date().toISOString(), data }); const sig = crypto.createHmac('sha256', w.secret).update(body).digest('hex'); const u = new URL(w.url);
    const done = (status) => { w.last = { event, status, at: Date.now() }; save(); };
    const r = https.request({ host: u.hostname, path: u.pathname + u.search, method: 'POST', lookup, timeout: 8000, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), 'X-AlumniOne-Signature': `sha256=${sig}` } }, (x) => { x.resume(); done(x.statusCode); });
    r.on('timeout', () => r.destroy(new Error('timed out'))); r.on('error', (e) => done(e.message.slice(0, 80))); r.end(body);
  });
}
