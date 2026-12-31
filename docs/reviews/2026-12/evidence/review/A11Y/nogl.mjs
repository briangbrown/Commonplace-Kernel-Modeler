import { serve } from './browser.mjs'; import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLUMBLINE + '/')('playwright');
const { server, base } = await serve(); const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g.call(this, t, ...a); }; });
await p.goto(base + '?empty'); await p.waitForTimeout(6000); console.log('no WebGL2: page says', JSON.stringify(await p.textContent('#loading')), 'errors', errs, 'plumbline', await p.evaluate(() => typeof window.plumbline), 'tool buttons', await p.evaluate(() => document.querySelectorAll('.tool').length));
await b.close(); server.close();
