// ABHIRAM.EXE server: serves the game, the account API and the shared live world.
//   GET  /                       the game (index.html, style.css, src/, assets/ only)
//   GET  /api/health             { ok, players, store }
//   POST /api/register {name,password}  → { token, name, char }
//   POST /api/login    {name,password}  → { token, name, char }
//   POST /api/logout   (Authorization: Bearer <token>)
//   WS   /ws   first message {t:'hello', token, char}; then {t:'state'} 10×/s, {t:'chat', text}, {t:'emote'}
// Authority: the server owns accounts, sessions, chat and who is online. Each client simulates its own movement;
// the server only checks it is plausible (finite, inside the world, sane speed) and relays it to everyone else.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { createStore } from './store.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +process.env.PORT || 10000;
const PUBLIC = ['index.html', 'style.css', 'manifest.webmanifest', 'src', 'assets'];
const CHAR_IDS = new Set(['explorer', 'crimson', 'volt', 'ghost', 'robot', 'fox', 'luna']);
const RESERVED = new Set(['admin', 'system', 'server', 'moderator', 'mod', 'root', 'abhiram', 'abhiramexe', 'claude', 'anthropic']);
const MAX_PLAYERS = 64, WORLD = 1030, MAX_SPEED = 70; // m/s (fast travel teleports are allowed separately)
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm', '.efk': 'application/octet-stream', '.dds': 'application/octet-stream', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.hdr': 'application/octet-stream' };

const store = await createStore();
console.log(`[store] ${store.kind}${store.kind === 'memory' ? ' (accounts reset on restart; set DATABASE_URL for Postgres)' : ''}`);

// ── tiny fixed-window rate limiter ──
const buckets = new Map();
function limited(key, max, windowMs) {
  const now = Date.now(); let b = buckets.get(key);
  if (!b || b.reset < now) { b = { n: 0, reset: now + windowMs }; buckets.set(key, b); }
  return ++b.n > max;
}
setInterval(() => { const now = Date.now(); for (const [k, b] of buckets) if (b.reset < now) buckets.delete(k); }, 60_000).unref();
const ipOf = req => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

// ── validation ──
const validName = n => typeof n === 'string' && /^[A-Za-z0-9_-]{3,16}$/.test(n) && !RESERVED.has(n.toLowerCase());
const validPass = p => typeof p === 'string' && p.length >= 6 && p.length <= 72;
const cleanText = t => String(t ?? '').replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240);

// ── HTTP ──
async function readJson(req, limit = 4096) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > limit) throw Object.assign(new Error('too large'), { status: 413 }); chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { throw Object.assign(new Error('bad json'), { status: 400 }); }
}
function send(res, status, body, headers = {}) {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': typeof body === 'object' && !Buffer.isBuffer(body) ? 'application/json' : 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff', ...headers });
  res.end(data);
}
async function api(req, res, url) {
  const ip = ipOf(req);
  if (url.pathname === '/api/health') return send(res, 200, { ok: true, players: players.size, store: store.kind });
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' });
  if (url.pathname === '/api/register') {
    if (limited('reg:' + ip, 6, 3600_000)) return send(res, 429, { error: 'Too many new accounts from your network. Try again in an hour.' });
    const { name, password } = await readJson(req);
    if (!validName(name)) return send(res, 400, { error: 'Name: 3–16 letters, numbers, _ or -.' });
    if (!validPass(password)) return send(res, 400, { error: 'Password: 6–72 characters.' });
    const u = await store.createUser(name, password);
    if (!u) return send(res, 409, { error: 'That name is taken.' });
    return send(res, 200, { token: await store.createSession(u.id), name: u.name, char: u.char });
  }
  if (url.pathname === '/api/login') {
    if (limited('login:' + ip, 12, 600_000)) return send(res, 429, { error: 'Too many attempts. Wait 10 minutes.' });
    const { name, password } = await readJson(req);
    if (typeof name !== 'string' || typeof password !== 'string' || name.length > 16 || password.length > 72) return send(res, 400, { error: 'Enter your name and password.' });
    const u = await store.checkLogin(name, password);
    if (!u) return send(res, 401, { error: 'Wrong name or password.' });
    return send(res, 200, { token: await store.createSession(u.id), name: u.name, char: u.char });
  }
  if (url.pathname === '/api/logout') {
    const tok = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (tok) await store.deleteSession(tok);
    return send(res, 200, { ok: true });
  }
  return send(res, 404, { error: 'Not found' });
}
async function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
  if (rel.endsWith('/')) rel += 'index.html';
  const top = rel.split('/')[0];
  if (!PUBLIC.includes(top)) return send(res, 404, 'Not found');
  const file = path.resolve(ROOT, rel);
  if (!file.startsWith(ROOT + path.sep)) return send(res, 403, 'Forbidden');
  try {
    const st = await fs.stat(file); if (!st.isFile()) return send(res, 404, 'Not found');
    const ext = path.extname(file).toLowerCase();
    const cache = top === 'assets' ? 'public, max-age=86400' : 'no-cache';
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
    if (req.method === 'HEAD') return res.end();
    (await fs.open(file)).createReadStream().pipe(res);
  } catch { send(res, 404, 'Not found'); }
}
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (url.pathname === '/favicon.ico') { res.writeHead(204); return res.end(); }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
    return await serveStatic(req, res, url);
  } catch (e) { console.error('[http]', e.message); if (!res.headersSent) send(res, e.status || 500, { error: e.status ? e.message : 'Server error' }); }
});

