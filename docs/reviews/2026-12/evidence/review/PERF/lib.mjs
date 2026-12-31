// Measurement harness for the PERF review. Serves the repository READ-ONLY (nothing is written there).
//
//   instrument: false  -> the files exactly as committed
//   instrument: true   -> /app.js is served as  header + <app.js as committed> + footer
//                         (header.js / footer.js in this folder). The footer only exposes module
//                         internals on window.__perf and wraps coarse functions with timers; the
//                         application code between them is byte-for-byte the committed file.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import os from 'node:os';

export const REPO = process.env.PLUMBLINE;
export const HERE = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(REPO + '/')('playwright');
export { chromium };

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.txt': 'text/plain' };

const ENC = new Map();
export async function serve({ headers = true, instrument = false, compress = null, extra = {}, cacheable = false } = {}) {
    const H = headers ? Object.fromEntries(fs.readFileSync(path.join(REPO, '_headers'), 'utf8').split('\n')
        .filter((l) => /^\s+\S+:/.test(l)).map((l) => { const i = l.indexOf(':'); return [l.slice(0, i).trim().toLowerCase(), l.slice(i + 1).trim()]; })) : {};
    const cache = new Map();
    // Compress BEFORE the page is opened, once per process. (An earlier version compressed inside the first request of every
    // run: brotli-11 of vendor.js takes 11-14 s here, and that time was wrongly counted as network time.)
    const encode = (buf) => {
        const key = compress + ':' + buf.length + ':' + zlib.crc32(buf);
        if (!ENC.has(key)) ENC.set(key, compress === 'br' ? zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }) : zlib.gzipSync(buf, { level: 6 }));
        return ENC.get(key);
    };
    const body = (file, urlPath) => {
        if (cache.has(urlPath)) return cache.get(urlPath);
        let buf;
        if (extra[urlPath] !== undefined) buf = Buffer.from(extra[urlPath]);
        else {
            if (!file.startsWith(REPO) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return null;
            buf = fs.readFileSync(file);
            if (instrument && urlPath === '/app.js') {
                buf = Buffer.concat([fs.readFileSync(path.join(HERE, 'header.js')), buf, fs.readFileSync(path.join(HERE, 'footer.js'))]);
            }
        }
        const out = { raw: buf };
        if (compress) out.enc = encode(buf);
        out.etag = '"' + buf.length.toString(16) + '-' + zlib.crc32(buf).toString(16) + '"';
        cache.set(urlPath, out);
        return out;
    };
    if (compress) for (const u of ['/index.html', '/app.js', '/vendor.js']) body(path.join(REPO, u), u);
    const log = [];
    const server = http.createServer((req, res) => {
        const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/$/, '/index.html');
        const b = body(path.join(REPO, urlPath), urlPath);
        if (!b) { res.writeHead(404); res.end(); return; }
        const h = { ...H, 'content-type': TYPES[path.extname(urlPath)] || 'application/octet-stream' };
        if (cacheable) {
            h.etag = b.etag; h['cache-control'] = 'public, max-age=0, must-revalidate';
            if (req.headers['if-none-match'] === b.etag) { log.push({ urlPath, status: 304, bytes: 0 }); res.writeHead(304, h); res.end(); return; }
        }
        const useEnc = b.enc && String(req.headers['accept-encoding'] || '').includes(compress === 'br' ? 'br' : 'gzip');
        const payload = useEnc ? b.enc : b.raw;
        if (useEnc) h['content-encoding'] = compress === 'br' ? 'br' : 'gzip';
        h['content-length'] = payload.length;
        log.push({ urlPath, status: 200, bytes: payload.length });
        res.writeHead(200, h);
        res.end(payload);
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const origin = `http://127.0.0.1:${server.address().port}`;
    return { server, origin, base: `${origin}/index.html`, log };
}

export const LAUNCH_ARGS = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
    '--enable-precise-memory-info', '--js-flags=--expose-gc'];

/**
 * Open the app in a fresh browser process.
 * query: '?empty' | '?sample' | ''.   instrument: see top of file.   wait: wait for plumbline.ready.
 */
export async function open({ query = '?empty', context = {}, headers = true, instrument = true, args = LAUNCH_ARGS, wait = true,
    initScript = null, compress = null, extra = {}, cacheable = false, beforeGoto = null, boost = true } = {}) {
    const srv = await serve({ headers, instrument, compress, extra, cacheable });
    const browser = await chromium.launch({ args });
    if (boost) boostMyBrowser();   // the machine is shared: give MY browser processes scheduling priority (nice -10)
    const ctx = await browser.newContext({ viewport: { width: 1360, height: 860 }, ...context });
    const page = await ctx.newPage();
    const errors = [], warnings = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); if (m.type() === 'warning') warnings.push(m.text()); });
    if (initScript) await page.addInitScript(initScript);
    const cdp = await ctx.newCDPSession(page);
    if (beforeGoto) await beforeGoto({ page, cdp, browser, ctx });
    await page.goto(srv.base + query);
    if (wait) await page.evaluate(() => window.plumbline.ready);
    const at = (p) => page.evaluate((q) => { const s = plumbline.screenOf(q), b = document.querySelector('#view').getBoundingClientRect(); return { x: b.left + s.x, y: b.top + s.y }; }, p);
    const click = async (p, opts = {}) => { const s = await at(p); await page.mouse.click(s.x, s.y, opts); await page.evaluate(() => plumbline.idle()); };
    const move = async (p) => { const s = await at(p); await page.mouse.move(s.x, s.y, { steps: 4 }); };
    const idle = () => page.evaluate(() => plumbline.idle());
    const close = async () => { await browser.close(); srv.server.close(); };
    return { page, browser, ctx, cdp, base: srv.base, origin: srv.origin, serverLog: srv.log, errors, warnings, at, click, move, idle, close };
}

