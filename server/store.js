// Persistence for accounts, sessions and chat. Uses Postgres when DATABASE_URL is set (Render), otherwise an
// in-memory store (local testing; everything resets when the process restarts).
import crypto from 'node:crypto';
import { promisify } from 'node:util';
const scrypt = promisify(crypto.scrypt);

const SESSION_DAYS = 30;
const sha = s => crypto.createHash('sha256').update(s).digest('hex');

// scrypt password hashing: "scrypt$N$r$p$salt$hash" (base64)
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };
// async scrypt keeps the event loop free while a password is hashed
export async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const h = await scrypt(pw, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${h.toString('base64')}`;
}
export async function verifyPassword(pw, stored) {
  const [kind, N, r, p, salt, hash] = String(stored).split('$');
  if (kind !== 'scrypt') return false;
  const want = Buffer.from(hash, 'base64');
  const got = await scrypt(pw, Buffer.from(salt, 'base64'), want.length, { N: +N, r: +r, p: +p, maxmem: 64 * 1024 * 1024 });
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}
// a fixed dummy hash so login timing is the same whether or not the name exists
let DUMMY = null;

export async function createStore() {
  DUMMY = await hashPassword(crypto.randomBytes(12).toString('hex'));
  const url = process.env.DATABASE_URL;
  return url ? pgStore(url) : memoryStore();
}

function memoryStore() {
  const users = new Map(), sessions = new Map(), chat = []; let nextId = 1;
  return {
    kind: 'memory',
    async createUser(name, pw) {
      const key = name.toLowerCase(); if ([...users.values()].some(u => u.key === key)) return null;
      const u = { id: nextId++, name, key, pass: await hashPassword(pw), char: 'explorer' }; users.set(u.id, u); return { id: u.id, name: u.name, char: u.char };
    },
    async checkLogin(name, pw) {
      const u = [...users.values()].find(x => x.key === name.toLowerCase());
      const ok = await verifyPassword(pw, u ? u.pass : DUMMY); return ok && u ? { id: u.id, name: u.name, char: u.char } : null;
    },
    async createSession(userId) { const token = crypto.randomBytes(32).toString('base64url'); sessions.set(sha(token), { userId, exp: Date.now() + SESSION_DAYS * 864e5 }); return token; },
    async userForToken(token) { const s = sessions.get(sha(String(token))); if (!s || s.exp < Date.now()) return null; const u = users.get(s.userId); return u ? { id: u.id, name: u.name, char: u.char } : null; },
    async deleteSession(token) { sessions.delete(sha(String(token))); },
    async setChar(userId, char) { const u = users.get(userId); if (u) u.char = char; },
    async addChat(userId, name, text) { const m = { id: chat.length + 1, name, text, ts: Date.now() }; chat.push(m); if (chat.length > 200) chat.shift(); return m; },
    async recentChat(n = 40) { return chat.slice(-n); },
  };
}

async function pgStore(url) {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: url, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false }, max: 5 });
  await pool.query(`
    CREATE TABLE IF NOT EXISTS players (
      id SERIAL PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE, pass_hash TEXT NOT NULL,
      char_id TEXT NOT NULL DEFAULT 'explorer', created_at TIMESTAMPTZ NOT NULL DEFAULT now());
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
      expires_at TIMESTAMPTZ NOT NULL);
    CREATE TABLE IF NOT EXISTS chat (
      id BIGSERIAL PRIMARY KEY, player_id INTEGER REFERENCES players(id) ON DELETE SET NULL, name TEXT NOT NULL,
      text TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
    CREATE INDEX IF NOT EXISTS chat_time ON chat (created_at DESC);`);
  const row = r => r && { id: r.id, name: r.name, char: r.char_id };
  return {
    kind: 'postgres',
    async createUser(name, pw) {
      const r = await pool.query('INSERT INTO players (name, name_key, pass_hash) VALUES ($1, $2, $3) ON CONFLICT (name_key) DO NOTHING RETURNING id, name, char_id', [name, name.toLowerCase(), await hashPassword(pw)]);
      return row(r.rows[0]) || null;
    },
    async checkLogin(name, pw) {
      const r = await pool.query('SELECT id, name, char_id, pass_hash FROM players WHERE name_key = $1', [name.toLowerCase()]);
      const u = r.rows[0]; const ok = await verifyPassword(pw, u ? u.pass_hash : DUMMY); return ok && u ? row(u) : null;
    },
    async createSession(userId) {
      const token = crypto.randomBytes(32).toString('base64url');
      await pool.query(`INSERT INTO sessions (token_hash, player_id, expires_at) VALUES ($1, $2, now() + interval '${SESSION_DAYS} days')`, [sha(token), userId]);
      pool.query('DELETE FROM sessions WHERE expires_at < now()').catch(() => {});
      return token;
    },
    async userForToken(token) {
      const r = await pool.query('SELECT p.id, p.name, p.char_id FROM sessions s JOIN players p ON p.id = s.player_id WHERE s.token_hash = $1 AND s.expires_at > now()', [sha(String(token))]);
      return row(r.rows[0]) || null;
    },
    async deleteSession(token) { await pool.query('DELETE FROM sessions WHERE token_hash = $1', [sha(String(token))]); },
    async setChar(userId, char) { await pool.query('UPDATE players SET char_id = $1 WHERE id = $2', [char, userId]); },
    async addChat(userId, name, text) {
      const r = await pool.query('INSERT INTO chat (player_id, name, text) VALUES ($1, $2, $3) RETURNING id, name, text, created_at', [userId, name, text]);
      pool.query("DELETE FROM chat WHERE created_at < now() - interval '14 days'").catch(() => {});
      const m = r.rows[0]; return { id: +m.id, name: m.name, text: m.text, ts: new Date(m.created_at).getTime() };
    },
    async recentChat(n = 40) {
      const r = await pool.query('SELECT id, name, text, created_at FROM chat ORDER BY created_at DESC LIMIT $1', [n]);
      return r.rows.reverse().map(m => ({ id: +m.id, name: m.name, text: m.text, ts: new Date(m.created_at).getTime() }));
    },
  };
}
