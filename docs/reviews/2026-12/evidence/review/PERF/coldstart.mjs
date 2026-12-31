// Cold start: navigation start -> kernel loaded -> sample built -> first frame, for ?sample and ?empty.
// Every run uses a NEW browser process (nothing warm, no code cache). Files are served from 127.0.0.1,
// uncompressed, so network time is ~0: these numbers are CPU-side start-up cost only.
//   A: instrumented app.js (marks), no tracing        -> phase boundaries
//   B: app.js as committed, init-script observers     -> cross-check of time-to-ready
//   C: instrumented + Chrome tracing                  -> parse/compile/evaluate breakdown (tracing adds overhead)
import fs from 'node:fs';
import { open, summary, saveJSON, median } from './lib.mjs';

const N = +(process.argv[2] || 7), NC = +(process.argv[3] || 5);
const initPristine = fs.readFileSync(new URL('./init-pristine.js', import.meta.url), 'utf8');
const out = { A: {}, B: {}, C: {} };

async function runA(query) {
    const s = await open({ query, instrument: true });
    await s.page.waitForTimeout(400);
    const r = await s.page.evaluate(() => {
        const marks = Object.fromEntries(performance.getEntriesByType('mark').map((m) => [m.name.replace('perf:', ''), m.startTime]));
        const nav = performance.getEntriesByType('navigation')[0];
        const res = Object.fromEntries(performance.getEntriesByType('resource').map((e) => [e.name.split('/').pop(), { start: e.startTime, end: e.responseEnd, size: e.decodedBodySize }]));
        const paint = Object.fromEntries(performance.getEntriesByType('paint').map((e) => [e.name, e.startTime]));
        return { marks, nav: { responseEnd: nav.responseEnd, domInteractive: nav.domInteractive, dcl: nav.domContentLoadedEventEnd, load: nav.loadEventEnd }, res, paint, renders: __perf.renders.slice(0, 4), T: __perf.snapshot() };
    });
    await s.close();
    if (s.errors.length) throw new Error('page errors: ' + s.errors.join('; '));
    const m = r.marks, first = r.renders[0];
    return {
        html_responseEnd: r.nav.responseEnd, appjs_end: r.res['app.js']?.end, vendorjs_start: r.res['vendor.js']?.start, vendorjs_end: r.res['vendor.js']?.end,
        fcp: r.paint['first-contentful-paint'],
        vendor_evaluated: m['app-body-start'], app_evaluated: m['app-eval-end'], kernel_loaded: m['kernel-loaded'],
        buildSample_ms: m['buildSample-end'] !== undefined ? m['buildSample-end'] - m['buildSample-start'] : 0,
        sample_built: m['buildSample-end'] ?? m['kernel-loaded'],
        syncView1_ms: m['syncView1-end'] - m['syncView1-start'], ready: m['ready'],
        firstFrame_start: first[0], firstFrame_end: first[1], firstFrame_render_ms: first[1] - first[0], firstFrame_calls: first[2],
        app_body_eval_ms: m['app-eval-end'] - m['app-body-start'],
        tess_ms: r.T['K.tessellate.frame']?.ms ?? 0, buildGeo_ms: r.T['buildGeo']?.ms ?? 0, updatePanel_ms: r.T['updatePanel']?.ms ?? 0, massProps_ms: r.T['q.massProperties']?.ms ?? 0,
    };
}

async function runB(query) {
    const s = await open({ query, instrument: false, initScript: initPristine });
    await s.page.waitForTimeout(400);
    const r = await s.page.evaluate(() => {
        const marks = Object.fromEntries(performance.getEntriesByType('mark').map((m) => [m.name, m.startTime]));
        const paint = Object.fromEntries(performance.getEntriesByType('paint').map((e) => [e.name, e.startTime]));
        return { marks, paint, raf: __raf.log.slice(0, 6), rafCount: __raf.ran };
    });
    await s.close();
    if (s.errors.length) throw new Error('page errors: ' + s.errors.join('; '));
    const ready = r.marks['pristine:ready'];
    const first = r.raf.find((f) => f[0] >= ready - 0.5) || r.raf[0];
    return { fcp: r.paint['first-contentful-paint'], app_evaluated: r.marks['pristine:plumbline-set'], ready, firstFrame_start: first[0], firstFrame_end: first[1], firstFrame_render_ms: first[1] - first[0], rafBeforeReady: r.raf.filter((f) => f[0] < ready - 0.5).length };
}

