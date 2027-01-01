// Test "Worker" of D003-5, and its costs, in one browser. First: node worker/bundle.mjs
//   node worker/run.mjs <chromium | firefox | webkit> <check | costs | start | memory>
//   check: edits, undo, redo, previews and patches, and random edits with every state compared on the page
//   costs: the models of shapes.mjs: what each part of an edit takes
//   start: from the address to the first read model of the sample, with the core on the page and in a worker
//   memory: what the page and the worker hold, in Chromium alone
import os from 'node:os';
import path from 'node:path';
import playwright from '@playwright/test';
import { generator } from '../../../../../tests/core/helpers.mjs';
import { serve } from '../../../../../build/serve.mjs';

const [engine = 'chromium', what = 'check'] = process.argv.slice(2);
const SITE = path.join(import.meta.dirname, '../../../../../test-results/read-model-spike');
const server = await serve(SITE), address = `http://127.0.0.1:${/** @type {any} */ (server.address()).port}/`;
const browser = await playwright[engine].launch({ headless: engine !== 'firefox', args: engine === 'chromium' ? ['--enable-precise-memory-info'] : [] });
const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const round = (value) => JSON.parse(JSON.stringify(value, (_, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)));
const tell = (title, value) => console.log(`${engine} ${browser.version()}, ${title}: ${JSON.stringify(round(value))}`);

let again = 0;
/** What the browser complained of in its console, in which WebKit tells what it refused in a worker. */
const said = [];
/**
 * A new page with the trial. In Firefox, Playwright sometimes never reports that a page has opened, even an empty one without
 * a script. Then another is tried, and the end of the run says how often that was.
 */
async function open(query = '') {
    const context = await browser.newContext(), page = await context.newPage();
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') said.push(m.text()); });
    page.on('pageerror', (e) => console.log(`${engine}: an error on the page: ${e.message}`));
    const response = await page.goto(address + query, { waitUntil: 'commit', timeout: 10_000 }).catch((e) => { if (again > 9 || e.name !== 'TimeoutError') throw e; });
    if (!response) { again++; await context.close(); return open(query); }
    await page.waitForFunction(() => 'trial' in window);
    const ready = await page.evaluate(() => trial.started);
    return { page, context, ready, policy: response.headers()['content-security-policy'] };
}

/** Waits until other programs have left the processor at least 85 % idle for half a second. False after half a minute of waiting. */
async function quiet() {
    const sum = () => os.cpus().reduce((n, { times }) => ({ idle: n.idle + times.idle, all: n.all + Object.values(times).reduce((a, b) => a + b) }), { idle: 0, all: 0 });
    for (let i = 0; i < 60; i++) {
        const was = sum();
        await new Promise((done) => { setTimeout(done, 500); });
        const is = sum();
        if (is.idle - was.idle > 0.85 * (is.all - was.all)) return true;
    }
    return false;
}

