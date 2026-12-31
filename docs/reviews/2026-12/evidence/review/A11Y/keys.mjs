import { open } from './browser.mjs';
const out = (k, v) => console.log(k + ': ' + JSON.stringify(v));
const W = import.meta.dirname + '/shots/';
let s = await open({ query: '?sample' }); let { page } = s; page.setDefaultTimeout(60000);
const act = () => page.evaluate(() => { const a = document.activeElement, c = getComputedStyle(a); return { t: a.tagName, id: a.id, txt: (a.textContent || a.title || '').trim().slice(0, 18), title: a.title, fv: a.matches(':focus-visible'), ol: c.outlineStyle + ' ' + c.outlineWidth + ' ' + c.outlineColor }; });
// 1 tab order
await page.evaluate(() => document.activeElement.blur());
const order = [];
for (let i = 0; i < 75; i++) { await page.keyboard.press('Tab'); const a = await act(); if (a.t === 'BODY') { order.push('BODY'); break; } order.push(`${a.t}#${a.id}|${a.title || a.txt}|fv=${a.fv}|${a.ol}`); }
console.log('TAB ORDER ' + order.length + '\n' + order.join('\n'));
// 2 activation by keyboard
const cam = () => page.evaluate(() => JSON.stringify(plumbline.camera()));
const foc = (sel) => page.evaluate((q) => { const e = document.querySelector(q); e.focus(); return document.activeElement === e; }, sel);
for (const key of ['Enter', 'Space']) {
  let r = {};
  await page.evaluate(() => { plumbline.setView('iso'); plumbline.setTool('line'); });
  const c0 = await cam(); await foc('[data-cmd=view-top]'); await page.keyboard.press(key);
  r.viewTopChanged = c0 !== await cam(); r.toolAfter = await page.evaluate(() => plumbline.state.tool);
  await page.evaluate(() => plumbline.setTool('line')); await foc('.tool[data-tool=rect]'); await page.keyboard.press(key);
  r.rectBtn = await page.evaluate(() => plumbline.state.tool);
  await foc('.sw[data-color="#a8482e"]'); await page.keyboard.press(key); r.paint = await page.evaluate(() => plumbline.state.paint);
  await foc('.orow'); await page.keyboard.press(key); r.selGroups = await page.evaluate(() => plumbline.selection.insts.size);
  out('activate with ' + key, r);
}
// every button by keyboard: count how many get a click event
const res = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.offsetParent && !b.disabled).length);
let fired = 0; await page.evaluate(() => { window.__n = 0; document.addEventListener('click', () => window.__n++, true); });
for (let i = 0; i < res; i++) { await page.evaluate((k) => [...document.querySelectorAll('button')].filter((b) => b.offsetParent && !b.disabled)[k]?.focus(), i); await page.keyboard.press('Enter'); await page.keyboard.press('Space'); }
fired = await page.evaluate(() => window.__n); out('buttons focusable / click events fired by Enter+Space', [res, fired]);
await page.mouse.click(700, 400); out('control: clicks counted from mouse', await page.evaluate(() => window.__n) - fired);
// 3 selects
await foc('#units'); await page.keyboard.press('ArrowDown'); out('units after ArrowDown', [await page.evaluate(() => plumbline.state.units), await act()]);
await foc('#units'); await page.keyboard.press('l'); out('l in select: tool', await page.evaluate(() => plumbline.state.tool));
// 4 group name
await page.evaluate(() => { plumbline.selection.insts.clear(); }); await page.click('.orow >> nth=0');
await page.evaluate(() => plumbline.setTool('select')); await page.click('#group-name'); await page.keyboard.type('l r c 12');
out('typed in name', [await page.inputValue('#group-name'), await page.evaluate(() => [plumbline.state.tool, plumbline.state.typing])]);
await page.keyboard.press('Escape'); await page.evaluate(() => plumbline.idle()); out('Escape in the name field: group name now', await page.evaluate(() => document.querySelector('.orow').textContent));
// keyboard shortcuts with a button focused
await foc('[data-cmd=save]'); await page.keyboard.press('l'); out('l with button focused: tool', await page.evaluate(() => plumbline.state.tool));
// 5 layouts
const syn = (o) => page.evaluate((o) => { document.querySelector('canvas').dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...o })); return [plumbline.state.tool, plumbline.state.typing]; }, o);
await page.evaluate(() => { plumbline.setTool('select'); });
out('Cyrillic L key', await syn({ key: 'д', code: 'KeyL' }));
out('Greek R key', await syn({ key: 'ρ', code: 'KeyR' }));
await page.evaluate(() => { document.querySelector('canvas').focus(); });
const u0 = await page.evaluate(() => plumbline.history.undo.length);
await syn({ key: 'я', code: 'KeyZ', ctrlKey: true }); await page.evaluate(() => plumbline.idle());
const u1 = await page.evaluate(() => plumbline.history.undo.length);
await syn({ key: 'z', code: 'KeyZ', metaKey: true }); await page.evaluate(() => plumbline.idle());
const u2 = await page.evaluate(() => plumbline.history.undo.length); out('undo depth: start, Ctrl+я, Cmd+z', [u0, u1, u2]);
await syn({ key: '5', code: 'Digit5' }); out("5 then dead apostrophe", await syn({ key: 'Dead', code: 'Quote' })); await syn({ key: 'Escape' });
out('comma starts typing?', await syn({ key: ',', code: 'Comma' }));
out('Arabic digit', await syn({ key: '٥', code: 'Digit5' }));
// 6 aria snapshot + landmarks
await page.click('.orow >> nth=0');
console.log((await page.locator('body').ariaSnapshot()).slice(0, 4500));
out('errors', s.errors); await s.close();
