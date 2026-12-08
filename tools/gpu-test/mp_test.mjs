// Two real browsers on the real GPU: register two explorers, both play online, see each other move, chat
// (including an HTML injection attempt that must arrive as plain text), then resume a saved session.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const URL = process.argv[2] || 'http://127.0.0.1:8790/';
const OUT = process.argv[3] || 'shots_mp';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--force_high_performance_gpu', '--ignore-gpu-blocklist'] });
let pass = 0, fail = 0; const check = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${x ? '  ' + x : ''}`); };
const tag = Math.floor(Math.random() * 1e4);
async function joinAs(name, char, size) {
  const ctx = await browser.newContext({ viewport: size });
  const page = await ctx.newPage(); page.setDefaultTimeout(120000);
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/favicon|theme\.mp3/.test(m.text())) errors.push(m.text()); });
  page.on('dialog', d => { errors.push('DIALOG ' + d.message()); d.dismiss(); });
  await page.goto(URL);
  await page.waitForFunction(() => window.__game && !document.getElementById('auth-form').hidden, null, { timeout: 120000 });
  await page.click(`#char-pick [data-id="${char}"]`);
  await page.click('#auth-tabs [data-k="register"]');
  await page.fill('#auth-name', name); await page.fill('#auth-pass', 'pw-' + name);
  await page.screenshot({ path: `${OUT}/${name}_0_lobby.png` });
  await page.click('#auth-go');
  await page.waitForFunction(() => window.__game.net.online, null, { timeout: 30000 });
  return { ctx, page, errors };
}
const A = await joinAs('ava_' + tag, 'robot', { width: 1366, height: 768 });
const B = await joinAs('ben_' + tag, 'crimson', { width: 390, height: 844 });
await A.page.waitForTimeout(2500);
const countA = await A.page.textContent('#online'), countB = await B.page.textContent('#online');
check('both see 2 explorers online', /^2 /.test(countA) && /^2 /.test(countB), `${countA} | ${countB}`);
const seesB = await A.page.evaluate(n => [...__game.net.remotes.values()].some(r => r.name === n && r.char === 'crimson'), 'ben_' + tag);
check('A sees B (name + character)', seesB);
// A walks; B should see A arrive at the same place
await A.page.keyboard.down('KeyW'); await A.page.keyboard.down('ShiftLeft'); await A.page.waitForTimeout(2500); await A.page.keyboard.up('ShiftLeft'); await A.page.keyboard.up('KeyW');
await A.page.waitForTimeout(1200);
const posA = await A.page.evaluate(() => __game.player.root.position.toArray());
const seenA = await B.page.evaluate(n => { const r = [...__game.net.remotes.values()].find(r => r.name === n); return r && r.avatar.group.position.toArray(); }, 'ava_' + tag);
const err = seenA ? Math.hypot(posA[0] - seenA[0], posA[2] - seenA[2]) : 999;
check('B sees A where A really is', err < 1.0, `error ${err.toFixed(2)} m`);
// B looks at A for a screenshot
await B.page.evaluate(n => { const r = [...__game.net.remotes.values()].find(r => r.name === n); const p = __game.player; const g = r.avatar.group.position, q = p.root.position; p.st.camYaw = Math.atan2(q.x - g.x, q.z - g.z); p.st.camPitch = 0.2; }, 'ava_' + tag);
await B.page.waitForTimeout(1200);
await B.page.screenshot({ path: `${OUT}/ben_1_sees_ava.png` });
await A.page.evaluate(n => { const r = [...__game.net.remotes.values()].find(r => r.name === n); const p = __game.player; const g = r.avatar.group.position, q = p.root.position; p.st.camYaw = Math.atan2(q.x - g.x, q.z - g.z); p.st.camPitch = 0.2; }, 'ben_' + tag);
await A.page.waitForTimeout(1200);
await A.page.screenshot({ path: `${OUT}/ava_1_sees_ben.png` });
// chat both ways, plus an injection attempt
await A.page.keyboard.press('Enter'); await A.page.fill('#chat-in', 'hi ben, meet me at the arena'); await A.page.keyboard.press('Enter');
await A.page.waitForTimeout(900);
await A.page.fill('#chat-in', '<img src=x onerror=alert(1)>'); await A.page.keyboard.press('Enter');
await B.page.waitForTimeout(1200);
const logB = await B.page.evaluate(() => ({ text: document.getElementById('chat-log').textContent, imgs: document.querySelectorAll('#chat-log img').length, badge: document.getElementById('chat-badge').textContent }));
check('B receives A\'s chat', logB.text.includes('hi ben, meet me at the arena'));
check('HTML in chat stays text (no element, no script)', logB.text.includes('<img src=x onerror=alert(1)>') && logB.imgs === 0 && !B.errors.some(e => e.startsWith('DIALOG')));
check('unread badge on B', /\d/.test(logB.badge), logB.badge);
await B.page.click('#btn-chat'); await B.page.fill('#chat-in', 'on my way!'); await B.page.click('#chat-form button[type=submit]');
await A.page.waitForTimeout(1200);
check('A receives B\'s reply', (await A.page.textContent('#chat-log')).includes('on my way!'));
await A.page.screenshot({ path: `${OUT}/ava_2_chat.png` }); await B.page.screenshot({ path: `${OUT}/ben_2_chat.png` });
// B switches character mid-game; A should see the change
await B.page.evaluate(() => { document.getElementById('btn-world').click(); document.querySelector('#char-seg [data-c="fox"]').click(); });
await A.page.waitForTimeout(1000);
check('A sees B switch to the fox', await A.page.evaluate(n => [...__game.net.remotes.values()].some(r => r.name === n && r.char === 'fox'), 'ben_' + tag));
// B leaves; A's count drops
await B.page.close({ runBeforeUnload: true }); await B.ctx.close();
const leftAt = Date.now(); let left = false;
while (Date.now() - leftAt < 25000 && !(left = /^1 /.test(await A.page.textContent('#online')))) await A.page.waitForTimeout(250);
check('A sees B leave', left, `${((Date.now() - leftAt) / 1000).toFixed(1)} s`);
// reload A: saved session offers "Play online" as ava
await A.page.reload(); await A.page.waitForFunction(() => window.__game && !document.getElementById('mp-session').hidden, null, { timeout: 120000 });
check('session resumes after reload', (await A.page.textContent('#mp-name')) === 'ava_' + tag);
await A.page.click('#mp-continue'); await A.page.waitForFunction(() => window.__game.net.online, null, { timeout: 30000 });
check('rejoin with saved session', true);
check('no page errors', !A.errors.length && !B.errors.length, JSON.stringify([...A.errors, ...B.errors].slice(0, 5)));
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
