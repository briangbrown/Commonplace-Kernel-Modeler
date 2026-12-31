// Browser check 7 (no app code runs): the autosave belongs to the origin it was written at.
// Two servers on two ports, one browser profile. Run: node origin.mjs
import { serve } from './browser.mjs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLUMBLINE + '/')('playwright');
const a = await serve(), b = await serve();
const browser = await chromium.launch();
const page = await (await browser.newContext()).newPage();
await page.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>blank</title>' }));
const at = (s) => s.base.replace('index.html', 'blank.html');
await page.goto(at(a));
await page.evaluate(() => localStorage.setItem('plumbline.autosave.v1', '{"app":"plumbline"}'));
console.log('written at', new URL(a.base).origin, '->', await page.evaluate(() => localStorage.getItem('plumbline.autosave.v1')));
await page.goto(at(b));
console.log('read at   ', new URL(b.base).origin, '->', await page.evaluate(() => localStorage.getItem('plumbline.autosave.v1')));
await browser.close(); a.server.close(); b.server.close();
