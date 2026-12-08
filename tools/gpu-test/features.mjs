// v12 feature check on the real GPU: day/night, playgrounds, characters, sign readability. Screenshots + errors.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const URL = process.argv[2] || 'http://127.0.0.1:8766/index.html';
const OUT = process.argv[3] || 'shots_features';
const W = +(process.argv[4] || 1366), H = +(process.argv[5] || 768);
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--force_high_performance_gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
page.setDefaultTimeout(120000);
const errors = [];
page.on('console', m => { if (m.type() === 'error' && !/favicon|theme\.mp3/.test(m.text())) errors.push(m.text()); if (m.type() === 'warning' && /character/.test(m.text())) errors.push('WARN ' + m.text()); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
await page.goto(URL);
await page.waitForFunction(() => window.__game, null, { timeout: 120000 }).catch(() => {});
const ok = await page.evaluate(() => !!window.__game);
if (!ok) { console.log('GAME DID NOT START', errors); await page.screenshot({ path: `${OUT}/00_fail.png` }); await browser.close(); process.exit(1); }
await page.waitForTimeout(2000);
await page.screenshot({ path: `${OUT}/00_title.png` });
const fps = () => page.evaluate(() => new Promise(r => { let n = 0; const t = performance.now(); (function f() { n++; if (performance.now() - t < 2000) requestAnimationFrame(f); else r(Math.round(n / 2)); })(); }));
const shot = async (name, wait = 2500) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${OUT}/${name}.png` }); const f = await fps(); console.log(name, 'fps', f); return f; };
// start (whatever the title screen offers: offline play if a lobby exists)
await page.evaluate(() => { const o = document.getElementById('play-offline'); if (o) o.click(); else document.getElementById('start').click(); });
await page.waitForTimeout(4000);
const res = {};
res.nightSpawn = await shot('01_night_spawn', 500);
const setTime = t => page.evaluate(t => document.querySelector(`#time-seg [data-t="${t}"]`).click(), t);
await setTime('day');
res.daySpawn = await shot('02_day_spawn', 3000);
const zone = i => page.evaluate(i => { document.getElementById('btn-world').click(); document.querySelectorAll('#zone-list .zone')[i].click(); }, i);
const zoneNames = await page.evaluate(() => [...document.querySelectorAll('#zone-list .zone b')].map(b => b.textContent));
console.log('zones', zoneNames);
for (let i = 0; i < zoneNames.length; i++) { await zone(i); res['zone_' + i] = await shot(`03_day_zone_${i}_${zoneNames[i].replace(/\W+/g, '_')}`, 3500); }
// arena: run into the ball
await zone(zoneNames.findIndex(n => /Arena/.test(n)));
await page.waitForTimeout(3000);
await page.keyboard.down('KeyW'); await page.keyboard.down('ShiftLeft'); await page.waitForTimeout(3500); await page.keyboard.up('ShiftLeft'); await page.keyboard.up('KeyW');
await shot('04_arena_after_run', 800);
// characters
const chars = await page.evaluate(() => __game.player.available.map(c => c.id));
console.log('characters', chars);
await zone(0); await page.waitForTimeout(3000);
for (const c of chars) {
  await page.evaluate(c => { const p = __game.player; p.setCharacter(c); p.st.camYaw = p.st.yaw + Math.PI * 0.85; p.st.dist = 3.6; }, c);
  await page.keyboard.down('KeyW'); await page.waitForTimeout(700); await page.keyboard.up('KeyW');
  await shot(`05_char_${c}`, 900);
}
await page.evaluate(() => { const p = __game.player; p.setCharacter('explorer'); p.st.dist = 4.6; });
// night + sign close-up at level 3
await setTime('storm');
await page.evaluate(() => { document.getElementById('zones').classList.add('hidden'); document.querySelectorAll('#levelbar button')[3].click(); });
await page.waitForTimeout(7000);
await page.evaluate(() => { document.getElementById('card-x').click(); const p = __game.player; p.st.camYaw = p.st.yaw; p.st.camPitch = 0.12; p.st.dist = 3.2; });
await shot('06_night_sign_level3', 1500);
await page.evaluate(() => { const p = __game.player; p.st.camYaw = p.st.yaw + Math.PI; p.st.camPitch = 0.05; p.st.dist = 7; });
await shot('07_night_sign_front', 1500);
fs.writeFileSync(`${OUT}/features.json`, JSON.stringify({ res, zoneNames, chars, errors }, null, 2));
console.log('errors', JSON.stringify(errors.slice(0, 12)));
await browser.close();
