// How does the cost of one kernel verb grow with the size of the model it edits? (root model, K.draw.cuboid, 1 m boxes)
// Records every verb's time up to N boxes and prints the mean per 100; then times push/pull edits at the final size.
//   node verbcurve.mjs [N=2000]
import fs from 'node:fs';
import { open, saveJSON, summary, loadavg } from './lib.mjs';
const N = +(process.argv[2] || 2000);
const helpers = fs.readFileSync(new URL('./helpers-page.js', import.meta.url), 'utf8');
const s = await open({ query: '?empty', instrument: true });
const { page } = s; page.setDefaultTimeout(0);
await page.evaluate(helpers);
const r = await page.evaluate(async (N) => {
    const K = plumbline.K, P = __perf, next = { root: new P.Part(), defs: new Map(), insts: [] }, m = next.root.model, t = [], notices = {};
    for (let i = 0; i < N; i++) {
        const [x, y] = __h.gridPos(i, N);
        const t0 = performance.now();
        const r = await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: [[x, y, 0], [x + 1, y, 0], [x + 1, y + 1, 0], [x, y + 1, 0]] }, height: 1 });
        t.push(performance.now() - t0);
        if (!r.ok) throw new Error(r.error?.message);
        for (const n of r.notices || []) notices[n.code] = (notices[n.code] || 0) + 1;
    }
    await plumbline.ops.replaceDocument('Build', next);
    const f = __h.topFace(plumbline.doc.root), rows = [];
    for (let i = 0; i < 6; i++) rows.push(await __h.op(() => plumbline.ops.push(f, i % 2 ? -0.1 : 0.1)));
    const strip = ({ value, ...x }) => x;
    return { t, notices, push: rows.map(strip), verts: plumbline.doc.root.q.counts().vertexCount };
}, N);
const per100 = [];
for (let i = 0; i < N; i += 100) { const a = r.t.slice(i, i + 100); per100.push({ boxes: `${i + 1}-${i + a.length}`, vertsAtEnd: (i + a.length) * 8, meanVerb_ms: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1), maxVerb_ms: +Math.max(...a).toFixed(1) }); }
console.table(per100);
const col = (k) => summary(r.push.slice(1).map((x) => x[k]), 1);
console.log('push at', N, 'boxes (', r.verts, 'vertices ): total', JSON.stringify(col('total_ms')), 'kernel verb', JSON.stringify(col('kernelVerb_ms')), 'syncView', JSON.stringify(col('syncView_ms')), 'massProps', JSON.stringify(col('massProps_ms')));
console.log('notices', JSON.stringify(r.notices), 'warnings', JSON.stringify([...new Set(s.warnings)].map((w) => w.slice(0, 260))), 'errors', s.errors.slice(0, 2), 'load', loadavg());
saveJSON(`verbcurve-${N}.json`, { N, per100, push: { total_ms: col('total_ms'), kernelVerb_ms: col('kernelVerb_ms'), syncView_ms: col('syncView_ms'), massProps_ms: col('massProps_ms') }, notices: r.notices, warnings: [...new Set(s.warnings)] });
await s.close();
