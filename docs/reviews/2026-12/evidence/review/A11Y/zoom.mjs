import { open } from './browser.mjs'; const D = import.meta.dirname + '/shots/';
const s = await open({ query: '?sample', context: { viewport: { width: 680, height: 430 }, deviceScaleFactor: 2 } }); const { page } = s;
await page.evaluate(() => { plumbline.setTool('scale'); }); await page.waitForTimeout(400); await page.screenshot({ path: D + 'zoom200.png' });
// pen: barrel button and eraser end; pressing without moving; Space/Enter with a held key
await page.evaluate(() => { plumbline.setTool('rect'); });
console.log('pen eraser end (button 5) reaches the tool:', await page.evaluate(() => { const c = document.querySelector('canvas'), r = c.getBoundingClientRect(); c.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'pen', button: 5, buttons: 32, clientX: r.left + 100, clientY: r.top + 200 })); return !!plumbline.tools.rect.p0; }));
console.log('palm touch while the pen is down reaches the tool:', await page.evaluate(() => { const c = document.querySelector('canvas'), r = c.getBoundingClientRect(); const f = (t, id, x, y) => c.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: t, pointerId: id, button: 0, buttons: 1, clientX: r.left + x, clientY: r.top + y })); plumbline.setTool('line'); f('pen', 1, 100, 250); const a = plumbline.tools.line.from?.toArray(); f('touch', 2, 250, 260); return [a, plumbline.tools.line.from?.toArray()]; }));
await s.close();
