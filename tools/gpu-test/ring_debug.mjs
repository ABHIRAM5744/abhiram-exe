import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--force_high_performance_gpu', '--ignore-gpu-blocklist'] });
const page = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
await page.goto(process.argv[2]); await page.waitForFunction(() => window.__game, null, { timeout: 120000 }); await page.waitForTimeout(3000);
await page.evaluate(() => { document.getElementById('title').style.display = 'none'; });
await page.screenshot({ path: 'dbg_0_all.png' });
const steps = [
  ['1_noEffekseer', "window.effekseer = null; __game.__noEfx = true"],
  ['2_noCones', "__game.scene.traverse(o=>{ if(o.isMesh && !o.isInstancedMesh && o.geometry.type==='CylinderGeometry') o.visible=false })"],
  ['3_noPlanes', "__game.scene.traverse(o=>{ if(o.isMesh && !o.isInstancedMesh && o.geometry.type==='PlaneGeometry') o.visible=false })"],
  ['4_noInstancedPlanes', "__game.scene.traverse(o=>{ if(o.isInstancedMesh && o.geometry.type==='PlaneGeometry') o.visible=false })"],
  ['5_noRingMeshes', "__game.scene.traverse(o=>{ if(o.isMesh && o.geometry.type==='RingGeometry') o.visible=false })"],
];
for (const [n, code] of steps) { await page.evaluate(code); await page.waitForTimeout(1500); await page.screenshot({ path: `dbg_${n}.png` }); }
await b.close(); console.log('done');
