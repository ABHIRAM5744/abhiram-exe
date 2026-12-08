// Close-up shots of the parked cars (day + night) and traffic, plus fps and errors. node car_shots.mjs [url] [out]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const URL = process.argv[2] || 'http://127.0.0.1:8791/', OUT = process.argv[3] || 'shots_cars';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--force_high_performance_gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage(); page.setDefaultTimeout(180000);
const errors = []; page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); }); page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
await page.goto(URL + (process.argv[4] || '')); await page.waitForFunction(() => window.__game);
await page.evaluate(() => document.getElementById('start').click()); await page.waitForTimeout(3000);
await page.addStyleTag({ content: '.hud-top,.hud-br,.hud-bl,#toast,.toast,#prompt{opacity:0!important}' });
const fps = () => page.evaluate(() => new Promise(r => { let n = 0; const t = performance.now(); (function f() { n++; if (performance.now() - t < 2000) requestAnimationFrame(f); else r(Math.round(n / 2)); })(); }));
const res = { tier: await page.evaluate(() => __game.quality.tier) };
for (const time of ['day', 'night']) {
  await page.evaluate(t => document.querySelector(`#time-seg [data-t="${t}"]`).click(), time);
  for (const k of [0, 1, 2]) {
    await page.evaluate(k => { const g = __game, c = g.vehicles.cars[k]; const a = c.yaw + 0.75; g.player.teleport(c.x + Math.sin(a) * 5.5, c.z + Math.cos(a) * 5.5); const s = g.player.st; s.camYaw = a + 0.35; s.camPitch = 0.12; s.dist = 3.2; }, k);
    await page.waitForTimeout(1800);
    await page.screenshot({ path: `${OUT}/${time}_car${k}.png` });
  }
}
await page.evaluate(() => document.querySelector('#time-seg [data-t="day"]').click());
await page.evaluate(() => { const g = __game, l = g.luna.pos; g.player.teleport(l.x + 1.6, l.z + 0.8); const s = g.player.st; s.camYaw = Math.atan2(1.6, 0.8) + 0.6; s.camPitch = 0.15; s.dist = 2.4; });
await page.waitForTimeout(1500); await page.screenshot({ path: `${OUT}/luna.png` });
await page.evaluate(() => { const g = __game, r = g.vehicles.cars[0]; g.player.teleport(300, -150); g.player.st.camYaw = 2.2; g.player.st.dist = 8; g.player.st.camPitch = 0.25; }); await page.waitForTimeout(2500); await page.screenshot({ path: `${OUT}/highway.png` });
res.ao = await page.evaluate(() => !!(__game.post.ao && __game.post.ao.enabled));
await page.evaluate(() => { const g = __game; g.player.teleport(0, 70); g.player.st.camYaw = Math.PI; g.player.st.dist = 6; }); await page.waitForTimeout(1500);
res.plazaFps = await fps(); await page.screenshot({ path: `${OUT}/traffic.png` });
res.errors = errors; console.log(JSON.stringify(res)); await browser.close();
