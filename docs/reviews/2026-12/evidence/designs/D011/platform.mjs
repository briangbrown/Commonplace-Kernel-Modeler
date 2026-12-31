// D011 probe C: does headless Chromium offer what the archive codec needs without a library?
// Run: node platform.mjs
import http from 'node:http';
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLUMBLINE + '/')('playwright');
const server = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!doctype html><title>probe</title>'); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:${server.address().port}/`);
const out = await page.evaluate(async () => {
    const r = { userAgent: navigator.userAgent, secureContext: isSecureContext };
    for (const f of ['deflate-raw', 'gzip', 'deflate', 'brotli', 'zstd']) {
        try { new CompressionStream(f); new DecompressionStream(f); r[f] = true; } catch { r[f] = false; }
    }
    r.subtleDigest = typeof crypto?.subtle?.digest === 'function';
    r.blobSlice = typeof Blob.prototype.slice === 'function';
    // Round trip of 5 MB of JSON-like text through deflate-raw, and a SHA-256, timed.
    const text = JSON.stringify(Array.from({ length: 60000 }, (_, i) => ({ id: 'probe_a' + i, position: [i * 0.25, i * 0.5, 3.125], twin: 'probe_b' + i, loop: 'probe_c' + (i >> 2) })));
    const bytes = new TextEncoder().encode(text);
    const pipe = async (b, s) => { const w = s.writable.getWriter(); w.write(b); w.close(); return new Uint8Array(await new Response(s.readable).arrayBuffer()); };
    let t = performance.now(); const packed = await pipe(bytes, new CompressionStream('deflate-raw')); r.deflateMs = Math.round(performance.now() - t);
    t = performance.now(); const back = await pipe(packed, new DecompressionStream('deflate-raw')); r.inflateMs = Math.round(performance.now() - t);
    t = performance.now(); await crypto.subtle.digest('SHA-256', bytes); r.sha256Ms = Math.round(performance.now() - t);
    r.bytes = bytes.length; r.packed = packed.length; r.roundTrip = back.length === bytes.length && back.every((v, i) => v === bytes[i]);
    return r;
});
console.log(JSON.stringify(out, null, 1));
await browser.close(); server.close();
