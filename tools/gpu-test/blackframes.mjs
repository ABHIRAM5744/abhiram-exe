// Black-frame hunter: after every rendered frame, read 9 pixels from the real GPU canvas. Log any frame where all of
// them are near-black, plus what the game was doing (tour stop, travel, lightning, effects). Runs the auto tour,
// fast travel between far locations and free running for ~2.5 minutes.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const URL = process.argv[2] || 'http://127.0.0.1:8766/index.html';
const OUT = process.argv[3] || 'shots_black';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--force_high_performance_gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
page.setDefaultTimeout(120000);
const logs = [];
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ' ' + m.text()); });
page.on('pageerror', e => logs.push('PAGEERROR ' + e.message));
await page.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window); window.__black = []; window.__frames = 0; window.__dark = []; window.__phase = 'load';
  const px = new Uint8Array(4);
  window.requestAnimationFrame = cb => raf(t => {
    cb(t);
    const g = window.__game; if (!g || !g.renderer) return;
    const gl = g.renderer.getContext(), c = gl.canvas; window.__frames++;
    if (window.__frames % 2) return; // every 2nd frame is enough and keeps the sync cost down
    let max = 0, sum = 0;
    for (const [fx, fy] of [[.2, .2], [.5, .2], [.8, .2], [.2, .5], [.5, .5], [.8, .5], [.2, .8], [.5, .8], [.8, .8]]) {
      gl.readPixels(Math.floor(c.width * fx), Math.floor(c.height * fy), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const l = px[0] * .3 + px[1] * .59 + px[2] * .11; max = Math.max(max, l); sum += l;
    }
    const rec = { f: window.__frames, t: +(performance.now() / 1000).toFixed(2), max: Math.round(max), avg: Math.round(sum / 9), phase: window.__phase };
    window.__dark.push(rec.avg); if (window.__dark.length > 4000) window.__dark.shift();
    if (max < 6 && window.__phase !== 'load') window.__black.push(rec);
  });
});
await page.goto(URL);
await page.waitForFunction(() => window.__game);
await page.waitForTimeout(2500);
await page.evaluate(() => { window.__phase = 'title'; });
await page.waitForTimeout(3000);
await page.evaluate(() => { window.__phase = 'start'; document.getElementById('start').click(); });
await page.waitForTimeout(4000);
// free run with camera turning
await page.evaluate(() => { window.__phase = 'run'; });
await page.keyboard.down('KeyW'); await page.keyboard.down('ShiftLeft');
for (let i = 0; i < 12; i++) { await page.mouse.move(683 + (i % 2 ? 300 : -300), 384); await page.waitForTimeout(400); }
await page.keyboard.up('ShiftLeft'); await page.keyboard.up('KeyW');
// fast travel ping-pong across the whole map
const n = await page.evaluate(() => document.querySelectorAll('#levelbar button').length);
for (const k of [12, 1, 7, 3, 10, 0, 6]) {
  if (k >= n) continue;
  await page.evaluate(k => { window.__phase = 'travel→' + k; document.getElementById('card-x')?.click(); document.getElementById('inv-x')?.click(); document.querySelectorAll('#levelbar button')[k].click(); }, k);
  await page.waitForTimeout(4500);
}
// observatory / profile
await page.evaluate(() => { window.__phase = 'observatory'; const g = __game; g.travel(g.world.interact.find(i => i.data.id === 'identity'), true); });
await page.waitForTimeout(8000);
// auto tour for a while
await page.evaluate(() => { window.__phase = 'tour'; document.getElementById('inv-x')?.click(); document.getElementById('btn-tour').click(); });
await page.waitForTimeout(60000);
const res = await page.evaluate(() => ({ frames: window.__frames, black: window.__black, darkHist: (() => { const h = {}; for (const a of window.__dark) { const b = a < 6 ? '<6' : a < 15 ? '6-15' : a < 30 ? '15-30' : '30+'; h[b] = (h[b] || 0) + 1; } return h; })() }));
// group consecutive black frames into events
const ev = []; for (const b of res.black) { const last = ev[ev.length - 1]; if (last && b.f - last.endF <= 4) { last.endF = b.f; last.n++; } else ev.push({ startF: b.f, endF: b.f, n: 1, t: b.t, phase: b.phase }); }
fs.writeFileSync(`${OUT}/black.json`, JSON.stringify({ frames: res.frames, events: ev, darkHist: res.darkHist, logs: logs.slice(0, 40) }, null, 2));
console.log('frames', res.frames, 'blackFrames', res.black.length, 'events', ev.length);
console.log(JSON.stringify(ev.slice(0, 30)));
console.log('hist', JSON.stringify(res.darkHist));
console.log('logs', JSON.stringify(logs.slice(0, 15)));
await browser.close();
