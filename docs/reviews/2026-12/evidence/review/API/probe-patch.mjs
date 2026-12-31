// Does a built-in tool go through a function swapped onto window.plumbline.ops?   node probe-patch.mjs
import fs from 'node:fs';
import { open } from './browser.mjs';
const out = {};
const { page, close, at, errors } = await open({ query: '?empty' });
await page.evaluate(() => {
    window.__patched = 0;
    const orig = plumbline.ops.rectangle;
    plumbline.ops.rectangle = function (...a) { window.__patched++; return orig.apply(this, a); };
});
await page.keyboard.press('r');
const p0 = await at([1, 1, 0]), p1 = await at([3, 2.5, 0]);
out.screen = { p0, p1, view: await page.evaluate(() => { const b = document.querySelector('#view').getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; }) };
await page.mouse.move(p0.x, p0.y, { steps: 2 });
await page.mouse.click(p0.x, p0.y);
out.afterFirstClick = await page.evaluate(() => ({ tool: plumbline.state.tool, p0: plumbline.tools.rect.p0 && plumbline.tools.rect.p0.toArray().map((v) => +v.toFixed(3)) }));
await page.mouse.move(p1.x, p1.y, { steps: 4 });
out.afterMove = await page.evaluate(() => ({ a: +plumbline.tools.rect.a.toFixed(3), b: +plumbline.tools.rect.b.toFixed(3) }));
await page.mouse.click(p1.x, p1.y);
await page.evaluate(() => plumbline.idle());
out.afterSecondClick = await page.evaluate(() => ({ callsThroughPatch: window.__patched, faces: plumbline.stats().counts.faceCount, undo: plumbline.history.undo.map((t) => t.label), status: document.querySelector('#status').textContent }));

// eval and new Function, called from a timer so that the call is the page's own and not the debugger's.
out.evalFromPageCode = await page.evaluate(() => new Promise((ok) => setTimeout(() => {
    const r = {};
    try { r.eval = (0, eval)('1+1'); } catch (e) { r.eval = `threw ${e.name}: ${e.message.slice(0, 110)}`; }
    try { r.newFunction = new Function('return 2')(); } catch (e) { r.newFunction = `threw ${e.name}: ${e.message.slice(0, 110)}`; }
    try { r.setTimeoutString = 'accepted'; setTimeout('window.__st = 1', 0); } catch (e) { r.setTimeoutString = `threw ${e.name}`; }
    WebAssembly.compile(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])).then(() => { r.webAssembly = 'compiled'; }, (e) => { r.webAssembly = `rejected ${e.name}: ${e.message.slice(0, 110)}`; });
    setTimeout(() => { r.setTimeoutStringRan = window.__st === 1; ok(r); }, 150);
}, 0)));
out.errors = errors.map((e) => e.slice(0, 150));
await close();
fs.writeFileSync(new URL('./probe-patch.out.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