async function runC(query, heavy) {
    const cats = ['devtools.timeline', 'v8', 'blink.user_timing', 'loading', ...(heavy ? ['disabled-by-default-v8.compile'] : [])];
    const s = await open({ query, instrument: true, wait: false, beforeGoto: async ({ browser, page }) => { await browser.startTracing(page, { categories: cats }); } });
    await s.page.evaluate(() => window.plumbline.ready);
    await s.page.waitForTimeout(300);
    const ev = JSON.parse((await s.browser.stopTracing()).toString()).traceEvents;
    await s.close();
    const threads = new Map(); for (const e of ev) if (e.ph === 'M' && e.name === 'thread_name') threads.set(e.pid + ':' + e.tid, e.args.name);
    const isMain = (e) => threads.get(e.pid + ':' + e.tid) === 'CrRendererMain';
    const nav = ev.find((e) => e.name === 'navigationStart' && e.args?.data?.documentLoaderURL?.includes('index.html'));
    const rel = (ts) => (ts - nav.ts) / 1000;
    const mark = (n) => { const e = ev.find((x) => x.name === n && x.cat?.includes('blink.user_timing')); return e ? rel(e.ts) : undefined; };
    const byUrl = (name, file) => ev.filter((e) => e.name === name && (e.args?.data?.url || '').endsWith(file));
    const ready = mark('perf:ready');
    const sumMain = (pred, t0 = 0, t1 = ready) => ev.filter((e) => e.ph === 'X' && isMain(e) && pred(e) && rel(e.ts) >= t0 && rel(e.ts) <= t1).reduce((a, e) => a + e.dur / 1000, 0);
    const sumAll = (pred) => ev.filter((e) => e.ph === 'X' && pred(e)).reduce((a, e) => a + e.dur / 1000, 0);
    const evalMod = ev.find((e) => e.name === 'v8.evaluateModule');
    const o = {
        parseBg_vendor_ms: byUrl('v8.parseOnBackground', 'vendor.js')[0]?.dur / 1000, parseBg_vendor_start: rel(byUrl('v8.parseOnBackground', 'vendor.js')[0]?.ts),
        parseBg_app_ms: byUrl('v8.parseOnBackground', 'app.js')[0]?.dur / 1000,
        compileModule_vendor_ms: byUrl('v8.compileModule', 'vendor.js')[0]?.dur / 1000, compileModule_app_ms: byUrl('v8.compileModule', 'app.js')[0]?.dur / 1000,
        evaluateModule_start: rel(evalMod.ts), evaluateModule_ms: evalMod.dur / 1000,
        vendor_evaluated: mark('perf:app-body-start'), app_evaluated: mark('perf:app-eval-end'),
        vendor_eval_ms: mark('perf:app-body-start') - rel(evalMod.ts),
        fcp: rel(ev.find((e) => e.name === 'firstContentfulPaint').ts), ready,
        gc_main_before_ready_ms: sumMain((e) => e.name === 'MinorGC' || e.name === 'MajorGC'),
        buildSample_start: mark('perf:buildSample-start'), buildSample_end: mark('perf:buildSample-end'),
    };
    if (o.buildSample_start !== undefined) o.gc_main_in_buildSample_ms = sumMain((e) => e.name === 'MinorGC' || e.name === 'MajorGC', o.buildSample_start, o.buildSample_end);
    if (heavy) {
        const lazy = (t0, t1) => sumMain((e) => e.name === 'V8.CompileCode' || e.name === 'V8.CompileCodeBackground' && false, t0, t1);
        o.lazyCompile_main_total_ms = lazy(0, ready);
        o.lazyCompile_main_in_evaluate_ms = lazy(o.evaluateModule_start, o.app_evaluated);
        if (o.buildSample_start !== undefined) o.lazyCompile_main_in_buildSample_ms = lazy(o.buildSample_start, o.buildSample_end);
        o.lazyCompile_functions = ev.filter((e) => e.name === 'V8.CompileCode' && isMain(e) && rel(e.ts) <= ready).length;
        o.optimizing_bg_ms = sumAll((e) => e.name === 'V8.MaglevBackground' || e.name === 'V8.OptimizeBackground');
    }
    return o;
}

const collect = async (label, fn, n) => {
    const runs = [];
    for (let i = 0; i < n; i++) { runs.push(await fn()); process.stdout.write(`${label} ${i + 1}/${n}\r`); }
    const keys = Object.keys(runs[0]).filter((k) => typeof runs[0][k] === 'number');
    const sum = Object.fromEntries(keys.map((k) => [k, summary(runs.map((r) => r[k]).filter((v) => typeof v === 'number' && !isNaN(v)), 1)]));
    console.log(`\n== ${label} (n=${n}) ==`);
    for (const k of keys) console.log('  ' + k.padEnd(34), 'min', String(sum[k].min).padStart(8), ' median', String(sum[k].median).padStart(8), ' max', String(sum[k].max).padStart(8));
    return { runs, sum };
};

for (const q of ['?sample', '?empty']) {
    out.A[q] = await collect(`A instrumented ${q}`, () => runA(q), N);
    out.B[q] = await collect(`B pristine ${q}`, () => runB(q), N);
    out.C[q] = await collect(`C traced ${q}`, () => runC(q, false), NC);
    out.C[q + ' heavy'] = await collect(`C traced+v8.compile ${q}`, () => runC(q, true), 3);
}
saveJSON('coldstart.json', out);
