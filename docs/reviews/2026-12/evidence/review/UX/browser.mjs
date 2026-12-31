// Shared boilerplate for driving Plumbline in headless Chromium.
// COPY this file into your own scratch folder before changing it; do not edit it here.
//
//   import { open } from './browser.mjs';
//   const { page, close, at, click } = await open({ query: '?empty' });
//   console.log(await page.evaluate(() => plumbline.stats()));
//   await close();
//
// It serves the repository read-only on a free port with the same response
// headers Cloudflare Pages sends (_headers), so the content security policy applies.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const REPO = process.env.PLUMBLINE;
const { chromium, devices } = createRequire(REPO + '/')('playwright');
export { devices };

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.txt': 'text/plain' };

export async function serve({ headers = true, root = REPO } = {}) {
    const H = headers ? Object.fromEntries(fs.readFileSync(path.join(REPO, '_headers'), 'utf8').split('\n')
        .filter((l) => /^\s+\S+:/.test(l)).map((l) => { const i = l.indexOf(':'); return [l.slice(0, i).trim().toLowerCase(), l.slice(i + 1).trim()]; })) : {};
    const server = http.createServer((req, res) => {
        const file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/$/, '/index.html'));
        if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
        res.writeHead(200, { ...H, 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
        fs.createReadStream(file).pipe(res);
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    return { server, base: `http://127.0.0.1:${server.address().port}/index.html` };
}

/**
 * query: '?empty' (blank model), '?sample' (the sample building), '' (autosave, else sample).
 * context: extra Playwright context options (viewport, deviceScaleFactor, colorScheme, hasTouch, ...).
 */
export async function open({ query = '?empty', context = {}, headers = true } = {}) {
    const { server, base } = await serve({ headers });
    const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const ctx = await browser.newContext({ viewport: { width: 1360, height: 860 }, ...context });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(base + query);
    await page.evaluate(() => window.plumbline.ready);
    /** Page coordinates of a model point [x, y, z] in meters (Z up). */
    const at = (p) => page.evaluate((q) => { const s = plumbline.screenOf(q), b = document.querySelector('#view').getBoundingClientRect(); return { x: b.left + s.x, y: b.top + s.y }; }, p);
    const click = async (p, opts = {}) => { const s = await at(p); await page.mouse.click(s.x, s.y, opts); await page.evaluate(() => plumbline.idle()); };
    const move = async (p) => { const s = await at(p); await page.mouse.move(s.x, s.y, { steps: 4 }); };
    const idle = () => page.evaluate(() => plumbline.idle());
    const close = async () => { await browser.close(); server.close(); };
    return { page, browser, ctx, base, errors, at, click, move, idle, close };
}
