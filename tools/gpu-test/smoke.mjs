// Boot check: load the game, collect console errors and the chosen quality tier, start solo, screenshot.
import { chromium } from 'playwright-core';
const URL = process.argv[2] || 'http://127.0.0.1:8791/';
const extra = process.argv[3] || '';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--force_high_performance_gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
const logs = [];
page.on('console', m => { if (['error', 'warning', 'info'].includes(m.type())) logs.push(m.type() + ': ' + m.text().slice(0, 300)); });
page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message + ' @ ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
const t0 = Date.now();
await page.goto(URL + extra);
const ok = await page.waitForFunction(() => window.__game || /Could not start/.test(document.getElementById('load-txt')?.textContent || ''), null, { timeout: 180000 }).then(() => true).catch(() => false);
const status = await page.evaluate(() => document.getElementById('load-txt')?.textContent);
console.log('loaded', ok, 'in', Date.now() - t0, 'ms; status:', status);
if (await page.evaluate(() => !!window.__game)) {
  await page.evaluate(() => document.getElementById('start').click());
  await page.waitForTimeout(5000);
  await page.screenshot({ path: 'smoke.png' });
  const info = await page.evaluate(() => ({ calls: __game.renderer.info.render.calls, tris: __game.renderer.info.render.triangles, geos: __game.renderer.info.memory.geometries, tex: __game.renderer.info.memory.textures, cars: __game.vehicles?.cars.length, luna: !!__game.luna }));
  console.log(JSON.stringify(info));
}
console.log(logs.filter(l => !/favicon/.test(l)).slice(0, 25).join('\n'));
await browser.close();
