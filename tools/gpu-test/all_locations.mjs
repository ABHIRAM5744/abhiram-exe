// Checkpoint 4: fast-travel to every level (HQ + 12 projects) on the real GPU, record which card opened and its
// action links, take a screenshot at each, then HEAD-check every unique external link from Node.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const URL = process.argv[2] || 'http://127.0.0.1:8766/index.html';
const OUT = process.argv[3] || 'shots_locations';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--force_high_performance_gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
const page = await ctx.newPage(); page.setDefaultTimeout(120000);
const notFound = [], errors = [];
page.on('response', r => { if (r.status() >= 400) notFound.push(r.status() + ' ' + r.url()); });
page.on('pageerror', e => errors.push(e.message));
await page.goto(URL);
await page.waitForFunction(() => window.__game);
await page.waitForTimeout(2000);
await page.evaluate(() => document.getElementById('start').click());
await page.waitForTimeout(3500);
const n = await page.evaluate(() => document.querySelectorAll('#levelbar button').length);
const rows = [];
for (let i = 0; i < n; i++) {
  await page.evaluate(k => { document.getElementById('card-x')?.click(); document.getElementById('inv-x')?.click(); document.querySelectorAll('#levelbar button')[k].click(); }, i);
  await page.waitForTimeout(7000);
  const r = await page.evaluate(() => {
    const card = !document.getElementById('card').classList.contains('hidden'), inv = !document.getElementById('inv').classList.contains('hidden');
    const root = card ? '#card' : '#inv';
    return { card, inv, name: card ? document.getElementById('c-name').textContent : document.getElementById('p-name').textContent,
      level: document.getElementById('c-level').textContent, links: [...document.querySelectorAll(root + ' a')].map(a => a.href) };
  });
  r.button = await page.evaluate(k => document.querySelectorAll('#levelbar button')[k].title, i);
  await page.screenshot({ path: `${OUT}/loc_${String(i).padStart(2, '0')}.png` });
  rows.push(r); console.log(i, r.button, '->', r.name, r.card || r.inv ? 'OPEN' : 'NOT OPEN', r.links.length, 'links');
}
await browser.close();
const uniq = [...new Set(rows.flatMap(r => r.links))].filter(u => u.startsWith('http'));
const linkStatus = [];
for (const u of uniq) {
  try { const res = await fetch(u, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(45000), headers: { 'User-Agent': 'Mozilla/5.0' } }); linkStatus.push({ url: u, status: res.status }); }
  catch (e) { linkStatus.push({ url: u, status: 'ERR ' + e.message }); }
  console.log(linkStatus.at(-1));
}
fs.writeFileSync(`${OUT}/locations.json`, JSON.stringify({ rows, linkStatus, notFound, errors }, null, 2));
console.log('404s:', notFound); console.log('errors:', errors);
