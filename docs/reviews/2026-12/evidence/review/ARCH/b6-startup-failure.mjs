// B6: what the user sees when a start-up dependency fails. app.js creates the WebGL renderer and wires the DOM
// as module-level statements, before start() (and its error handler) exists.
import { serve } from './browser.mjs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLUMBLINE + '/')('playwright');
const { server, base } = await serve({});

async function probe(label, args, prepare) {
    const browser = await chromium.launch({ args });
    const page = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message.split('\n')[0]));
    if (prepare) await prepare(page);
    await page.goto(base + '?empty');
    await page.waitForTimeout(4000);
    const state = await page.evaluate(() => ({
        hasApi: typeof window.plumbline, loading: document.querySelector('#loading')?.textContent ?? '(removed)',
        tools: document.querySelectorAll('.tool').length, canvas: !!document.querySelector('#view canvas'), status: document.querySelector('#status').textContent,
    }));
    console.log(label, JSON.stringify({ ...state, pageErrors: errors.slice(0, 3) }));
    await browser.close();
}
await probe('normal (software GL):        ', ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']);
await probe('WebGL unavailable:           ', ['--disable-gpu', '--disable-3d-apis']);
await probe('vendor.js fails to load:     ', ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], (page) => page.route('**/vendor.js', (r) => r.abort()));
await probe('localStorage throws on read: ', ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], (page) => page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }); }));
server.close();
