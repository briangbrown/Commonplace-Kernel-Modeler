// Scaling series: one configuration per run, in a fresh browser.
//   node scale.mjs <root|inst|defs> <N>
// root: N boxes in the root model.  inst: N instances of one group definition.  defs: N definitions, one instance each.
// Boxes are 1 m cubes on a 2 m grid. Uses the instrumented app (footer.js) and helpers-page.js.
import fs from 'node:fs';
import { open, saveJSON, summary, gzipSize, brotliSize, loadavg, myDescendants, sleep } from './lib.mjs';

const variant = process.argv[2] || 'root', N = +(process.argv[3] || 10);
const helpers = fs.readFileSync(new URL('./helpers-page.js', import.meta.url), 'utf8');
const s = await open({ query: '?empty', instrument: true });
const { page, cdp } = s;
page.setDefaultTimeout(0);
await page.evaluate(helpers);
const R = { variant, N, when: new Date().toISOString(), load: {} };
const mark = (k) => { R.load[k] = loadavg(); };
const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); await sleep(50); await cdp.send('HeapProfiler.collectGarbage'); const h = await cdp.send('Runtime.getHeapUsage'); return { jsHeapUsed: h.usedSize, arrayBuffers: h.backingStorageSize, embedder: h.embedderHeapUsedSize }; };
const rss = () => {
    for (const pid of myDescendants()) {
        try { const cmd = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8'); if (!cmd.includes('--type=renderer')) continue; const m = fs.readFileSync(`/proc/${pid}/status`, 'utf8').match(/VmRSS:\s+(\d+) kB/); return +m[1] * 1024; } catch { /* gone */ }
    }
    return null;
};
const S = (a, d = 2) => summary(a, d);
const log = (...a) => console.log(`[${variant} ${N}]`, ...a);

try {
    R.heap_empty = await heap(); R.rss_empty = rss();

    // 1. build
    mark('build');
    R.build = await page.evaluate(([v, n]) => __h.build(v, n), [variant, N]);
    R.counts = await page.evaluate(() => __h.counts());
    log('built', JSON.stringify(R.counts), 'kernel', R.build.kernelBuild_ms.toFixed(0), 'ms; first syncView', R.build.firstSyncView_ms?.toFixed(0), 'ms');
    R.heap_built = await heap(); R.rss_built = rss();

    // 2. scene / renderer
    R.render = await page.evaluate(() => __h.renderInfo());
    R.renderTimes_ms = S(await page.evaluate(() => __h.renderTimes(8)));
    log('render', JSON.stringify(R.render), 'render() ms', JSON.stringify(R.renderTimes_ms));

    // 3. tessellation
    mark('tess');
    const tess = await page.evaluate(() => __h.tessellate(5));
    R.tessellate = { partFaces: tess.partFaces, clone_ms: S(tess.clone_ms), fullFrame_ms: S(tess.fullFrame_ms), unchangedFrame_ms: S(tess.unchangedFrame_ms), buildGeoFromFrame_ms: S(tess.buildGeoFromFrame_ms) };
    log('tessellate', JSON.stringify(R.tessellate));

    // 4. a one-face edit (push the top of one box by 0.1 m), then undo, redo
    mark('edit');
    const edit = await page.evaluate(async (variant) => {
        if (variant !== 'root') { plumbline.state.editInst = plumbline.doc.insts[0]; __perf.syncView(); }
        const f = __h.topFace(plumbline.ctx().part);
        const push = [], undo = [], redo = [];
        for (let i = 0; i < 8; i++) push.push(await __h.op(() => plumbline.ops.push(f, 0.1)));
        for (let i = 0; i < 8; i++) undo.push(await __h.op(() => plumbline.undo()));
        for (let i = 0; i < 8; i++) redo.push(await __h.op(() => plumbline.redo()));
        return { push, undo, redo, face: f };
    }, variant);
    const col = (rows, k) => rows.map((r) => r[k]);
    const opSummary = (rows) => ({
        ok: rows.every((r) => r.ok), first_total_ms: +rows[0].total_ms.toFixed(1),
        total_ms: S(col(rows.slice(1), 'total_ms')), syncView_ms: S(col(rows.slice(1), 'syncView_ms')), kernelVerb_ms: S(col(rows.slice(1), 'kernelVerb_ms')),
        tessellate_ms: S(col(rows.slice(1), 'tessellate_ms')), buildGeo_ms: S(col(rows.slice(1), 'buildGeo_ms')), updatePanel_ms: S(col(rows.slice(1), 'updatePanel_ms')),
        massProps_ms: S(col(rows.slice(1), 'massProps_ms')), fitShadow_ms: S(col(rows.slice(1), 'fitShadow_ms')), selOverlay_ms: S(col(rows.slice(1), 'selOverlay_ms')),
        txUndo_ms: S(col(rows.slice(1), 'txUndo_ms')), txRedo_ms: S(col(rows.slice(1), 'txRedo_ms')), buildGeo_calls: rows[1].buildGeo_calls,
    });
    R.push = opSummary(edit.push); R.undo = opSummary(edit.undo); R.redo = opSummary(edit.redo);
    log('push', JSON.stringify(R.push.total_ms), 'sync', JSON.stringify(R.push.syncView_ms), 'kernel', JSON.stringify(R.push.kernelVerb_ms));
    log('undo', JSON.stringify(R.undo.total_ms), 'redo', JSON.stringify(R.redo.total_ms));

    // 5. memory held by undo steps: heap after 1 more push, then after 20 more
    const h0 = await heap();
    await page.evaluate((f) => plumbline.ops.push(f, 0.1), edit.face);
    const h1 = await heap();
    await page.evaluate(async (f) => { for (let i = 0; i < 20; i++) await plumbline.ops.push(f, 0.1); }, edit.face);
    const h21 = await heap();
    R.undoMemory = { before: h0, after1: h1, after21: h21, perStep_jsHeap_bytes: Math.round((h21.jsHeapUsed - h1.jsHeapUsed) / 20), perStep_arrayBuffer_bytes: Math.round((h21.arrayBuffers - h1.arrayBuffers) / 20),
        step1_jsHeap_bytes: h1.jsHeapUsed - h0.jsHeapUsed, step1_arrayBuffer_bytes: h1.arrayBuffers - h0.arrayBuffers, undoStack: await page.evaluate(() => plumbline.history.undo.length) };
    log('undo memory per step', R.undoMemory.perStep_jsHeap_bytes, 'heap bytes +', R.undoMemory.perStep_arrayBuffer_bytes, 'buffer bytes');

    // 6. moving one instance (no geometry changes at all)
    await page.evaluate(() => { plumbline.state.editInst = null; __perf.syncView(); });
    if (variant !== 'root') {
        const mv = await page.evaluate(async () => {
            const inst = plumbline.doc.insts[plumbline.doc.insts.length - 1], rows = [];
            for (let i = 0; i < 8; i++) rows.push(await __h.op(() => plumbline.ops.transform('Move', { insts: [inst] }, new plumbline.THREE.Matrix4().makeTranslation(0, 0, i % 2 ? -0.5 : 0.5))));
            return rows;
        });
        R.moveInstance = opSummary(mv);
        log('move one instance', JSON.stringify(R.moveInstance.total_ms), 'sync', JSON.stringify(R.moveInstance.syncView_ms));
    }

    // 6b. the cost of adding one more box through the app's own operations at this size (then undone)
    mark('marginal');
    const mg = await page.evaluate((v) => __h.marginal(v, 4), variant);
    R.marginal = {};
    for (const key of Object.keys(mg[0])) {
        const rows = mg.map((r) => r[key]);
        R.marginal[key] = { ok: rows.every((r) => r.ok), first_total_ms: +rows[0].total_ms.toFixed(1), total_ms: S(rows.slice(1).map((r) => r.total_ms)), syncView_ms: S(rows.slice(1).map((r) => r.syncView_ms)),
            kernelVerb_ms: S(rows.slice(1).map((r) => r.kernelVerb_ms)), isolate_ms: S(rows.slice(1).map((r) => r.isolate_ms)), updatePanel_ms: S(rows.slice(1).map((r) => r.updatePanel_ms)), buildGeo_ms: S(rows.slice(1).map((r) => r.buildGeo_ms)) };
    }
    log('marginal', JSON.stringify(Object.fromEntries(Object.entries(R.marginal).map(([k, v]) => [k, v.total_ms]))));

    // 7. inference and picking (root context, Iso view fitted to the model)
    mark('infer');
    R.heap_beforeInfer = await heap();
    const inf = await page.evaluate(() => {
        plumbline.setView('iso');
        const pts = __h.grid(), P = __perf, V3 = plumbline.THREE.Vector3;
        __perf.syncView();                                         // as after any commit: every snap cache is stale
        let t = performance.now(); P.infer(pts[17][0], pts[17][1]); const firstAfterEdit = performance.now() - t;
        const plain = __h.sweep((x, y) => P.infer(x, y), 3, pts);
        const from = new V3(0.5, 0.5, 1);
        const rubber = __h.sweep((x, y) => P.infer(x, y, { from }), 3, pts);
        const pick = __h.sweep((x, y) => P.pickWorld(P.rayAt(x, y)), 3, pts);
        const ent = __h.sweep((x, y) => P.pickEntity(x, y), 3, pts);
        const types = {}; for (const [x, y] of pts) { const r = P.infer(x, y); types[r.type] = (types[r.type] || 0) + 1; }
        return { firstAfterEdit, plain, rubber, pick, ent, breakdown: __h.inferBreakdown(undefined, pts), breakdownFrom: __h.inferBreakdown({ from }, pts), types, points: pts.length };
    });
    R.infer = { firstAfterCommit_ms: +inf.firstAfterEdit.toFixed(1), perCall_ms: S(inf.plain.calls), withRubberLine_perCall_ms: S(inf.rubber.calls), breakdown_perCall: inf.breakdown, breakdownFrom_perCall: inf.breakdownFrom, snapTypesHit: inf.types, points: inf.points };
    R.pick = { pickWorld_perCall_ms: S(inf.pick.calls), pickWorld_passMean_ms: S(inf.pick.passMean, 3), pickEntity_perCall_ms: S(inf.ent.calls), pickEntity_passMean_ms: S(inf.ent.passMean, 3) };
    R.heap_afterInfer = await heap();
    log('infer per call', JSON.stringify(R.infer.perCall_ms), 'first after commit', R.infer.firstAfterCommit_ms, 'pickWorld', JSON.stringify(R.pick.pickWorld_passMean_ms));

    // 8. real pointer moves (Line tool: infer per move; Push/Pull tool: hover pick per move)
    const box = await page.evaluate(() => { const b = document.querySelector('#view').getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; });
    const sweepMouse = async (tool) => {
        await page.evaluate((t) => { plumbline.setTool(t); __perf.reset(); }, tool);
        const n = 40;
        for (let i = 0; i < n; i++) await page.mouse.move(box.x + box.w * (0.15 + 0.7 * i / (n - 1)), box.y + box.h * (0.3 + 0.4 * i / (n - 1)));
        await sleep(100);
        return page.evaluate(() => __perf.snapshot());
    };
    const tl = await sweepMouse('line'), tp = await sweepMouse('push');
    R.mouseMove = {
        lineTool: { moves: tl.infer?.n, infer_mean_ms: tl.infer ? +(tl.infer.ms / tl.infer.n).toFixed(2) : null, infer_max_ms: tl.infer ? +tl.infer.max.toFixed(1) : null, pickWorld_calls_perMove: tl.pickWorld ? +(tl.pickWorld.n / tl.infer.n).toFixed(1) : null },
        pushTool: { moves: tp.pickEntity?.n, pickEntity_mean_ms: tp.pickEntity ? +(tp.pickEntity.ms / tp.pickEntity.n).toFixed(2) : null, pickEntity_max_ms: tp.pickEntity ? +tp.pickEntity.max.toFixed(1) : null },
    };
    await page.evaluate(() => plumbline.setTool('select'));
    log('mouse', JSON.stringify(R.mouseMove));

    // 9. serialize, autosave
    mark('save');
    const ser = await page.evaluate(() => {
        const a = [], b = []; let text = '';
        for (let i = 0; i < 5; i++) { let t = performance.now(); const o = plumbline.serialize(); a.push(performance.now() - t); t = performance.now(); text = JSON.stringify(o); b.push(performance.now() - t); }
        const au = [];
        for (let i = 0; i < 5; i++) { const t = performance.now(); plumbline.autosaveNow(); au.push(performance.now() - t); }
        const stored = localStorage.getItem('plumbline.autosave.v1');
        return { serialize: a, stringify: b, autosave: au, chars: text.length, storedChars: stored ? stored.length : 0 };
    });
    const text = await page.evaluate(() => JSON.stringify(plumbline.serialize()));
    R.save = { serialize_ms: S(ser.serialize), stringify_ms: S(ser.stringify), autosaveNow_ms: S(ser.autosave), json_chars: ser.chars, json_utf8_bytes: Buffer.byteLength(text), json_gzip_bytes: gzipSize(text), json_brotli_bytes: brotliSize(text),
        autosaveStoredChars: ser.storedChars, autosaveFits: Math.abs(ser.storedChars - ser.chars) < 64, warnings: s.warnings.filter((w) => /Autosave/.test(w)).length };
    const doc0 = JSON.parse(text);
    R.save.breakdown = { root_mesh_chars: JSON.stringify(doc0.root.mesh).length, defs_chars: JSON.stringify(doc0.defs).length, insts_chars: JSON.stringify(doc0.insts).length,
        rootKeys: Object.keys(doc0.root.mesh), hasSince: !!doc0.root.mesh.since || doc0.defs.some((d) => d.mesh.since) };
    log('save', JSON.stringify({ ...R.save, breakdown: undefined }));

    // 10. open the same document from text
    mark('open');
    const opn = await page.evaluate(async (text) => {
        const parse = [], rows = [];
        for (let i = 0; i < 3; i++) { const t = performance.now(); JSON.parse(text); parse.push(performance.now() - t); }
        for (let i = 0; i < 3; i++) { __perf.reset(); const t = performance.now(); const r = await plumbline.openText(text); const total = performance.now() - t; const T = __perf.snapshot(); rows.push({ ok: !!r, total, deserialize: T.deserializeDoc?.ms ?? 0, syncView: T.syncView?.ms ?? 0, tess: T['K.tessellate.frame']?.ms ?? 0 }); }
        return { parse, rows };
    }, text);
    R.open = { ok: opn.rows.every((r) => r.ok), jsonParse_ms: S(opn.parse), total_ms: S(opn.rows.map((r) => r.total)), deserializeDoc_ms: S(opn.rows.map((r) => r.deserialize)), syncView_ms: S(opn.rows.map((r) => r.syncView)), tessellate_ms: S(opn.rows.map((r) => r.tess)) };
    R.heap_afterOpens = await heap(); R.rss_afterOpens = rss();
    R.render_afterOpens = await page.evaluate(() => __h.renderInfo());
    log('open', JSON.stringify(R.open));

    // 11. reload: restore from the autosave (new document, same browser context)
    mark('reload');
    await page.evaluate(() => plumbline.autosaveNow());
    const fits = await page.evaluate((n) => { const v = localStorage.getItem('plumbline.autosave.v1'); return !!v && Math.abs(v.length - n) < 64 * 1024; }, ser.chars);
    const runs = [];
    for (let i = 0; i < 3; i++) {
        await page.goto(s.base);
        await page.evaluate(() => window.plumbline.ready);
        runs.push(await page.evaluate(() => {
            const m = Object.fromEntries(performance.getEntriesByType('mark').map((x) => [x.name.replace('perf:', ''), x.startTime]));
            return { ready: m.ready, kernelLoaded: m['kernel-loaded'], restore: m['syncView1-start'] - m['kernel-loaded'], deserialize: __perf.T.deserializeDoc?.ms ?? 0, syncView1: m['syncView1-end'] - m['syncView1-start'],
                status: document.querySelector('#status').textContent, faces: plumbline.stats().counts.faceCount, groups: plumbline.doc.insts.length, firstRender: __perf.renders[0] ? __perf.renders[0][1] : null };
        }));
    }
    R.reload = { autosaveFit: fits, status: runs[0].status, groups: runs[0].groups, ready_ms: S(runs.map((r) => r.ready), 0), restore_ms: S(runs.map((r) => r.restore), 0), deserializeDoc_ms: S(runs.map((r) => r.deserialize), 0), syncView_ms: S(runs.map((r) => r.syncView1), 0) };
    log('reload', JSON.stringify(R.reload));
    R.errors = s.errors.slice(0, 5); R.warnings = [...new Set(s.warnings)].slice(0, 5);
} catch (e) {
    R.failed = String(e && e.stack || e);
    log('FAILED', R.failed);
}
saveJSON(`scale-${variant}-${N}.json`, R);
await s.close();
