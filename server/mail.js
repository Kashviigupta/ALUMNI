// Outgoing email. Set SMTP_URL (e.g. smtps://user:pass@smtp.example.com) and MAIL_FROM to switch it on.
import nodemailer from 'nodemailer';
const url = process.env.SMTP_URL; const from = process.env.MAIL_FROM;
const tx = url && from ? nodemailer.createTransport(url) : null;
export const mailReady = () => !!tx && !!(process.env.APP_URL || process.env.RENDER_EXTERNAL_URL);
export const outbox = []; // last messages, kept for tests only
export function sendMail(to, subject, text) {
  if (process.env.ALUMNIVERSE_DB === ':memory:') { outbox.push({ to, subject, text }); }
  if (!mailReady() || !to) return;
  tx.sendMail({ from, to, subject: String(subject).replace(/[\r\n]+/g, ' ').slice(0, 180), text }).catch((e) => console.error('mail failed:', e.message));
}
