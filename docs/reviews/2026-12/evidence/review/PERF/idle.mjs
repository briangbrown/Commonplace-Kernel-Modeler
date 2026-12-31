// Idle cost: does the app render continuously or on demand? CPU at idle over 5 seconds.
// App AS COMMITTED (no header/footer). Observers are injected by init script (rAF + WebGL draw-call counters).
import fs from 'node:fs';
import os from 'node:os';
import { open, summary, saveJSON, myChromeCpu as chromeCpu, cdpMetrics, sleep } from './lib.mjs';
const initPristine = fs.readFileSync(new URL('./init-pristine.js', import.meta.url), 'utf8');
const REPS = +(process.argv[2] || 5), WINDOW = 5000;

const snap = async (s) => ({
    page: await s.page.evaluate(() => ({ rafRequested: __raf.requested, rafRan: __raf.ran, draws: __gl.draws, heap: performance.memory.usedJSHeapSize })),
    cdp: await cdpMetrics(s.cdp), cpu: chromeCpu(), t: Date.now(),
});
const delta = (a, b) => ({
    seconds: (b.t - a.t) / 1000,
    rafRequested: b.page.rafRequested - a.page.rafRequested, framesRendered: b.page.rafRan - a.page.rafRan, drawCalls: b.page.draws - a.page.draws,
    mainThreadTask_ms: (b.cdp.TaskDuration - a.cdp.TaskDuration) * 1000, script_ms: (b.cdp.ScriptDuration - a.cdp.ScriptDuration) * 1000,
    layout_ms: (b.cdp.LayoutDuration - a.cdp.LayoutDuration) * 1000, style_ms: (b.cdp.RecalcStyleDuration - a.cdp.RecalcStyleDuration) * 1000,
    cpu_all_processes_ms: (b.cpu.total - a.cpu.total) * 1000, cpu_renderer_ms: ((b.cpu.renderer || 0) - (a.cpu.renderer || 0)) * 1000,
    cpu_gpu_ms: ((b.cpu['gpu-process'] || 0) - (a.cpu['gpu-process'] || 0)) * 1000, cpu_browser_ms: ((b.cpu.browser || 0) - (a.cpu.browser || 0)) * 1000,
    heapDelta_kB: (b.page.heap - a.page.heap) / 1024,
});

const scenarios = {
    'idle, pointer never over the view': async (s) => {},
    'idle, Select tool, pointer at rest over the model': async (s) => { const p = await s.at([2.4, 1.8, 1.2]); await s.page.mouse.move(p.x, p.y, { steps: 5 }); },
    'idle, Line tool, pointer at rest on a corner (snap dot shown)': async (s) => { await s.page.keyboard.press('l'); const p = await s.at([0, 0, 2.4384]); await s.page.mouse.move(p.x, p.y, { steps: 5 }); },
    'idle, Scale tool with a group selected (grips shown)': async (s) => { await s.page.evaluate(() => { plumbline.selection.insts.add(plumbline.doc.insts[0]); plumbline.setTool('scale'); }); },
};

const out = {};
for (const [name, prep] of Object.entries(scenarios)) {
    const runs = [];
    for (let i = 0; i < REPS; i++) {
        const s = await open({ query: '?sample', instrument: false, initScript: initPristine });
        await s.cdp.send('Performance.enable');
        await prep(s);
        await sleep(1500);                           // let the 300 ms autosave timer and the 260 ms dwell timer pass
        const a = await snap(s); await sleep(WINDOW); const b = await snap(s);
        const d = delta(a, b); d.load = os.loadavg()[0];
        d.totalFramesSinceLoad = b.page.rafRan;
        runs.push(d);
        if (s.errors.length) console.log('errors', s.errors);
        await s.close();
    }
    const keys = Object.keys(runs[0]);
    out[name] = { runs, sum: Object.fromEntries(keys.map((k) => [k, summary(runs.map((r) => r[k]), 1)])) };
    console.log(`\n== ${name} (n=${REPS}, ${WINDOW / 1000} s window) ==`);
    for (const k of keys) console.log('  ' + k.padEnd(26), 'min', String(out[name].sum[k].min).padStart(8), ' median', String(out[name].sum[k].median).padStart(8), ' max', String(out[name].sum[k].max).padStart(8));
}
saveJSON('idle.json', out);
