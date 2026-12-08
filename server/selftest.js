// End-to-end check of the server with the in-memory store: register, login, wrong password, validation,
// two live players seeing each other move, chat relay, chat rate limit, static file guard.
import { spawn } from 'node:child_process';
import WebSocket from 'ws';

const PORT = 18000 + Math.floor(Math.random() * 1000), BASE = `http://127.0.0.1:${PORT}`;
const srv = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(PORT), DATABASE_URL: process.env.SELFTEST_DB || '' }, stdio: ['ignore', 'pipe', 'pipe'] });
srv.stderr.on('data', d => process.stderr.write('[srv] ' + d));
await new Promise((res, rej) => { srv.stdout.on('data', d => { if (String(d).includes('on :')) res(); }); setTimeout(() => rej(new Error('server did not start')), 15000); });
let pass = 0, fail = 0;
const check = (name, ok, extra = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const post = (p, body) => fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const u1 = 'tester_' + Math.floor(Math.random() * 1e4), u2 = 'friend_' + Math.floor(Math.random() * 1e4);

try {
  check('health', (await fetch(BASE + '/api/health').then(r => r.json())).ok === true);
  check('index served', (await fetch(BASE + '/').then(r => r.status)) === 200);
  check('server code not served', (await fetch(BASE + '/server/store.js').then(r => r.status)) === 404);
  check('traversal blocked', (await fetch(BASE + '/src/..%2f..%2fpackage.json').then(r => r.status)) >= 400);
  check('bad name rejected', (await post('/api/register', { name: 'a', password: 'secret1' })).status === 400);
  check('reserved name rejected', (await post('/api/register', { name: 'admin', password: 'secret1' })).status === 400);
  check('short password rejected', (await post('/api/register', { name: u1, password: '123' })).status === 400);
  const r1 = await post('/api/register', { name: u1, password: 'secret123' });
  check('register', r1.status === 200 && r1.body.token && r1.body.name === u1);
  check('duplicate name (any case) rejected', (await post('/api/register', { name: u1.toUpperCase(), password: 'other123' })).status === 409);
  check('wrong password rejected', (await post('/api/login', { name: u1, password: 'nope12345' })).status === 401);
  const l1 = await post('/api/login', { name: u1, password: 'secret123' });
  check('login', l1.status === 200 && !!l1.body.token);
  const r2 = await post('/api/register', { name: u2, password: 'hunter22' });
  check('second account', r2.status === 200);

  const open = (token, char) => new Promise((res, rej) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`); const inbox = [];
    ws.on('message', d => inbox.push(JSON.parse(d)));
    ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', token, char })));
    ws.on('error', rej);
    const t = setInterval(() => { const w = inbox.find(m => m.t === 'welcome' || m.t === 'error'); if (w) { clearInterval(t); res({ ws, inbox, welcome: w }); } }, 20);
  });
  const bad = await open('not-a-token', 'robot');
  check('bad token refused', bad.welcome.t === 'error' && bad.welcome.code === 'auth'); bad.ws.close();
  const A = await open(l1.body.token, 'robot');
  check('player A joins', A.welcome.t === 'welcome' && A.welcome.you.char === 'robot');
  const B = await open(r2.body.token, 'fox');
  check('player B sees A in welcome', B.welcome.players.some(p => p.name === u1 && p.char === 'robot'));
  await new Promise(r => setTimeout(r, 150));
  check('A told that B joined', A.inbox.some(m => m.t === 'join' && m.p.name === u2));
  A.ws.send(JSON.stringify({ t: 'state', x: 1, y: 2, z: 30, ry: 0.5, a: 1 }));
  await new Promise(r => setTimeout(r, 300));
  const snap = B.inbox.filter(m => m.t === 'snap').flatMap(m => m.p).find(p => p[0] === A.welcome.you.id);
  check('B receives A position', !!snap && snap[1] === 1 && snap[3] === 30 && snap[5] === 1);
  A.ws.send(JSON.stringify({ t: 'state', x: 300, y: 2, z: 300, ry: 0, a: 0 }));   // too fast, no teleport flag
  await new Promise(r => setTimeout(r, 250));
  const later = B.inbox.filter(m => m.t === 'snap').flatMap(m => m.p).filter(p => p[0] === A.welcome.you.id).pop();
  check('implausible move ignored', later && later[1] === 1);
  A.ws.send(JSON.stringify({ t: 'state', x: NaN, y: 2, z: 1, ry: 0 }));
  A.ws.send(JSON.stringify({ t: 'chat', text: 'hello <b>city</b>\u0007' }));
  await new Promise(r => setTimeout(r, 250));
  const chat = B.inbox.find(m => m.t === 'chat');
  check('chat relayed (text kept as text, control chars stripped)', chat && chat.m.text === 'hello <b>city</b>' && chat.m.name === u1);
  for (let i = 0; i < 4; i++) A.ws.send(JSON.stringify({ t: 'chat', text: 'spam ' + i }));
  await new Promise(r => setTimeout(r, 250));
  check('chat rate limit', A.inbox.some(m => m.t === 'error' && m.code === 'slow'));
  const C = await open(l1.body.token, 'explorer');
  await new Promise(r => setTimeout(r, 200));
  check('second login replaces first connection', A.inbox.some(m => m.t === 'error' && m.code === 'replaced'));
  const lo = await fetch(BASE + '/api/logout', { method: 'POST', headers: { authorization: 'Bearer ' + r2.body.token } });
  check('logout', lo.status === 200);
  const again = await open(r2.body.token, 'fox');
  check('logged-out token refused', again.welcome.t === 'error');
  for (const x of [B, C, again]) x.ws.close();
} catch (e) { fail++; console.log('FAIL  exception', e.message); }
srv.kill('SIGTERM');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
