// Real-GPU test on the user's laptop: Chrome (D3D11/ANGLE) at 4 resolutions, fps + console errors + screenshots.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const URL = process.argv[2] || 'http://localhost:8765/index.html';
const OUT = process.argv[3] || 'shots';
const only = process.argv[4];
fs.mkdirSync(OUT, { recursive: true });
const sizes = [['desktop_1920x1080', 1920, 1080, false], ['laptop_1366x768', 1366, 768, false], ['mobile_390x844', 390, 844, true], ['mobile_430x932', 430, 932, true]].filter(s => !only || s[0].startsWith(only));
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--force_high_performance_gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--autoplay-policy=no-user-gesture-required'] });
const report = [];
for (const [name, w, h, mob] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob, deviceScaleFactor: mob ? 2 : 1 });
  const page = await ctx.newPage(); page.setDefaultTimeout(120000);
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/favicon|theme\.mp3|api\.github/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
  const t0 = Date.now();
  await page.goto(URL);
  await page.waitForFunction(() => window.__game, null, { timeout: 120000 });
  const loadMs = Date.now() - t0;
  const gpu = await page.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'); const d = gl.getExtension('WEBGL_debug_renderer_info'); return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'unknown'; });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/${name}_1_title.png` });
  await page.evaluate(() => document.getElementById('start').click());
  await page.waitForTimeout(4500);
  const fps = () => page.evaluate(() => new Promise(r => { let n = 0; const t = performance.now(); (function f() { n++; if (performance.now() - t < 3000) requestAnimationFrame(f); else r(Math.round(n / 3)); })(); }));
  const fpsStart = await fps();
  await page.screenshot({ path: `${OUT}/${name}_2_city.png` });
  // walk + run forward
  if (!mob) { await page.keyboard.down('KeyW'); await page.keyboard.down('ShiftLeft'); await page.waitForTimeout(2500); await page.keyboard.up('ShiftLeft'); await page.keyboard.up('KeyW'); }
  else await page.evaluate(() => { const p = __game.player; p.walkTo(p.root.position.clone().add({ x: 0, y: 0, z: -10 }), () => {}); });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/${name}_3_walk.png` });
  // fast travel to NeuroQueue (level 1) and open its terminal
  await page.evaluate(() => document.querySelectorAll('#levelbar button')[1].click());
  await page.waitForTimeout(6500);
  const cardOpen = await page.evaluate(() => !document.getElementById('card').classList.contains('hidden') && document.getElementById('c-name').textContent);
  await page.screenshot({ path: `${OUT}/${name}_4_project.png` });
  const fpsCity = await fps();
  // GitHub explorer + map
  await page.evaluate(() => { document.getElementById('card-x').click(); document.getElementById('btn-gh').click(); });
  await page.waitForTimeout(1500); await page.screenshot({ path: `${OUT}/${name}_5_github.png` });
  const repos = await page.evaluate(() => document.querySelectorAll('#gh-list .repo').length);
  await page.evaluate(() => { document.querySelector('#gh [data-close]').click(); document.getElementById('btn-map').click(); });
  await page.waitForTimeout(1500); await page.screenshot({ path: `${OUT}/${name}_6_map.png` });
  await page.evaluate(() => document.querySelector('#map [data-close]').click());
  // observatory + profile
  await page.evaluate(() => { const g = __game; g.travel(g.world.interact.find(i => i.data.id === 'identity'), true); });
  await page.waitForTimeout(8000); await page.screenshot({ path: `${OUT}/${name}_7_observatory.png` });
  const profileOpen = await page.evaluate(() => !document.getElementById('inv').classList.contains('hidden'));
  const links = await page.evaluate(() => [...document.querySelectorAll('#p-links a')].map(a => a.href));
  const q = await page.evaluate(() => ({ dpr: __game.renderer.getPixelRatio(), calls: __game.renderer.info.render.calls, tris: __game.renderer.info.render.triangles, geos: __game.renderer.info.memory.geometries, tex: __game.renderer.info.memory.textures, quality: window.__quality || null }));
  report.push({ name, gpu, loadMs, fpsStart, fpsCity, cardOpen, repos, profileOpen, links, ...q, errors: errors.slice(0, 8) });
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
