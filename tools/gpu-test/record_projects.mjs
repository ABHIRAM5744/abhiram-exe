// Records every pavilion (PLAYER 1 HQ + 12 projects) with its card open, then the GitHub repos panel, from the live app.
// Portrait 720x1280. Writes reel/raw_projects.webm and reel/marks_projects.json.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const URL = process.argv[2] || 'https://abhiram.embarko.app/';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--force_high_performance_gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 720, height: 1280 }, recordVideo: { dir: 'reel/tmp2', size: { width: 720, height: 1280 } } });
const page = await ctx.newPage(); page.setDefaultTimeout(180000);
const T0 = Date.now(); const marks = []; const w = ms => page.waitForTimeout(ms);
await page.goto(URL + '?hq&v=131');
await page.waitForFunction(() => window.__game);
await w(2000);
await page.evaluate(() => document.getElementById('start').click());
await page.addStyleTag({ content: '.hud-top,.hud-br,.hud-bl,#toast,.toast,#prompt{opacity:0!important}' });
await page.evaluate(() => document.querySelector('#time-seg [data-t="night"]').click());
await w(2500);
const n = await page.evaluate(() => document.querySelectorAll('#levelbar button').length);
for (let i = 0; i < n; i++) {
  const name = await page.evaluate(i => document.querySelectorAll('#levelbar button')[i].title, i);
  await page.evaluate(i => document.querySelectorAll('#levelbar button')[i].click(), i);
  await w(260);
  // camera high and a little to the side so the sign and hologram are not hidden behind the character
  await page.evaluate(() => { const s = __game.player.st; s.camPitch = -0.06; s.dist = 9; s.camYaw += 0.2; });
  const t = (Date.now() - T0) / 1000;
  await page.waitForFunction(() => !document.getElementById('card').classList.contains('hidden'), null, { timeout: 15000 }).catch(() => {});
  const open = (Date.now() - T0) / 1000;
  await w(3800);
  marks.push({ i, name, t, open, close: (Date.now() - T0) / 1000 });
  console.log(i, name, t.toFixed(1), open.toFixed(1));
  await page.evaluate(() => __game.ui.close()); await w(150);
}
// GitHub repos panel, scrolled slowly
await page.evaluate(() => document.getElementById('btn-gh').click());
await w(2500); const rt = (Date.now() - T0) / 1000;
await page.evaluate(async () => { const p = document.getElementById('gh'); const el = [p, ...p.querySelectorAll('*')].find(e => e.scrollHeight > e.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(e).overflowY)); if (el) for (let k = 0; k < 160; k++) { el.scrollTop += 6; await new Promise(r => setTimeout(r, 30)); } });
await w(800);
marks.push({ i: 'repos', t: rt, close: (Date.now() - T0) / 1000 });
await ctx.close();
const v = fs.readdirSync('reel/tmp2').filter(f => f.endsWith('.webm')).map(f => 'reel/tmp2/' + f).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
fs.copyFileSync(v, 'reel/raw_projects.webm'); fs.writeFileSync('reel/marks_projects.json', JSON.stringify(marks, null, 1));
await browser.close();
