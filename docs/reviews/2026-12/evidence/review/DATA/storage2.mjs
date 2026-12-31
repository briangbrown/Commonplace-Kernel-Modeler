// Browser check 8 (no app code runs): the platform pieces a larger autosave could use, in this
// Chromium: gzip through CompressionStream, an IndexedDB write, an OPFS write. Run: node storage2.mjs
import fs from 'node:fs';
import { serve } from './browser.mjs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLUMBLINE + '/')('playwright');
const { server, base } = await serve();
const browser = await chromium.launch();
const page = await (await browser.newContext()).newPage();
await page.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>blank</title>' }));
await page.goto(base.replace('index.html', 'blank.html'));
const sample = fs.existsSync('./sample-doc.json') ? fs.readFileSync('./sample-doc.json', 'utf8') : null;
if (!sample) { console.log('run: node -e "..." to write sample-doc.json first'); process.exit(1); }
const out = await page.evaluate(async (sample) => {
    const big = Array.from({ length: 60 }, (_, i) => sample.replaceAll(sample.match(/z[0-9a-z]{3}/)[0], 'y' + i.toString(36).padStart(3, '0'))).join('\n');   // about 5 MB of realistic JSON
    const res = { sampleChars: sample.length, bigChars: big.length };
    const gz = async (text) => { const t0 = performance.now(); const buf = await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer(); return { ms: +(performance.now() - t0).toFixed(1), bytes: buf.byteLength, buf }; };
    const g1 = await gz(sample), g2 = await gz(big);
    res.gzipSample = { ms: g1.ms, bytes: g1.bytes }; res.gzipBig = { ms: g2.ms, bytes: g2.bytes };
    const t0 = performance.now(); const back = await new Response(new Blob([g2.buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text(); res.gunzipBig = { ms: +(performance.now() - t0).toFixed(1), same: back === big };
    // IndexedDB
    const db = await new Promise((ok, no) => { const r = indexedDB.open('probe', 1); r.onupgradeneeded = () => r.result.createObjectStore('docs'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    const put = (key, value) => new Promise((ok, no) => { const t = performance.now(); const tx = db.transaction('docs', 'readwrite'); tx.objectStore('docs').put(value, key); tx.oncomplete = () => ok(+(performance.now() - t).toFixed(1)); tx.onerror = () => no(tx.error); });
    res.idbPutBigStringMs = await put('text', big);
    res.idbPutBigGzipMs = await put('gz', new Blob([g2.buf]));
    res.idbPut20MBMs = await put('x20', big + big + big + big);
    db.close(); indexedDB.deleteDatabase('probe');
    // OPFS
    try {
        const root = await navigator.storage.getDirectory(); const t1 = performance.now();
        const h = await root.getFileHandle('probe.json', { create: true }); const w = await h.createWritable(); await w.write(big); await w.close();
        res.opfsWriteBigMs = +(performance.now() - t1).toFixed(1);
        const t2 = performance.now(); const text = await (await h.getFile()).text(); res.opfsReadBigMs = +(performance.now() - t2).toFixed(1); res.opfsSame = text === big;
        await root.removeEntry('probe.json');
    } catch (e) { res.opfs = String(e); }
    res.persisted = await navigator.storage.persisted?.();
    return res;
}, sample);
console.log(JSON.stringify(out, null, 1));
await browser.close(); server.close();
