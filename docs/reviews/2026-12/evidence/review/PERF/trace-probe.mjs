// One traced cold start, to see which trace events are available for the parse/compile/evaluate breakdown.
import fs from 'node:fs';
import { open } from './lib.mjs';
const s = await open({ query: '?sample', instrument: true, wait: false,
    beforeGoto: async ({ browser, page }) => { await browser.startTracing(page, { categories: ['devtools.timeline', 'v8', 'v8.execute', 'disabled-by-default-v8.compile', 'blink.user_timing', 'loading', 'disabled-by-default-devtools.timeline'] }); } });
await s.page.evaluate(() => window.plumbline.ready);
await s.page.waitForTimeout(300);
const buf = await s.browser.stopTracing();
fs.writeFileSync('out/trace-probe.json', buf);
const trace = JSON.parse(buf.toString());
const ev = trace.traceEvents || trace;
const names = new Map();
for (const e of ev) { const k = e.cat + ' :: ' + e.name; const r = names.get(k) || { n: 0, dur: 0 }; r.n++; r.dur += (e.dur || 0); names.set(k, r); }
for (const [k, r] of [...names].sort((a, b) => b[1].dur - a[1].dur).slice(0, 60)) console.log(k.padEnd(90), String(r.n).padStart(6), (r.dur / 1000).toFixed(1).padStart(9), 'ms');
await s.close();