/* ── statistics ── */
export const sorted = (a) => [...a].sort((x, y) => x - y);
export const min = (a) => Math.min(...a);
export const max = (a) => Math.max(...a);
export const median = (a) => { const s = sorted(a), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };
export const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
export const r1 = (v) => Math.round(v * 10) / 10;
export const r2 = (v) => Math.round(v * 100) / 100;
export const r3 = (v) => Math.round(v * 1000) / 1000;
export const summary = (a, digits = 2) => { const f = (v) => +v.toFixed(digits); return { n: a.length, min: f(min(a)), median: f(median(a)), max: f(max(a)) }; };

export function saveJSON(name, data) {
    fs.mkdirSync(path.join(HERE, 'out'), { recursive: true });
    fs.writeFileSync(path.join(HERE, 'out', name), JSON.stringify(data, null, 1));
}
export const gzipSize = (text) => zlib.gzipSync(Buffer.from(text), { level: 6 }).length;
export const brotliSize = (text) => zlib.brotliCompressSync(Buffer.from(text), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length;

/** CPU seconds (user + system) consumed so far by a process tree rooted at pid, read from /proc. */
export function procTreeCpu(rootPid) {
    const kids = new Map();
    const stat = new Map();
    for (const d of fs.readdirSync('/proc')) {
        if (!/^\d+$/.test(d)) continue;
        try {
            const s = fs.readFileSync(`/proc/${d}/stat`, 'utf8');
            const close = s.lastIndexOf(')');
            const f = s.slice(close + 2).split(' ');
            const ppid = +f[1], ut = +f[11], st = +f[12];
            const cmd = fs.readFileSync(`/proc/${d}/cmdline`, 'utf8').replace(/\0/g, ' ');
            stat.set(+d, { ppid, ticks: ut + st, cmd });
            if (!kids.has(ppid)) kids.set(ppid, []);
            kids.get(ppid).push(+d);
        } catch { /* process went away */ }
    }
    const out = { total: 0, byType: {} };
    const walk = (pid) => {
        const s = stat.get(pid); if (!s) return;
        const type = (s.cmd.match(/--type=([\w-]+)/) || [, 'browser'])[1];
        out.total += s.ticks / 100; out.byType[type] = (out.byType[type] || 0) + s.ticks / 100;
        for (const k of kids.get(pid) || []) walk(k);
    };
    walk(rootPid);
    return out;
}

/** CPU seconds consumed so far by every Chromium process of this machine (only this reviewer runs a browser), by process type. */
export function chromeCpu() {
    const out = { total: 0 };
    for (const d of fs.readdirSync('/proc')) {
        if (!/^\d+$/.test(d)) continue;
        try {
            const cmd = fs.readFileSync(`/proc/${d}/cmdline`, 'utf8').replace(/\0/g, ' ');
            if (!cmd.includes('chromium')) continue;
            const s = fs.readFileSync(`/proc/${d}/stat`, 'utf8');
            const f = s.slice(s.lastIndexOf(')') + 2).split(' ');
            const sec = (+f[11] + +f[12]) / 100;
            const type = (cmd.match(/--type=([\w-]+)/) || [, 'browser'])[1];
            out.total += sec; out[type] = (out[type] || 0) + sec;
        } catch { /* gone */ }
    }
    return out;
}
export async function cdpMetrics(cdp) {
    const { metrics } = await cdp.send('Performance.getMetrics');
    return Object.fromEntries(metrics.map((m) => [m.name, m.value]));
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Process ids of every descendant of this Node process (the browser this script launched). */
export function myDescendants() {
    const kids = new Map(), out = [];
    for (const d of fs.readdirSync('/proc')) {
        if (!/^\d+$/.test(d)) continue;
        try { const st = fs.readFileSync(`/proc/${d}/stat`, 'utf8'); const f = st.slice(st.lastIndexOf(')') + 2).split(' '); const pp = +f[1]; if (!kids.has(pp)) kids.set(pp, []); kids.get(pp).push(+d); } catch { /* gone */ }
    }
    const walk = (p) => { for (const k of kids.get(p) || []) { out.push(k); walk(k); } };
    walk(process.pid);
    return out;
}
/** Raise the scheduling priority of this script's own browser processes. Renderers forked later inherit it from the zygote. */
export function boostMyBrowser() {
    const pids = myDescendants();
    try { execFileSync('renice', ['-n', '-10', '-p', ...pids.map(String)], { stdio: 'ignore' }); } catch { /* not permitted: run at normal priority */ }
}
/** CPU seconds consumed so far by THIS script's browser processes, by process type. */
export function myChromeCpu() {
    const out = { total: 0 };
    for (const pid of myDescendants()) {
        try {
            const cmd = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').replace(/\0/g, ' ');
            const st = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
            const f = st.slice(st.lastIndexOf(')') + 2).split(' ');
            const sec = (+f[11] + +f[12]) / 100;
            const type = (cmd.match(/--type=([\w-]+)/) || [, 'browser'])[1];
            out.total += sec; out[type] = (out[type] || 0) + sec;
        } catch { /* gone */ }
    }
    return out;
}
export const loadavg = () => +os.loadavg()[0].toFixed(2);
