// Serves a built copy of the application and opens its sample building, for ground-views.mjs and ground-horizon.mjs.
// The copy has `globalThis.__view(position, yaw, pitch, mode)`, which ground.patch adds. The mode is 0 for perspective,
// 'two-point', or the height of a parallel view in meters.
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';

const { chromium } = createRequire(process.env.PLUMBLINE + '/')('playwright');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };

export async function open(dist) {
    const server = http.createServer((q, a) => {
        const file = path.join(dist, new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html'));
        if (!fs.existsSync(file)) return a.writeHead(404).end();
        a.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(fs.readFileSync(file));
    });
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1180, height: 720 } });
    await page.goto(`http://127.0.0.1:${server.address().port}/?sample`);
    await page.waitForFunction(() => globalThis.__view, null, { timeout: 60000 });
    await page.waitForTimeout(3000);
    return {
        page,
        plain: await browser.newPage(), // a page without the application's policy, which allows no picture from data
        async picture(...view) {
            await page.evaluate((v) => globalThis.__view(...v), view);
            await page.waitForTimeout(400);
            return page.locator('#view canvas').screenshot();
        },
        async close() {
            await browser.close();
            server.close();
        },
    };
}
