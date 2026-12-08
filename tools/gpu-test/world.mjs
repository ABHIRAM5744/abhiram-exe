// v13 open-world check on the real GPU: boot timings, every zone by day (screenshot + fps), the world map,
// driving a car (speed reached, distance covered), petting Luna, and draw calls / triangles / GPU memory counts.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const URL = process.argv[2] || 'http://127.0.0.1:8791/';
const OUT = process.argv[3] || 'shots_world';
const Q = process.argv[4] || '';                 // e.g. "?low" or "?mid"
const W = +(process.argv[5] || 1366), H = +(process.argv[6] || 768);
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--force_high_performance_gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
page.setDefaultTimeout(180000);
const errors = [];
page.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push(m.text().slice(0, 200)); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
const t0 = Date.now();
await page.goto(URL + Q);
await page.waitForFunction(() => window.__game);
const loadMs = Date.now() - t0;
const boot = await page.evaluate(() => window.__boot);
const tier = await page.evaluate(() => __game.quality.tier);
await page.evaluate(() => document.getElementById('start').click());
await page.waitForTimeout(4000);
const fps = () => page.evaluate(() => new Promise(r => { let n = 0; const t = performance.now(); (function f() { n++; if (performance.now() - t < 2500) requestAnimationFrame(f); else r(Math.round(n / 2.5)); })(); }));
const stats = () => page.evaluate(() => { const R = __game.renderer; R.info.autoReset = false; R.info.reset(); return new Promise(res => requestAnimationFrame(() => requestAnimationFrame(() => { const i = R.info; const o = { calls: i.render.calls, tris: i.render.triangles, geos: i.memory.geometries, tex: i.memory.textures }; R.info.autoReset = true; res(o); }))); });
const res = { tier, loadMs, boot, zones: {} };
await page.evaluate(() => document.querySelector('#time-seg [data-t="day"]').click());
const zones = await page.evaluate(() => __game.zones.map(z => z.name));
const ONLY = process.env.ONLY;
for (let i = 0; i < zones.length; i++) {
  if (ONLY && !zones[i].includes(ONLY)) continue;
  await page.evaluate(i => { const g = __game; g.travelTo(g.zones[i]); }, i);
  await page.waitForTimeout(4500);
  const f = await fps(), s = await stats();
  await page.screenshot({ path: `${OUT}/zone_${i}_${zones[i].replace(/\W+/g, '_')}.png` });
  res.zones[zones[i]] = { fps: f, ...s };
  console.log(zones[i], f, 'fps', JSON.stringify(s));
}
// world map
await page.evaluate(() => { document.getElementById('btn-map').click(); });
if (process.env.ONLY) { console.log(JSON.stringify(res.zones)); await browser.close(); process.exit(0); }
await page.waitForTimeout(1500);
await page.screenshot({ path: `${OUT}/map_world.png` });
await page.evaluate(() => __game.ui.close());
// drive: plaza car, full throttle for 5 s
await page.evaluate(() => __game.travelTo(__game.zones[0]));
await page.waitForTimeout(3000);
await page.evaluate(() => { const g = __game, c = g.vehicles.cars[0]; g.player.teleport(c.x + 2, c.z); });
await page.waitForTimeout(600);
await page.evaluate(() => __game.act());
await page.waitForTimeout(500);
const start = await page.evaluate(() => { const c = __game.vehicles.driving; return c ? [c.x, c.z] : null; });
await page.keyboard.down('KeyW'); await page.waitForTimeout(5000);
await page.screenshot({ path: `${OUT}/drive_city.png` });
const drive = await page.evaluate(() => { const c = __game.vehicles.driving; return c ? { kmh: Math.round(Math.abs(c.v) * 3.6), x: c.x, z: c.z } : null; });
await page.keyboard.up('KeyW');
res.drive = drive && start ? { kmh: drive.kmh, metres: Math.round(Math.hypot(drive.x - start[0], drive.z - start[1])), driveFps: await fps() } : 'could not enter car';
console.log('drive', JSON.stringify(res.drive));
// highway: put the car on the Valley Highway and drive
await page.evaluate(() => { const c = __game.vehicles.driving; if (!c) return; c.x = 300; c.z = -160; c.yaw = Math.atan2(1, 0.15); c.v = 25; });
await page.keyboard.down('KeyW'); await page.waitForTimeout(4000);
await page.screenshot({ path: `${OUT}/drive_highway.png` });
await page.keyboard.up('KeyW');
res.highway = await page.evaluate(() => { const c = __game.vehicles.driving; return c && { kmh: Math.round(Math.abs(c.v) * 3.6), x: Math.round(c.x), z: Math.round(c.z) }; });
await page.evaluate(() => __game.act());   // get out
// Luna
await page.evaluate(() => __game.travelTo(__game.zones[0]));
await page.waitForTimeout(3500);
await page.evaluate(() => { const g = __game, l = g.luna.pos; g.player.teleport(l.x + 1.4, l.z + 0.6); g.player.st.camYaw = Math.atan2(1.4, 0.6) + 0.4; g.player.st.dist = 3.4; });
await page.waitForTimeout(500);
await page.evaluate(() => __game.act());
await page.waitForTimeout(700);
await page.screenshot({ path: `${OUT}/luna_pet.png` });
res.luna = await page.evaluate(() => __game.luna.state);
res.errors = errors.slice(0, 10);
fs.writeFileSync(`${OUT}/world.json`, JSON.stringify(res, null, 2));
console.log(JSON.stringify({ tier: res.tier, loadMs, boot, luna: res.luna, highway: res.highway, errors: res.errors }));
await browser.close();
