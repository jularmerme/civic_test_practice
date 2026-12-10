#!/usr/bin/env node
// Zero-dependency server for Civics Coach.
//   npm start            -> http://localhost:3000
//   npm run start:open   -> also opens your browser
//   PORT=8080 npm start  -> custom port
// Besides the static files it exposes ONE tiny API that keeps the accounts in data/users.json.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const ROOT = __dirname;
const PORT = parseInt(process.env.PORT, 10) || 3000;
const DATA_DIR = path.join(ROOT, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const MAX_BODY = 5 * 1024 * 1024;
const ALLOWED = ['index.html', 'privacy.html', 'sw.js', 'manifest.webmanifest', 'css' + path.sep, 'js' + path.sep, 'icons' + path.sep];          // only the web app is served as static files
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};
const SEC = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'",
};
function send(res, code, body, type, extra) {
  res.writeHead(code, Object.assign({ 'Content-Type': type || 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }, SEC, extra || {}));
  res.end(body);
}
const json = (res, code, obj) => send(res, code, JSON.stringify(obj), 'application/json; charset=utf-8');

/* ---------- server-side validation: never trust what the browser sends ---------- */
const EMAIL_RX = /^[A-Za-z0-9._%+\-]{1,64}@[A-Za-z0-9\-]{1,63}(\.[A-Za-z0-9\-]{1,63})*\.[A-Za-z]{2,24}$/;
const NAME_RX = /^[\p{L}][\p{L}\p{M}' .\-]{1,49}$/u;
const SALT_RX = /^[A-Za-z0-9+\/=]{16,200}$/, HASH_RX = /^[A-Za-z0-9+\/=]{40,200}$/;
const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
function plain(v, depth) {
  depth = depth || 0; if (depth > 6) return null;
  if (Array.isArray(v)) return v.slice(0, 2000).map(x => plain(x, depth + 1));
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v).slice(0, 2000)) { if (BAD_KEYS.has(k)) continue; o[k] = plain(v[k], depth + 1); } return o; }
  if (typeof v === 'string') return v.replace(/[\u0000-\u001F\u007F<>]/g, '').slice(0, 500);
  if (typeof v === 'number' && isFinite(v)) return v;
  if (typeof v === 'boolean') return v;
  return null;
}
function cleanUser(u) {
  if (!u || typeof u !== 'object') return null;
  if (!Number.isInteger(u.id) || u.id < 1 || u.id > 999999) return null;
  const name = typeof u.name === 'string' ? u.name.normalize('NFKC').replace(/[\u0000-\u001F\u007F<>]/g, '').replace(/\s+/g, ' ').trim() : '';
  const email = typeof u.email === 'string' ? u.email.normalize('NFKC').trim().toLowerCase() : '';
  const p = u.pass;
  if (!NAME_RX.test(name) || email.length > 254 || !EMAIL_RX.test(email)) return null;
  if (!p || typeof p.salt !== 'string' || typeof p.hash !== 'string' || !SALT_RX.test(p.salt) || !HASH_RX.test(p.hash)) return null;
  if (!Number.isInteger(p.iter) || p.iter < 100000 || p.iter > 2000000) return null;
  const r = u.rec;                                                     // optional recovery-code hash (never the code itself)
  const rec = (r && typeof r === 'object' && typeof r.salt === 'string' && typeof r.hash === 'string' && SALT_RX.test(r.salt) && HASH_RX.test(r.hash)
    && Number.isInteger(r.iter) && r.iter >= 100000 && r.iter <= 2000000) ? { iter: r.iter, salt: r.salt, hash: r.hash, created: Number(r.created) || 0 } : null;
  const out = {
    id: u.id, name, email,
    pass: { alg: 'PBKDF2-SHA256', iter: p.iter, salt: p.salt, hash: p.hash },
    createdAt: Number(u.createdAt) || Date.now(), updatedAt: Number(u.updatedAt) || 0,
    progress: plain(u.progress) || {}, settings: plain(u.settings) || {},
  };
  if (rec) out.rec = rec;
  return out;
}
function cleanDB(o) {
  const out = { version: 1, updatedAt: Date.now(), users: [] };
  if (!o || typeof o !== 'object' || !Array.isArray(o.users)) return out;
  const ids = new Set(), mails = new Set();
  for (const u of o.users.slice(0, 5000)) { const c = cleanUser(u); if (!c || ids.has(c.id) || mails.has(c.email)) continue; ids.add(c.id); mails.add(c.email); out.users.push(c); }
  return out;
}

