import { open, devices } from './browser.mjs';
const D = import.meta.dirname + '/shots/'; const out = (k, v) => console.log(k + ': ' + JSON.stringify(v));
{ // iPhone rectangle by taps at several places, multitouch, hidden refusal
  const { defaultBrowserType, ...c } = devices['iPhone 14']; const s = await open({ query: '?empty', context: c }); const { page } = s; page.setDefaultTimeout(60000);
  const v = await page.evaluate(() => { const r = document.querySelector('#view').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }); out('view', v);
  for (const [a, b, gap] of [[[.35, .6], [.65, .5], 0], [[.35, .6], [.65, .5], 600], [[.3, .7], [.7, .72], 600], [[.2, .5], [.8, .62], 600]]) {
    await page.evaluate(() => { plumbline.commands.new(); return plumbline.idle(); }); await page.evaluate(() => { plumbline.setView('iso'); plumbline.setTool('rect'); });
    await page.touchscreen.tap(v[0] + v[2] * a[0], v[1] + v[3] * a[1]); const p0 = await page.evaluate(() => plumbline.tools.rect.p0?.toArray().map((x) => +x.toFixed(2)) ?? null); await page.waitForTimeout(gap);
    await page.touchscreen.tap(v[0] + v[2] * b[0], v[1] + v[3] * b[1]); await page.evaluate(() => plumbline.idle());
    out('tap rect ' + JSON.stringify([a, b, gap]), await page.evaluate((p0) => [p0, plumbline.stats().counts.faceCount, plumbline.tools.rect.p0?.toArray() ?? null, plumbline.camera(), document.querySelector('#status').textContent, getComputedStyle(document.querySelector('#status')).display], p0));
  }
  const cdp = await s.ctx.newCDPSession(page); const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const cam = () => page.evaluate(() => plumbline.camera()); const c0 = await cam(); const cx = v[0] + 150, cy = v[1] + 300;
  await T('touchStart', [[cx - 40, cy]]); await T('touchStart', [[cx - 40, cy], [cx + 40, cy]]); for (let i = 1; i <= 5; i++) await T('touchMove', [[cx - 40 + i * 8, cy], [cx + 40 + i * 8, cy]]); const c1 = await cam();
  for (let i = 1; i <= 5; i++) await T('touchMove', [[cx - i * 8, cy], [cx + 80 + i * 8, cy]]); const c2 = await cam(); await T('touchEnd', []);
  out('two-finger drag, then spread', [c0, c1, c2]); await s.close();
}
{ // RTL, colour vision, focus loss
  const s = await open({ query: '?sample' }); const { page } = s; page.setDefaultTimeout(60000);
  out('focus after panel rebuild', await page.evaluate(() => { document.querySelector('.orow').focus(); const a = document.activeElement.className; plumbline.commands['select-all'](); return [a, document.activeElement.tagName]; }));
  out('live regions', await page.evaluate(() => document.querySelectorAll('[aria-live],[role=status],[role=alert],[aria-pressed],[aria-label],[role]').length));
  await page.evaluate(() => { document.documentElement.dir = 'rtl'; }); await page.waitForTimeout(300); await page.screenshot({ path: D + 'rtl.png' });
  await page.evaluate(() => { document.documentElement.dir = 'ltr'; plumbline.commands.new(); return plumbline.idle(); });
  await page.evaluate(() => { plumbline.setView('iso'); plumbline.setTool('line'); });
  const o = await s.at([0, 0, 0]); await page.mouse.click(o.x, o.y); const x = await s.at([1.5, 0, 0]); await page.mouse.move(x.x, x.y, { steps: 5 }); await page.waitForTimeout(300);
  await page.screenshot({ path: D + 'axis-normal.png' }); const cdp = await s.ctx.newCDPSession(page);
  for (const t of ['deuteranopia', 'protanopia']) { await cdp.send('Emulation.setEmulatedVisionDeficiency', { type: t }); await page.waitForTimeout(200); await page.screenshot({ path: D + `axis-${t}.png` }); }
  await s.close();
}
