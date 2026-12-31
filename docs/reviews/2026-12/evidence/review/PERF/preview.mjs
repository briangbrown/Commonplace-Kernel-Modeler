// What one preview costs while dragging (app.js section 4 requestPreview; Push/Pull at app.js:1799, Move at app.js:1437).
// Root model of N boxes. (1) the pieces of one Push/Pull preview and one Move preview, called directly, 7 times each;
// (2) a real Push/Pull drag of 40 pointer moves 16 ms apart: how many previews ran, and how long the queue took to drain.
//   node preview.mjs <N> [N ...]
import fs from 'node:fs';
import { open, saveJSON, summary, sleep, loadavg } from './lib.mjs';
const helpers = fs.readFileSync(new URL('./helpers-page.js', import.meta.url), 'utf8');
const out = {};
for (const N of process.argv.slice(2).map(Number)) {
    const s = await open({ query: '?empty', instrument: true });
    const { page } = s; page.setDefaultTimeout(0);
    await page.evaluate(helpers);
    const file = new URL(`./out/doc-root-${N}.json`, import.meta.url);
    if (fs.existsSync(file)) await page.evaluate((t) => plumbline.openText(t), fs.readFileSync(file, 'utf8')); else await page.evaluate((n) => __h.build('root', n), N);
    await page.evaluate(() => { plumbline.setView('iso'); return plumbline.idle(); });
    const direct = await page.evaluate(async () => {
        const K = plumbline.K, P = __perf, c = plumbline.ctx(), m = c.part.model, f = __h.topFace(c.part), now = () => performance.now();
        const push = { dryRun: [], frame: [], show: [], total: [] }, move = { plan: [], frame: [], show: [], total: [] };
        for (let i = 0; i < 8; i++) {
            const t0 = now(); const r = await K.offset(m, { mode: 'push', faceIds: [f], distance: 0.1 + i * 0.01 }, { dryRun: true });
            const t1 = now(); const fr = r.value.frame; const t2 = now(); P.showPreviewFrame(fr, c); const t3 = now();
            if (!r.ok) throw new Error('dry run refused');
            if (i) { push.dryRun.push(t1 - t0); push.frame.push(t2 - t1); push.show.push(t3 - t2); push.total.push(t3 - t0); }
        }
        P.clearPreview();
        for (let i = 0; i < 8; i++) {
            const mat = new plumbline.THREE.Matrix4().makeTranslation(0, 0, 0.1 + i * 0.01);
            const t0 = now(); const plan = K.planTransform(m, { entityIds: [f], matrix: { elements: Array.from(mat.elements) } }, { bend: 'fold' });
            const t1 = now(); const fr = plan.preview ? K.tessellate(plan.preview).frame({ curvature: false, faceDebug: false }) : null; const t2 = now(); if (fr) P.showPreviewFrame(fr, c); const t3 = now();
            if (i) { move.plan.push(t1 - t0); move.frame.push(t2 - t1); move.show.push(t3 - t2); move.total.push(t3 - t0); }
            if (i === 1) move.ok = plan.ok !== false && !!plan.preview;
        }
        P.clearPreview();
        const w = plumbline.screenOf((() => { const q = c.part.q, o = q.face(f).outline.map((v) => q.position(v)); return [0, 1, 2].map((k) => o.reduce((a, p) => a + p[k] / o.length, 0)); })());
        return { push, move, screen: w, faces: c.part.q.counts().faceCount };
    });
    const S = (a) => summary(a, 1);
    const R = out[N] = { faces: direct.faces,
        pushPreview: { dryRun_ms: S(direct.push.dryRun), readFrame_ms: S(direct.push.frame), showPreviewFrame_ms: S(direct.push.show), total_ms: S(direct.push.total) },
        movePreview: { ok: direct.move.ok, planTransform_ms: S(direct.move.plan), tessellatePreview_ms: S(direct.move.frame), showPreviewFrame_ms: S(direct.move.show), total_ms: S(direct.move.total) } };
    // real drag
    const vr = await page.evaluate(() => { const b = document.querySelector('#view').getBoundingClientRect(); return { x: b.left, y: b.top }; });
    const x = vr.x + direct.screen.x, y = vr.y + direct.screen.y;
    await page.evaluate(() => plumbline.setTool('push'));
    await page.mouse.move(x, y); await page.mouse.click(x, y); await sleep(150);
    const armed = await page.evaluate(() => !!plumbline.tools.push.s);
    await page.evaluate(() => { __perf.reset(); window.__drag = { t0: performance.now() }; });
    const n = 40, tStart = Date.now();
    for (let i = 0; i < n; i++) { await page.mouse.move(x + 1, y - 3 - i * 3); await sleep(16); }
    const movesWall = Date.now() - tStart;
    const drain = await page.evaluate(async () => { const t = performance.now(); await plumbline.idle(); return { drain: performance.now() - t, sinceStart: performance.now() - window.__drag.t0, T: __perf.snapshot() }; });
    R.drag = { armed, pointerMoves: n, movesWall_ms: movesWall, previewsShown: drain.T.showPreviewFrame?.n ?? 0, showPreviewFrame_total_ms: +(drain.T.showPreviewFrame?.ms ?? 0).toFixed(0), infer_total_ms: +(drain.T.infer?.ms ?? 0).toFixed(0),
        queueDrainAfterLastMove_ms: +drain.drain.toFixed(0), dragStartToLastPreview_ms: +drain.sinceStart.toFixed(0), framesRendered: drain.T['renderer.render']?.n ?? 0, load: loadavg() };
    await page.keyboard.press('Escape');
    // (3) a pointer stream that does not wait for the app: one synthetic pointermove every 16 ms for 2 s (as a real mouse sends them)
    await page.mouse.move(x, y); await page.mouse.click(x, y); await sleep(150);
    const stream = await page.evaluate(async ([x, y]) => {
        const canvas = document.querySelector('#view canvas'), long = [];
        const po = new PerformanceObserver((l) => { for (const e of l.getEntries()) long.push(e.duration); }); po.observe({ entryTypes: ['longtask'] });
        __perf.reset();
        let sent = 0, handled = 0; const t0 = performance.now();
        canvas.addEventListener('pointermove', () => { handled++; });
        await new Promise((res) => { const id = setInterval(() => {
            if (performance.now() - t0 > 2000) { clearInterval(id); res(); return; }
            sent++; canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: x + 1, clientY: y - 3 - (sent % 60) * 2, bubbles: true, pointerId: 1, pointerType: 'mouse', buttons: 0 }));
        }, 16); });
        const tEnd = performance.now(); await plumbline.idle(); const drained = performance.now();
        await new Promise((r) => setTimeout(r, 50)); po.disconnect();
        const T = __perf.snapshot();
        return { armed: !!plumbline.tools.push.s, window_ms: tEnd - t0, sent, previewsShown: T.showPreviewFrame?.n ?? 0, inferCalls: T.infer?.n ?? 0, infer_ms: T.infer?.ms ?? 0, drainAfterLast_ms: drained - tEnd, framesRendered: T['renderer.render']?.n ?? 0,
            longTasks: long.length, longestTask_ms: long.length ? Math.max(...long) : 0, longTaskTotal_ms: long.reduce((a, b) => a + b, 0) };
    }, [x, y]);
    R.stream = { armed: stream.armed, window_ms: +stream.window_ms.toFixed(0), eventsSent: stream.sent, idealEvents: Math.round(2000 / 16), previewsShown: stream.previewsShown, inferCalls: stream.inferCalls, infer_ms: +stream.infer_ms.toFixed(0),
        drainAfterLast_ms: +stream.drainAfterLast_ms.toFixed(0), framesRendered: stream.framesRendered, longTasks: stream.longTasks, longestTask_ms: +stream.longestTask_ms.toFixed(0), longTaskTotal_ms: +stream.longTaskTotal_ms.toFixed(0) };
    await page.keyboard.press('Escape');
    console.log(N, JSON.stringify(R));
    await s.close();
}
saveJSON('preview.json', out);
