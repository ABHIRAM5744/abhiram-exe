// Where does an in-city frame go? CPU ms inside rAF callbacks, draw calls / triangles per frame (all passes),
// and fps with variants toggled (half resolution, no shadows, no post) to separate CPU-bound from GPU-bound.
import { chromium } from 'playwright-core';
const URL = process.argv[2] || 'http://127.0.0.1:8766/index.html';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--force_high_performance_gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
page.setDefaultTimeout(120000);
await page.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window); window.__cpu = [];
  window.requestAnimationFrame = cb => raf(t => { const s = performance.now(); cb(t); window.__cpu.push(performance.now() - s); if (window.__cpu.length > 400) window.__cpu.shift(); });
});
await page.goto(URL);
await page.waitForFunction(() => window.__game);
await page.waitForTimeout(2000);
await page.evaluate(() => document.getElementById('start').click());
await page.waitForTimeout(3000);
await page.evaluate(() => document.querySelectorAll('#levelbar button')[1].click());
await page.waitForTimeout(8000);
await page.evaluate(() => document.getElementById('card-x').click());
const sample = label => page.evaluate(lbl => new Promise(r => {
  const g = __game, R = g.renderer; R.info.autoReset = false; let n = 0, calls = 0, tris = 0; window.__cpu.length = 0; const t0 = performance.now();
  (function f() { calls += R.info.render.calls; tris += R.info.render.triangles; R.info.reset(); n++;
    if (performance.now() - t0 < 3000) requestAnimationFrame(f);
    else { R.info.autoReset = true; const c = window.__cpu.slice().sort((a, b) => a - b); r({ lbl, fps: Math.round(n / 3), callsPerFrame: Math.round(calls / n), trisPerFrame: Math.round(tris / n), cpuMedianMs: +c[c.length >> 1].toFixed(2), cpuP90Ms: +c[Math.floor(c.length * .9)].toFixed(2) }); } })();
}), label);
const out = [];
out.push(await sample('baseline'));
await page.waitForTimeout(1500); out.push(await sample('baseline again'));
out.push(await page.evaluate(() => { const g = __game; return { lights: g.scene.children.filter(o => o.isLight).length, pointLights: (() => { let k = 0; g.scene.traverse(o => { if (o.isPointLight || o.isSpotLight) k++; }); return k; })(), shadowCasters: (() => { let k = 0; g.scene.traverse(o => { if (o.isLight && o.castShadow) k++; }); return k; })(), meshes: (() => { let k = 0; g.scene.traverse(o => { if (o.isMesh) k++; }); return k; })(), programs: g.renderer.info.programs.length, dpr: g.renderer.getPixelRatio() }; }));
await page.evaluate(() => { const g = __game; window.__dpr0 = g.renderer.getPixelRatio(); g.renderer.setPixelRatio(window.__dpr0 * 0.5); g.post.resize(innerWidth, innerHeight, window.__dpr0 * 0.5); });
await page.waitForTimeout(800); out.push(await sample('half resolution'));
await page.evaluate(() => { const g = __game; g.renderer.setPixelRatio(window.__dpr0); g.post.resize(innerWidth, innerHeight, window.__dpr0); g.renderer.shadowMap.autoUpdate = false; });
await page.waitForTimeout(800); out.push(await sample('shadow map frozen'));
await page.evaluate(() => { __game.renderer.shadowMap.autoUpdate = true; });
const breakdown = await page.evaluate(() => {
  const g = __game, rows = [];
  g.scene.traverse(o => { if (!(o.isMesh || o.isPoints || o.isLine) || !o.visible) return; let vis = true; let p = o; while (p) { if (!p.visible) { vis = false; break; } p = p.parent; } if (!vis) return;
    const geo = o.geometry; const idx = geo.index ? geo.index.count : (geo.attributes.position ? geo.attributes.position.count : 0); const inst = o.isInstancedMesh ? o.count : (geo.isInstancedBufferGeometry ? (geo.instanceCount === Infinity ? 1 : geo.instanceCount) : 1);
    rows.push({ name: (o.name || o.material?.type || o.type) + (o.isInstancedMesh ? ' [inst]' : ''), tris: Math.round(idx / 3 * inst), inst, shadow: o.castShadow, cull: o.frustumCulled }); });
  rows.sort((a, b) => b.tris - a.tris); const total = rows.reduce((a, r) => a + r.tris, 0);
  return { total, shadowTotal: rows.filter(r => r.shadow).reduce((a, r) => a + r.tris, 0), top: rows.slice(0, 25) };
});
console.log(JSON.stringify(out, null, 1)); console.log(JSON.stringify(breakdown, null, 1));
await browser.close();
