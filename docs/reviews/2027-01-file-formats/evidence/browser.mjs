// A local server and a browser, for the scripts that check or measure in one. Playwright and esbuild come from PLUMBLINE.
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';

const APP = process.env.PLUMBLINE, HERE = import.meta.dirname, need = createRequire(`${APP}/node_modules/`);
/** The kernel as one file, because a worker has no import map. */
async function kernelFile() {
    const { outputFiles } = await need('esbuild').build({ stdin: { contents: "export * from '@commonplace-technologies/kernel';", resolveDir: APP }, bundle: true, minify: true, write: false, format: 'esm', platform: 'browser', target: 'es2022', logLevel: 'error' });
    return outputFiles[0].contents;
}
/** Serves the modules of this folder, and `routes`: { address: bytes or text, or a function that gives them }. With a `line`, the
 *  address below files/ comes after `delay` ms and at `rate` bytes a second. */
export async function serve(routes, line) {
    const kernel = await kernelFile(), types = { html: 'text/html', mjs: 'text/javascript', js: 'text/javascript' };
    const server = http.createServer(async (ask, answer) => {
        const path = decodeURIComponent(ask.url.slice(1)), own = /^[a-z]+\.mjs$/.test(path) && fs.existsSync(`${HERE}/${path}`);
        const route = path === '' ? '<!doctype html><title>Trial</title>' : path === 'kernel.js' ? kernel : own ? fs.readFileSync(`${HERE}/${path}`) : routes[path];
        if (route === undefined) { answer.writeHead(404).end(); return; }
        const body = Buffer.from(typeof route === 'function' ? await route() : route);
        answer.writeHead(200, { 'content-type': types[path === '' ? 'html' : path.split('.').at(-1)] ?? 'application/octet-stream', 'content-length': body.length });
        if (!line || !/^(files|today)\//.test(path)) { answer.end(body); return; }
        const began = performance.now() + line.delay;
        let sent = 0;
        const more = () => {
            const due = Math.min(body.length, Math.floor(((performance.now() - began) / 1000) * line.rate));
            if (due > sent) { answer.write(body.subarray(sent, due)); sent = due; }
            if (sent < body.length) setTimeout(more, 10); else answer.end();
        };
        setTimeout(more, line.delay);
    }).listen(0, '127.0.0.1');
    await new Promise((ready) => { server.on('listening', ready); });
    return { address: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() };
}
/** Starts a new browser with one worker: { run(task, args), version, close() }. */
export async function browse(engine, address) {
    const browser = await need('playwright')[engine].launch(), page = await browser.newPage();
    await page.goto(address);
    await page.evaluate(() => { globalThis.worker = new Worker('/page.mjs', { type: 'module' }); });
    const run = async (task, args) => {
        const { done, failed } = await page.evaluate((message) => new Promise((ok, no) => { worker.onmessage = ({ data }) => ok(data); worker.onerror = (e) => no(Error(e.message ?? 'The worker did not start.')); worker.postMessage(message); }), { task, args });
        if (failed) throw Error(`${engine}, ${task}: ${failed}`);
        return done;
    };
    return { run, version: browser.version(), close: () => browser.close() };
}
/** One task in a browser of its own. */
export async function fresh(engine, address, task, args) { const b = await browse(engine, address); try { return await b.run(task, args); } finally { await b.close(); } }
export const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