// ── live world ──
const players = new Map(); // id → { id, name, char, x,y,z, ry, a, ws, last, lastPos }
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2048 });
const broadcast = (msg, except) => { const s = JSON.stringify(msg); for (const p of players.values()) if (p !== except && p.ws.readyState === 1) p.ws.send(s); };
const pub = p => ({ id: p.id, name: p.name, char: p.char, x: p.x, y: p.y, z: p.z, ry: p.ry, a: p.a });

wss.on('connection', (ws, req) => {
  const ip = ipOf(req); let me = null; ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  const helloTimer = setTimeout(() => { if (!me) ws.close(4001, 'hello timeout'); }, 8000);
  ws.on('message', async raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!me) {
      if (m.t !== 'hello' || limited('hello:' + ip, 30, 60_000)) return ws.close(4002, 'bad hello');
      const u = await store.userForToken(m.token).catch(() => null);
      if (!u) { ws.send(JSON.stringify({ t: 'error', code: 'auth', msg: 'Session expired. Please sign in again.' })); return ws.close(4003, 'auth'); }
      if (players.size >= MAX_PLAYERS && ![...players.values()].some(p => p.id === u.id)) { ws.send(JSON.stringify({ t: 'error', code: 'full', msg: 'The city is full right now.' })); return ws.close(4004, 'full'); }
      // one live connection per account: the newest wins
      const old = players.get(u.id); if (old) { old.ws.send(JSON.stringify({ t: 'error', code: 'replaced', msg: 'Signed in somewhere else.' })); old.ws.close(4005, 'replaced'); players.delete(u.id); broadcast({ t: 'leave', id: u.id }); }
      const char = CHAR_IDS.has(m.char) ? m.char : u.char;
      if (char !== u.char) store.setChar(u.id, char).catch(() => {});
      me = { id: u.id, name: u.name, char, x: 0, y: 2, z: 34, ry: 0, a: 0, ws, last: Date.now(), lastPos: Date.now(), chatT: [] };
      players.set(me.id, me); clearTimeout(helloTimer);
      ws.send(JSON.stringify({ t: 'welcome', you: pub(me), players: [...players.values()].filter(p => p !== me).map(pub), chat: await store.recentChat(40).catch(() => []) }));
      broadcast({ t: 'join', p: pub(me) }, me);
      return;
    }
    me.last = Date.now();
    if (m.t === 'state') {
      const { x, y, z, ry, a } = m;
      if (![x, y, z, ry].every(Number.isFinite) || Math.abs(x) > WORLD || Math.abs(z) > WORLD || y < -20 || y > 400) return;
      const dt = Math.max(0.05, (Date.now() - me.lastPos) / 1000), dist = Math.hypot(x - me.x, z - me.z);
      if (dist / dt > MAX_SPEED && !m.tp) return;                          // implausible move: ignore (client corrects)
      me.x = x; me.y = y; me.z = z; me.ry = ry; me.a = a === 1 || a === 2 || a === 3 ? a : 0; me.lastPos = Date.now(); me.dirty = true;
    } else if (m.t === 'chat') {
      const text = cleanText(m.text); if (!text) return;
      const now = Date.now(); me.chatT = me.chatT.filter(t => now - t < 10_000);
      if (me.chatT.length >= 5 || (me.chatT.length && now - me.chatT[me.chatT.length - 1] < 700)) return ws.send(JSON.stringify({ t: 'error', code: 'slow', msg: 'Slow down a little.' }));
      me.chatT.push(now);
      const msg = await store.addChat(me.id, me.name, text).catch(() => ({ id: 0, name: me.name, text, ts: now }));
      broadcast({ t: 'chat', m: msg });
    } else if (m.t === 'char' && CHAR_IDS.has(m.char)) {
      me.char = m.char; store.setChar(me.id, m.char).catch(() => {}); broadcast({ t: 'char', id: me.id, char: me.char });
    } else if (m.t === 'emote' && !limited('emote:' + me.id, 6, 10_000)) {
      broadcast({ t: 'emote', id: me.id }, me);
    }
  });
  ws.on('close', () => { clearTimeout(helloTimer); if (me && players.get(me.id) === me) { players.delete(me.id); broadcast({ t: 'leave', id: me.id }); } });
  ws.on('error', () => {});
});
// 10 Hz snapshots of everyone who moved; heartbeat + idle kick
let tick = 0;
setInterval(() => {
  const moved = []; for (const p of players.values()) if (p.dirty) { moved.push([p.id, +p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +p.ry.toFixed(3), p.a]); p.dirty = false; }
  if (moved.length) broadcast({ t: 'snap', ts: Date.now(), p: moved });
  if (++tick % 100 === 0) for (const p of players.values()) if (Date.now() - p.last > 120_000) p.ws.close(4006, 'idle');
}, 100);
setInterval(() => { for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); } }, 10_000);

server.listen(PORT, () => console.log(`[http] ABHIRAM.EXE on :${PORT}`));
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { wss.clients.forEach(ws => ws.close(1001, 'server restarting')); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); });
