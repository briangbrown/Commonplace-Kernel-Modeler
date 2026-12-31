// Exploration: how does one kernel verb scale as the root model grows? (kernel-direct, no app transaction)
import { open, loadavg } from './lib.mjs';
const N = +(process.argv[2] || 200);
const s = await open({ query: '?empty', instrument: true });
const r = await s.page.evaluate(async (N) => {
    const K = plumbline.K, m = plumbline.doc.root.model;
    const side = Math.ceil(Math.sqrt(N)), times = [], notices = new Map();
    const t0 = performance.now();
    for (let i = 0; i < N; i++) {
        const x = (i % side) * 2, y = Math.floor(i / side) * 2;
        const t = performance.now();
        const r = await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: [[x, y, 0], [x + 1, y, 0], [x + 1, y + 1, 0], [x, y + 1, 0]] }, height: 1 });
        times.push(performance.now() - t);
        if (!r.ok) throw new Error(r.error?.message);
        for (const n of r.notices || []) notices.set(n.code, (notices.get(n.code) || 0) + 1);
    }
    const total = performance.now() - t0;
    const pick = (i) => +times[i].toFixed(2);
    const avg = (a, b) => +(times.slice(a, b).reduce((s, v) => s + v, 0) / (b - a)).toFixed(2);
    const t1 = performance.now(); plumbline.syncView(); const sync1 = performance.now() - t1;
    const t2 = performance.now(); plumbline.syncView(); const sync2 = performance.now() - t2;
    return { total, first: pick(0), avgFirst10: avg(0, Math.min(10, N)), avgLast10: avg(N - 10, N), notices: [...notices], counts: plumbline.K.query(m).counts(), sync1, sync2, T: __perf.snapshot() };
}, N);
console.log(JSON.stringify(r, null, 1), 'load', loadavg(), 'warnings', s.warnings.slice(0, 3), 'errors', s.errors.slice(0, 3));
await s.close();
