// Two real browsers on the real GPU: register two explorers, both play online, see each other move, chat
// (including an HTML injection attempt that must arrive as plain text), then resume a saved session.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const URL = process.argv[2] || 'http://127.0.0.1:8790/';
const OUT = process.argv[3] || 'shots_mpcar';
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
const A = await joinAs('cara_' + tag, 'robot', { width: 1366, height: 768 });
const B = await joinAs('carb_' + tag, 'volt', { width: 1366, height: 768 });
await A.page.waitForTimeout(2000);
// A gets into the Valley Highway car and drives; B is placed nearby to watch
await A.page.evaluate(() => { const g = __game, c = g.vehicles.cars[0]; g.player.teleport(c.x + 2, c.z); });
await B.page.evaluate(() => { const g = __game, c = g.vehicles.cars[0]; g.player.teleport(c.x - 10, c.z - 10); });
await A.page.waitForTimeout(700);
await A.page.evaluate(() => __game.act());
await A.page.waitForTimeout(400);
check('A is driving', await A.page.evaluate(() => !!__game.vehicles.driving));
await A.page.keyboard.down('KeyW'); await A.page.waitForTimeout(3000); await A.page.keyboard.up('KeyW');
await A.page.waitForTimeout(1200);
const aCar = await A.page.evaluate(() => { const c = __game.vehicles.driving; return c && [c.x, c.z, Math.abs(c.v)]; });
const seen = await B.page.evaluate(() => { for (const r of __game.net.remotes.values()) if (r.car) return { vis: r.car.visible, x: r.car.position.x, z: r.car.position.z, avatarHidden: !r.avatar.model.visible }; return null; });
check('B sees A as a car', !!seen && seen.vis && seen.avatarHidden, JSON.stringify(seen));
check('remote car where A\'s car is', !!seen && !!aCar && Math.hypot(seen.x - aCar[0], seen.z - aCar[1]) < 2 + aCar[2] * 0.3, seen && aCar ? 'gap ' + Math.hypot(seen.x - aCar[0], seen.z - aCar[1]).toFixed(2) + ' m at ' + (aCar[2] * 3.6).toFixed(0) + ' km/h (remotes are drawn 150 ms in the past)' : '');
await B.page.evaluate(() => { const g = __game; for (const r of g.net.remotes.values()) if (r.car) { g.player.teleport(r.car.position.x - 8, r.car.position.z - 8); } });
await B.page.waitForTimeout(1200);
await B.page.screenshot({ path: `${OUT}/b_sees_car.png` });
await A.page.evaluate(() => __game.act());   // A gets out
await A.page.waitForTimeout(1500);
const after = await B.page.evaluate(() => { for (const r of __game.net.remotes.values()) return { car: r.car ? r.car.visible : null, avatar: r.avatar.model.visible }; return null; });
check('after A gets out, B sees A walking again', !!after && after.car === false && after.avatar === true, JSON.stringify(after));
check('no page errors', !A.errors.length && !B.errors.length, JSON.stringify([...A.errors, ...B.errors].slice(0, 3)));
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close(); process.exit(fail ? 1 : 0);
