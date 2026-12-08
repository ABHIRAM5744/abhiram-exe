import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11','--enable-gpu','--force_high_performance_gpu','--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
page.setDefaultTimeout(180000);
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto('http://127.0.0.1:8791/'); await page.waitForFunction(() => window.__game);
await page.evaluate(() => document.getElementById('start').click()); await page.waitForTimeout(3000);
console.log(JSON.stringify(await page.evaluate(() => { const g=__game, ph=g.physics, out=[]; const H={x:470,z:590}; for (let b=-80;b<=220;b+=20){ const x=H.x+b*Math.SQRT1_2, z=H.z+b*Math.SQRT1_2; out.push([b, Math.round(x), Math.round(z), +(ph.groundAt?ph.groundAt(x,z,500):NaN).toFixed?.(1)]); } const z=g.zones.find(z=>z.name==='Harbour Town'); return {out, zone:[z.pos.x,z.pos.z,z.look.x,z.look.z], ga: String(ph.groundAt).slice(0,200)}; })));
await browser.close();