/* ---------- request guard for the API: same-origin only, custom header (blocks cross-site forms), rate limit ---------- */
const hits = [];
function guard(req) {
  const host = (req.headers.host || '').toLowerCase();
  if (host !== `localhost:${PORT}` && host !== `127.0.0.1:${PORT}`) return 'Bad host';
  const origin = req.headers.origin;
  if (origin && origin !== `http://${host}`) return 'Bad origin';
  if (req.headers['x-requested-with'] !== 'civics') return 'Missing header';
  const now = Date.now(); while (hits.length && now - hits[0] > 60000) hits.shift();
  if (hits.length >= 120) return 'Too many requests';
  hits.push(now); return '';
}
function readBody(req, cb) {
  let size = 0; const chunks = []; let dead = false;
  req.on('data', c => { size += c.length; if (size > MAX_BODY) { dead = true; req.destroy(); return; } chunks.push(c); });
  req.on('end', () => { if (!dead) cb(Buffer.concat(chunks).toString('utf8')); });
  req.on('error', () => {});
}
function saveUsers(db) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = USERS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, USERS_FILE);                                            // atomic: never leaves a half-written file
}
function api(req, res) {
  const bad = guard(req); if (bad) return json(res, bad === 'Too many requests' ? 429 : 403, { ok: false, error: bad });
  if (req.method === 'GET') {
    try { const raw = fs.existsSync(USERS_FILE) ? fs.readFileSync(USERS_FILE, 'utf8') : ''; return json(res, 200, cleanDB(raw.trim() ? JSON.parse(raw) : null)); }
    catch (e) { return json(res, 200, cleanDB(null)); }
  }
  if (req.method === 'POST') {
    if (!/^application\/json/i.test(req.headers['content-type'] || '')) return json(res, 415, { ok: false, error: 'JSON only' });
    return readBody(req, text => {
      try { const db = cleanDB(JSON.parse(text)); saveUsers(db); json(res, 200, { ok: true, users: db.users.length }); }
      catch (e) { json(res, 400, { ok: false, error: 'Invalid data' }); }
    });
  }
  return json(res, 405, { ok: false, error: 'Method not allowed' });
}

const server = http.createServer((req, res) => {
  let urlPath; try { urlPath = decodeURIComponent(req.url.split('?')[0]); } catch (e) { return send(res, 400, 'Bad request'); }
  if (urlPath === '/api/users') return api(req, res);
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
  if (urlPath.endsWith('/')) urlPath += 'index.html';
  const file = path.normalize(path.join(ROOT, urlPath));
  const rel = path.relative(ROOT, file);
  if (rel.startsWith('..') || path.isAbsolute(rel) || !ALLOWED.some(a => rel === a || rel.startsWith(a))) return send(res, 404, 'Not found');
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, 'Not found');
    send(res, 200, data, TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', { 'Cache-Control': 'no-cache' });
  });
});

server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is busy. Try: set PORT=3001 && npm start` : e.message);
  process.exit(1);
});
server.listen(PORT, '127.0.0.1', () => {
  const url = `http://localhost:${PORT}`;
  console.log(`Civics Coach running at ${url}  (Ctrl+C to stop)`);
  console.log(`Accounts are saved to ${USERS_FILE}`);
  console.log('Use Chrome or Edge and allow the microphone.');
  if (process.argv.includes('--open')) {
    const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
    exec(cmd);
  }
});
