// Start-up beyond the local-disk case, app AS COMMITTED:
//  (1) repeat visit: same browser profile, responses revalidated with ETag (304), so V8's code cache can be used;
//  (2) first visit over an emulated network (DevTools Network.emulateNetworkConditions), with the responses
//      brotli-compressed by the test server (quality 11) and uncompressed.
// Time to ready = plumbline.ready resolved, ms since navigation start. ?empty unless stated.
import fs from 'node:fs';
import { open, summary, saveJSON, loadavg } from './lib.mjs';
const initPristine = fs.readFileSync(new URL('./init-pristine.js', import.meta.url), 'utf8');
const marks = (page) => page.evaluate(() => { const m = Object.fromEntries(performance.getEntriesByType('mark').map((x) => [x.name, x.startTime])); const res = Object.fromEntries(performance.getEntriesByType('resource').map((e) => [e.name.split('/').pop().split('?')[0], { end: e.responseEnd, transfer: e.transferSize }])); return { ready: m['pristine:ready'], appEval: m['pristine:plumbline-set'], vendorEnd: res['vendor.js']?.end ?? null, vendorTransfer: res['vendor.js']?.transfer ?? null }; });
const out = { repeat: {}, network: {} };

// (1) repeat visits
for (const query of process.argv.includes('--net-only') ? [] : ['?empty', '?sample']) {
    const first = [], second = [], third = [];
    for (let i = 0; i < 5; i++) {
        const s = await open({ query, instrument: false, initScript: initPristine, cacheable: true });
        first.push(await marks(s.page));
        await s.page.waitForTimeout(1500);                               // let the code cache be written
        await s.page.reload(); await s.page.evaluate(() => window.plumbline.ready); second.push(await marks(s.page));
        await s.page.waitForTimeout(1500);
        await s.page.reload(); await s.page.evaluate(() => window.plumbline.ready); third.push(await marks(s.page));
        if (i === 0) out.repeat[query + ' server log'] = s.serverLog.map((l) => `${l.urlPath} ${l.status} ${l.bytes}`);
        await s.close();
    }
    const S = (rows, k) => summary(rows.map((r) => r[k]), 0);
    out.repeat[query] = { first_ready: S(first, 'ready'), second_ready: S(second, 'ready'), third_ready: S(third, 'ready'), first_appEvaluated: S(first, 'appEval'), second_appEvaluated: S(second, 'appEval'), third_appEvaluated: S(third, 'appEval') };
    console.log('repeat', query, JSON.stringify(out.repeat[query]));
}
if (out.repeat['?empty server log']) console.log(out.repeat['?empty server log'].join(' | '));

// (2) emulated networks
const nets = { 'cable 20 Mbit/s, 20 ms': { down: 20e6 / 8, up: 5e6 / 8, latency: 20 }, 'slow 4G 4 Mbit/s, 100 ms': { down: 4e6 / 8, up: 1e6 / 8, latency: 100 }, '3G 1.6 Mbit/s, 150 ms': { down: 1.6e6 / 8, up: 0.75e6 / 8, latency: 150 } };
for (const [label, n] of Object.entries(nets)) {
    for (const compress of ['br', 'gzip', null]) {
        if (!compress && label.startsWith('3G')) { /* 4.85 MB at 1.6 Mbit/s: about 25 s a run; 3 runs */ }
        const reps = (!compress && label.startsWith('3G')) ? 3 : 5, rows = [];
        for (let i = 0; i < reps; i++) {
            const s = await open({ query: '?empty', instrument: false, initScript: initPristine, compress,
                beforeGoto: async ({ cdp, page }) => { page.setDefaultTimeout(0); page.setDefaultNavigationTimeout(0); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: n.latency, downloadThroughput: n.down, uploadThroughput: n.up }); } });
            rows.push(await marks(s.page));
            await s.close();
        }
        const key = `${label}, ${compress === 'br' ? 'brotli' : compress || 'uncompressed'}`;
        out.network[key] = { n: reps, ready_ms: summary(rows.map((r) => r.ready), 0), vendorResponseEnd_ms: summary(rows.map((r) => r.vendorEnd), 0), vendorTransferBytes: rows[0].vendorTransfer, load: loadavg() };
        console.log('network', key, JSON.stringify(out.network[key]));
    }
}
saveJSON('coldstart-net.json', out);
