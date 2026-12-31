// Re-run of the pristine (as committed) cold start, with the 1-minute load average recorded per run,
// because the machine is shared with other reviewers' CPU jobs.
import fs from 'node:fs';
import os from 'node:os';
import { open, summary, saveJSON } from './lib.mjs';
const initPristine = fs.readFileSync(new URL('./init-pristine.js', import.meta.url), 'utf8');
const N = +(process.argv[2] || 9);
const out = {};
for (const query of ['?sample', '?empty']) {
    const runs = [];
    for (let i = 0; i < N; i++) {
        const load = os.loadavg()[0];
        const s = await open({ query, instrument: false, initScript: initPristine });
        await s.page.waitForTimeout(300);
        const r = await s.page.evaluate(() => {
            const marks = Object.fromEntries(performance.getEntriesByType('mark').map((m) => [m.name, m.startTime]));
            const paint = Object.fromEntries(performance.getEntriesByType('paint').map((e) => [e.name, e.startTime]));
            return { marks, paint, raf: __raf.log.slice(0, 6) };
        });
        await s.close();
        const ready = r.marks['pristine:ready'], first = r.raf.find((f) => f[0] >= ready - 0.5) || r.raf[0];
        runs.push({ load, fcp: r.paint['first-contentful-paint'], app_evaluated: r.marks['pristine:plumbline-set'], ready, firstFrame_end: first[1], firstFrame_render_ms: first[1] - first[0] });
    }
    out[query] = { runs, sum: Object.fromEntries(Object.keys(runs[0]).map((k) => [k, summary(runs.map((r) => r[k]), 1)])) };
    console.log(query, JSON.stringify(out[query].sum));
    console.log('  ready per run:', runs.map((r) => `${r.ready.toFixed(0)}@load${r.load.toFixed(1)}`).join(' '));
}
saveJSON(process.argv[3] || 'coldstart-pristine.json', out);
