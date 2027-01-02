// Can one click bring a library from one web address to another? It can, in Chromium, Firefox and WebKit, if the page that hands
// the library over keeps its link to the window that opened it. Two origins on this computer, 12 documents of 1.4 MB of random
// bytes. A button at the new address opens the page /move of the earlier one in a window. That page asks, reads its own database,
// and hands over one document at a time by message. The new address stores it and confirms it, and then the next one comes.
// Prints how many arrived, whether their hashes are equal, and the time from the first click to the last document.
// Then the other address opens the application, and the script prints whether the application is linked to that page.
// Start: set PLUMBLINE (see ../../README.md), then
//   node move.mjs [chromium|firefox|webkit] [Cross-Origin-Opener-Policy of /move] [the same header of the application]
// BYTES=1 stores bytes in place of blobs. KEPT=1 takes a profile that is kept, in place of a private window.
// WebKit stores no blob in a private window: there the script ends with an error unless BYTES=1 or KEPT=1 is set.
import http from 'node:http';
import { createRequire } from 'node:module';

const playwright = createRequire(process.env.PLUMBLINE + '/')('playwright');
const [engine = 'chromium', policyOfMove = 'unsafe-none', policyOfApp = 'same-origin-allow-popups'] = process.argv.slice(2);
const { BYTES, KEPT } = process.env;

const DATABASE = `
    const open = () => new Promise((yes, no) => {
        const r = indexedDB.open('library', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('docs', { keyPath: 'id' });
        r.onsuccess = () => yes(r.result);
        r.onerror = () => no(r.error);
    });
    const all = (db) => new Promise((yes, no) => {
        const r = db.transaction('docs').objectStore('docs').getAll();
        r.onsuccess = () => yes(r.result);
        r.onerror = () => no(r.error);
    });
    const put = (db, doc) => new Promise((yes, no) => {
        const t = db.transaction('docs', 'readwrite', { durability: 'strict' });
        t.objectStore('docs').put(doc);
        t.oncomplete = () => yes();
        t.onerror = t.onabort = () => no(new Error(String(t.error)));
    });
    const hash = async (data) => {
        const sum = await crypto.subtle.digest('SHA-256', data.arrayBuffer ? await data.arrayBuffer() : data);
        return [...new Uint8Array(sum)].map((x) => x.toString(16).padStart(2, '0')).join('');
    };`;

const pages = (other) => ({
    '/': `<!doctype html><title>app</title><button id="get">Bring my models from the earlier address</button><script>${DATABASE}
    window.hasOpener = !!window.opener;
    window.fill = async (count, size) => {
        const db = await open();
        for (let i = 0; i < count; i++) {
            const b = new Uint8Array(size);
            for (let k = 0; k < size; k += 65536) crypto.getRandomValues(b.subarray(k, Math.min(size, k + 65536)));
            await put(db, { id: 'doc-' + i, name: 'House ' + i, data: ${BYTES ? 'b' : 'new Blob([b])'} });
        }
    };
    window.list = async () => Promise.all((await all(await open())).map(async (d) =>
        [d.id, d.name, d.data.size ?? d.data.byteLength, await hash(d.data)]));
    document.querySelector('#get').onclick = () => {
        const w = window.open('${other}/move', 'move', 'popup,width=420,height=300');
        addEventListener('message', async (e) => {
            if (e.origin !== '${other}' || e.source !== w) return;
            if (e.data.type === 'ready') w.postMessage({ type: 'send' }, '${other}');
            if (e.data.type === 'doc') {
                await put(await open(), e.data.doc);
                w.postMessage({ type: 'stored', id: e.data.doc.id }, '${other}');
            }
            if (e.data.type === 'done') window.done = true;
        });
    };</script>`,
    '/move': `<!doctype html><title>move</title><p>Take these models to ${other}?</p><button id="yes">Take them along</button>
    <script>${DATABASE}
    window.hasOpener = !!window.opener;
    document.querySelector('#yes').onclick = async () => {
        const docs = await all(await open()), waiting = new Map();
        addEventListener('message', async (e) => {
            if (e.origin !== '${other}' || e.source !== window.opener) return;
            if (e.data.type === 'stored') waiting.get(e.data.id)?.();
            if (e.data.type !== 'send') return;
            for (const doc of docs) {
                const stored = new Promise((yes) => waiting.set(doc.id, yes));
                window.opener.postMessage({ type: 'doc', doc }, '${other}');
                await stored;
            }
            window.opener.postMessage({ type: 'done' }, '${other}');
        });
        window.opener.postMessage({ type: 'ready' }, '${other}');
    };</script>`,
});

const start = () =>
    new Promise((yes) => {
        const server = http.createServer((request, answer) => {
            const path = request.url.split('?')[0], body = server.pages[path];
            answer.writeHead(body ? 200 : 404, {
                'content-type': 'text/html',
                'cross-origin-opener-policy': path === '/move' ? policyOfMove : policyOfApp,
            });
            answer.end(body ?? '');
        });
        server.listen(0, '127.0.0.1', () => yes(server));
    });
// One computer, two names and two ports: to a browser these are two origins, and two sites.
const earlier = await start(), later = await start();
const EARLIER = `http://127.0.0.1:${earlier.address().port}`, LATER = `http://localhost:${later.address().port}`;
earlier.pages = pages(LATER);
later.pages = pages(EARLIER);

const kept = KEPT ? await playwright[engine].launchPersistentContext('') : null;
const browser = kept ? null : await playwright[engine].launch();
const context = kept ?? (await browser.newContext());
try {
    const from = await context.newPage();
    await from.goto(EARLIER + '/');
    await from.evaluate(() => fill(12, 1_400_000));
    const before = await from.evaluate(() => list());
    await from.close();

    const to = await context.newPage();
    await to.goto(LATER + '/');
    console.log(engine, context.browser()?.version() ?? '', KEPT ? '| kept profile' : '| private window', BYTES ? '| bytes' : '| blobs',
        '| at the new address before:', (await to.evaluate(() => list())).length);
    const clicked = Date.now(), popup = context.waitForEvent('page', { timeout: 8000 });
    await to.click('#get');
    const move = await popup;
    await move.waitForLoadState();
    const linked = await move.evaluate(() => hasOpener);
    await move.click('#yes');
    const done = await to.waitForFunction(() => window.done === true, null, { timeout: 15000 }).then(() => true, () => false);
    const time = (Date.now() - clicked) / 1000;
    const after = await to.evaluate(() => list());
    console.log(`application: ${policyOfApp} | /move: ${policyOfMove} | the window has an opener: ${linked}`);
    console.log(`arrived: ${after.length} of ${before.length} | equal by hash: ${JSON.stringify(after) === JSON.stringify(before)} |`,
        done ? `${time.toFixed(2)} s for ${(before.reduce((sum, d) => sum + d[2], 0) / 1e6).toFixed(1)} MB` : 'gave up after 15 s');

    // The other way round: a page of the other address opens the application, and must not keep a link to it.
    const again = context.waitForEvent('page', { timeout: 8000 });
    await move.evaluate((address) => void window.open(address + '/', 'again'), LATER);
    const opened = await again;
    await opened.waitForURL(LATER + '/', { timeout: 8000 });
    console.log('application opened by the other address: it has an opener:', await opened.evaluate(() => hasOpener));
} finally {
    await context.close();
    await browser?.close();
    for (const server of [earlier, later]) {
        server.close();
        server.closeAllConnections();
    }
}
