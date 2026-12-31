import fs from 'node:fs';
import { open } from './browser.mjs';
const D = import.meta.dirname + '/';
const axe = fs.readFileSync(D + 'npm/node_modules/axe-core/axe.min.js', 'utf8');
for (const scheme of ['light', 'dark']) {
  const s = await open({ query: '?sample', context: { colorScheme: scheme } }); const { page } = s; page.setDefaultTimeout(60000);
  await page.click('.orow >> nth=0'); await page.evaluate(() => plumbline.setTool('scale'));
  await page.evaluate(() => { document.querySelector('#status').textContent = 'Sample refusal message'; document.querySelector('#status').className = 'err'; });
  await page.evaluate(axe);   // evaluated through the debugger, so the page CSP does not block it
  const r = await page.evaluate(async () => { const r = await axe.run(document, { resultTypes: ['violations', 'incomplete'] }); const f = (l) => l.map((v) => ({ id: v.id, impact: v.impact, tags: v.tags.filter((t) => /wcag\d|best/.test(t)).join(' '), help: v.help, n: v.nodes.length, ex: v.nodes.slice(0, 4).map((n) => n.target.join(' ') + ' :: ' + (n.any[0]?.message || n.all[0]?.message || n.none[0]?.message || '').slice(0, 170)) })); return { version: axe.version, violations: f(r.violations), incomplete: f(r.incomplete), passes: r.passes.length }; });
  console.log('=== ' + scheme, JSON.stringify(r, null, 1));
  fs.writeFileSync(D + `axe-${scheme}.json`, JSON.stringify(r, null, 1));
  await page.screenshot({ path: D + `shots/${scheme}.png` });
  if (scheme === 'light') {
    const sizes = await page.evaluate(() => { const o = {}; for (const e of document.querySelectorAll('button, select, input')) { if (!e.offsetParent) continue; const r = e.getBoundingClientRect(); const k = (e.className || e.id || (e.closest('#ctxbar') ? 'ctx' : '?')).split(' ')[0]; const c = o[k] ??= { n: 0, minW: 1e9, minH: 1e9, lt24: 0, lt44: 0 }; c.n++; c.minW = Math.min(c.minW, +r.width.toFixed(1)); c.minH = Math.min(c.minH, +r.height.toFixed(1)); if (r.width < 24 || r.height < 24) c.lt24++; if (r.width < 44 || r.height < 44) c.lt44++; } return o; });
    console.log('sizes', JSON.stringify(sizes));
    await page.emulateMedia({ forcedColors: 'active' }); await page.waitForTimeout(300); await page.screenshot({ path: D + 'shots/forced.png' });
    console.log('forced', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.tool.on, .tool:not(.on), .sw')].slice(0, 3).concat([...document.querySelectorAll('.tool.on'), ...document.querySelectorAll('.orow.on'), ...document.querySelectorAll('.orow:not(.on)'), ...document.querySelectorAll('.sw')].slice(0, 6)).map((e) => { const c = getComputedStyle(e); return [e.className, c.backgroundColor, c.borderColor, c.color]; }))));
  }
  await s.close();
}
