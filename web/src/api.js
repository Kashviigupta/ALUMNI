// Thin fetch wrapper with token + clear errors.
export const session = {
  get token() { return localStorage.getItem('av_token'); },
  set token(v) { v ? localStorage.setItem('av_token', v) : localStorage.removeItem('av_token'); },
};

export async function api(path, { method = 'GET', body, raw } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (session.token) headers.Authorization = `Bearer ${session.token}`;
  const nk = path.startsWith('/news') && localStorage.getItem('av_news_key'); if (nk) headers['X-News-Key'] = nk;
  let res;
  if (import.meta.env.VITE_STATIC) {
    const { demoFetch } = await import('./demo/backend.js');
    res = await demoFetch(path, { method, body: body !== undefined ? JSON.parse(JSON.stringify(body)) : undefined, token: session.token, headers });
  } else try { res = await fetch(`/api${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined }); }
  catch { throw new Error('Cannot reach the server. Check your connection and try again.'); }
  if (raw) return res;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status; err.code = data.code; throw err;
  }
  return data;
}
