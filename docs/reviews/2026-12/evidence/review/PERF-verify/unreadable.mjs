import { open } from '../PERF/lib.mjs';
const s = await open({ query: '?empty', instrument: false }); const { page } = s;
await page.evaluate(() => { const d = plumbline.serialize(); d.root.mesh = { version: 999 }; d.marker = 'USER-WORK'; window.__t = JSON.stringify(d); });
const t = await page.evaluate(() => window.__t);
// write after leaving, from a page of the same origin that does not run the app
await page.goto(s.origin + '/vendor.js.LEGAL.txt'); await page.evaluate((t) => localStorage.setItem('plumbline.autosave.v1', t), t);
await page.goto(s.base); await page.evaluate(() => plumbline.ready); await page.waitForTimeout(700);
const st = () => page.evaluate(() => { const t = localStorage.getItem('plumbline.autosave.v1'); return { marker: t.includes('USER-WORK'), chars: t.length, status: document.querySelector('#status')?.textContent }; });
console.log('open page', await st());
await page.goto(s.origin + '/vendor.js.LEGAL.txt'); console.log('after leaving', await st());
await s.close();