/** Where the core runs. `&vendor`: the page loads vendor.js too, as one that draws with it does. */
const WHERE = ['page', 'worker', 'worker&vendor'];
const MODELS = ['flat-600', 'flat-2400', 'curved-900'];
const parts = {
    async check() {
        const { page, context, policy } = await open();
        tell('policy of the page', policy);
        tell('edits asked for one by one', (await page.evaluate(() => trial.ask('edits'))).value);
        tell('sample', (await page.evaluate(() => trial.ask('sample'))).value);
        const seeds = Array.from({ length: 20 }, (_, i) => 2000 + i);
        tell('random edits, seeds 2000 to 2019', (await page.evaluate((s) => trial.ask('random', { seeds: s, check: true }), seeds)).value);
        tell('page', await page.evaluate(() => trial.state()));
        tell('complaints in the console', said);
        tell('two forbidden things in the worker, refused', (await page.evaluate(() => trial.ask('forbidden'))).value);
        await page.waitForFunction(() => trial.state().refusals.length > 1, null, { timeout: 5000 }).catch(() => {});
        tell('refusals that the page was told of then', (await page.evaluate(() => trial.state())).refusals);
        tell('complaints in the console then', said);
        await context.close();
    },
    async costs() {
        const { page, context } = await open();
        tell('empty message there and back, ms', await page.evaluate(() => trial.ping(200)));
        const sample = [];
        for (let i = 0; i < 7; i++) sample.push((await page.evaluate(() => trial.ask('sample'))).value);
        tell('sample: records', sample[0]);
        await context.close();
        for (const name of MODELS) {
            const loads = [];
            for (let i = 0; i < 5; i++) { // each in a new worker, where the model is drawn for the first time
                const fresh = await open();
                loads.push(await fresh.page.evaluate((n) => trial.load(n), name));
                if (i < 4) { await fresh.context.close(); continue; }
                const { model: _, ...first } = loads[0], g = generator(1), size = name === 'flat-600' ? 10 : 40;
                tell(`${name}: first read model`, { ...first, ...Object.fromEntries(['frame', 'records', 'arrival'].map((k) => [k, median(loads.map((l) => l[k]))])) });
                for (const [kind, found] of Object.entries(await fresh.page.evaluate(() => trial.steps(16)))) tell(`${name}: ${kind}`, found);
                tell(`${name}: preview`, await fresh.page.evaluate(() => trial.previews(8)));
                const rays = Array.from({ length: 200 }, () => { const o = [size / 2, -size, size], t = [g.next() * size, g.next() * size * (name === 'flat-600' ? 1 : 0.9), 0.5], d = t.map((v, k) => v - o[k]), l = Math.hypot(...d); return [o, d.map((v) => v / l)]; });
                tell(`${name}: picks, ms each`, await fresh.page.evaluate((r) => trial.check(r), rays));
                await fresh.context.close();
            }
        }
    },
    async start() {
        let disturbed = 0;
        const seen = Object.fromEntries(WHERE.map((where) => [where, { kernelLoaded: [], sampleOnThePage: [] }]));
        for (let i = 0; i < 16; i++) // by turns, and the first of each is left out
            for (const where of WHERE) {
                if (!(await quiet())) disturbed++;
                const { page, context, ready } = await open(`?on=${where}`), at = await page.evaluate(async () => { await trial.ask('sample'); return performance.now(); });
                if (i) { seen[where].kernelLoaded.push(ready.at); seen[where].sampleOnThePage.push(at); }
                await context.close();
            }
        for (const where of WHERE) tell(`core on: ${where}, ms from the address`, Object.fromEntries(Object.entries(seen[where]).map(([k, list]) => [k, { median: median(list), fastest: Math.min(...list) }])));
        tell('starts that began on a busy processor', disturbed);
    },
    async memory() {
        for (const name of ['none', ...MODELS])
            for (const where of WHERE) {
                const { page, context } = await open(`?on=${where}`), held = await heapsOf(page);
                if (name !== 'none') await page.evaluate((n) => trial.load(n).then(() => {}), name);
                const all = await held();
                if (where !== 'page' && name !== 'none') { await page.evaluate(() => trial.forget()); all.copyOnThePage = all.page - (await held()).page; }
                tell(`${name}, core on: ${where}, MB held`, all);
                await context.close();
            }
    },
};
/** Measures the page, and its worker when it has one, after a collection of garbage: the heap and the typed arrays, in MB. */
async function heapsOf(page) {
    const session = await page.context().newCDPSession(page), replies = new Map();
    let worker = null, next = 0;
    session.on('Target.attachedToTarget', (e) => { if (e.targetInfo.type === 'worker') worker = e.sessionId; });
    session.on('Target.receivedMessageFromTarget', (e) => { const m = JSON.parse(e.message); replies.get(m.id)?.(m.result); });
    await session.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: false });
    const inWorker = (method) => new Promise((done) => { replies.set(++next, done); session.send('Target.sendMessageToTarget', { sessionId: worker, message: JSON.stringify({ id: next, method }) }); });
    const sum = ({ usedSize, backingStorageSize = 0 }) => (usedSize + backingStorageSize) / 2 ** 20;
    return async () => {
        const found = {};
        for (let i = 0; i < 3; i++) { await session.send('HeapProfiler.collectGarbage'); if (worker) await inWorker('HeapProfiler.collectGarbage'); }
        found.page = sum(await session.send('Runtime.getHeapUsage'));
        if (worker) found.worker = sum(await inWorker('Runtime.getHeapUsage'));
        return found;
    };
}
await parts[what]();
if (again) tell('pages that Playwright did not see open, and that were tried again', again);
await browser.close();
server.close();
