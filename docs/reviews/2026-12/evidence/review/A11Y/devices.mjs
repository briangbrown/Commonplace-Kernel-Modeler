import { open, devices } from './browser.mjs';
const D = import.meta.dirname + '/shots/';
const out = (k, v) => console.log(k + ': ' + JSON.stringify(v));
const FT = 0.3048;
{ // desktop: wheel, decimals, DPR, orbit cancels, offline
  const s = await open({ query: '?empty' }); const { page } = s; page.setDefaultTimeout(60000);
  const dist = () => page.evaluate(() => { const c = plumbline.camera().pos; return Math.hypot(...c); });
  await page.mouse.move(660, 420);
  const wheel = (o) => page.evaluate((o) => { const c = document.querySelector('canvas'), r = c.getBoundingClientRect(); c.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, ...o })); const p = plumbline.camera().pos; return p; }, o);
  await page.evaluate(() => plumbline.setView('iso'));
  const d0 = await wheel({ deltaY: 0 });
  out('deltaX only moves camera?', JSON.stringify(await wheel({ deltaX: 120 })) !== JSON.stringify(d0));
  const l = async (o) => { await page.evaluate(() => plumbline.setView('iso')); const a = await dist(); await wheel(o); return +((await dist()) / a).toFixed(4); };
  out('distance ratio: wheel +100', await l({ deltaY: 100 })); out('ctrl+wheel -10 (one pinch step)', await l({ deltaY: -10, ctrlKey: true })); out('ctrl+wheel -69', await l({ deltaY: -69, ctrlKey: true })); out('plain wheel -69', await l({ deltaY: -69 }));
  // decimals
  await page.selectOption('#units', 'm');
  for (const txt of ['2,4', '2,4;3,5', '2.4,3.5', '2.4;3.5']) {
    await page.evaluate(() => { plumbline.commands.new(); return plumbline.idle(); });
    await page.evaluate(() => { plumbline.setView('iso'); plumbline.setTool('rect'); });
    await page.mouse.click(600, 500); await page.mouse.move(760, 420, { steps: 4 });
    await page.keyboard.type(txt); const box = await page.textContent('#vcb'); await page.keyboard.press('Enter'); await page.evaluate(() => plumbline.idle());
    out('rectangle ' + txt, await page.evaluate(() => { const b = plumbline.doc.root.geo?.box; return { size: b && !b.isEmpty() ? b.getSize(new plumbline.THREE.Vector3()).toArray().map((v) => +v.toFixed(3)) : null, status: document.querySelector('#status').textContent }; }));
  }
  out('parseLength', await page.evaluate(() => Object.fromEntries(['2,4', '5ft 3in', '5’ 3”', '5′ 3″', '2.4 m', '1 200', '1,200', '3.5"', '１２'].map((t) => [t, plumbline.parseLength(t, 'm')]))));
  out('formatLength de?', await page.evaluate(() => [plumbline.formatLength(1234.5678, 'm'), plumbline.formatLength(1234.5678, 'mm')]));
  // orbit during a drawing
  await page.evaluate(() => { plumbline.setTool('rect'); }); await page.mouse.click(600, 500); await page.mouse.move(700, 450);
  const b0 = await page.evaluate(() => !!plumbline.tools.rect.p0); await page.keyboard.press('o'); await page.keyboard.press('r'); out('rect start point before / after O then R', [b0, await page.evaluate(() => !!plumbline.tools.rect.p0)]);
  // keyboard only modelling: Line with no pointer click
  await page.evaluate(() => plumbline.setTool('line')); await page.keyboard.type('0'); await page.keyboard.press('Enter'); out('line typed without a click', await page.textContent('#status'));
  // DPR
  const cdp = await s.ctx.newCDPSession(page);
  const bs = () => page.evaluate(() => { const c = document.querySelector('canvas'); return { dpr: devicePixelRatio, bitmap: [c.width, c.height], css: [c.clientWidth, c.clientHeight] }; });
  out('dpr1', await bs());
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 680, height: 430, deviceScaleFactor: 2, mobile: false }); await page.waitForTimeout(500);
  out('after 200% zoom', await bs());
  out('zoom200 visible', await page.evaluate(() => Object.fromEntries(['#side', '#status', '#hint', '#vcb', '#group-actions'].map((q) => [q, getComputedStyle(document.querySelector(q)).display !== 'none' && !!document.querySelector(q).offsetParent]))));
  out('toolbar overflow', await page.evaluate(() => { const t = document.querySelector('#top'), p = document.querySelector('#tools'); return { top: [t.clientWidth, t.scrollWidth], tools: [p.clientHeight, p.scrollHeight], hint: [document.querySelector('#hint').clientWidth, document.querySelector('#hint').scrollWidth] }; }));
  await page.screenshot({ path: D + 'zoom200.png' });
  await page.evaluate(() => plumbline.setTool('select')); const q = await page.evaluate(() => { plumbline.ops.makeGroup(); return document.querySelector('#status').textContent; }); out('refusal at 200% (text set but hidden)', q);
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  out('hint at 1360: client/scroll', await page.evaluate(() => { plumbline.setTool('push'); const h = document.querySelector('#hint'); return [h.clientWidth, h.scrollWidth, h.title]; }));
  // offline
  await s.ctx.setOffline(true); out('offline, still running', await page.evaluate(async () => { const t = await plumbline.exportText('step'); return [!!t || document.querySelector('#status').textContent, performance.getEntriesByType('resource').length]; }));
  await page.reload({ timeout: 8000 }).then(() => out('offline reload', 'ok'), (e) => out('offline reload', e.message.split('\n')[0]));
  out('errors', s.errors); await s.close();
}
for (const [name, d] of [['iphone', devices['iPhone 14']], ['ipad', devices['iPad Pro 11 landscape'] || devices['iPad Pro 11']]]) {
  const { defaultBrowserType, ...c } = d; const s = await open({ query: '?sample', context: c }); const { page } = s; page.setDefaultTimeout(60000);
  out(name, { vp: c.viewport, dsf: c.deviceScaleFactor });
  await page.screenshot({ path: D + name + '.png' });
  out(name + ' layout', await page.evaluate(() => { const v = document.querySelector('#view').getBoundingClientRect(), t = document.querySelector('#top'), p = document.querySelector('#tools'), cv = document.querySelector('canvas'); return { view: [v.width, v.height], top: [t.clientWidth, t.scrollWidth], tools: [p.clientHeight, p.scrollHeight], side: getComputedStyle(document.querySelector('#side')).display, status: getComputedStyle(document.querySelector('#status')).display, bitmap: [cv.width, cv.height], editable: document.querySelectorAll('#vcb input, [contenteditable], [inputmode]').length }; }));
  // draw a rectangle by tapping, then try to enter a size without a hardware keyboard
  await page.evaluate(() => { plumbline.commands.new(); return plumbline.idle(); }); await page.evaluate(() => { plumbline.setView('iso'); plumbline.setTool('rect'); });
  const v = await page.evaluate(() => { const r = document.querySelector('#view').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
  await page.touchscreen.tap(v[0] + v[2] * .35, v[1] + v[3] * .6); await page.touchscreen.tap(v[0] + v[2] * .65, v[1] + v[3] * .5); await page.evaluate(() => plumbline.idle());
  out(name + ' faces after two taps', await page.evaluate(() => plumbline.stats().counts.faceCount));
  await page.touchscreen.tap(...await page.evaluate(() => { const r = document.querySelector('#vcb').getBoundingClientRect(); return [r.left + 20, r.top + 8]; })); out(name + ' focus after tapping measurements box', await page.evaluate(() => document.activeElement.tagName));
  await s.close();
}
