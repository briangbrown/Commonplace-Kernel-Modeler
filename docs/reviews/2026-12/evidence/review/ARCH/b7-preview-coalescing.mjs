// B7: does "keep only the newest preview request" ever shed work while the mouse moves?
// For a Push/Pull drag it counts previews that ran to completion (a successful one calls buildGeo once, which
// sets one 'normal' attribute) against the mousemove events delivered, and times, per event, the script work
// that event caused: the handler plus the queue work it enqueued (the kernel dry run and the buffer build).
// Rendering (software GL here) is NOT in these times: the clock stops when the edit queue is idle again.
import { open, ft } from './ui.mjs';

async function run(label, query, prepare, p0, view, dx, dy) {
    const u = await open({ query });
    const { page, key, click, at, idle } = u;
    if (prepare) await prepare(u);
    if (view) await page.evaluate((v) => plumbline.setView(v), view);
    await page.evaluate(() => {
        const proto = plumbline.THREE.BufferGeometry.prototype, orig = proto.setAttribute;
        window.__n = { ok: 0, moves: 0, scriptMs: [], syncMs: [], tasksBetween: [] };
        proto.setAttribute = function (name, attr) { if (name === 'normal') window.__n.ok++; return orig.call(this, name, attr); };
        const mv = plumbline.tools.push.move;
        plumbline.tools.push.move = function (ev) { const t = performance.now(); const r = mv.call(this, ev); window.__n.syncMs.push(performance.now() - t); window.__n.moves++; return r; };
        let t0 = 0, pending = 0;
        document.querySelector('#view canvas').addEventListener('pointermove', () => { t0 = performance.now(); window.__n.tasksBetween.push(pending); pending++; }, true);
        // bubble phase on document: runs after the app's own handler on the canvas has enqueued its preview
        document.addEventListener('pointermove', () => { const t = t0; plumbline.idle().then(() => { window.__n.scriptMs.push(performance.now() - t); pending--; }); });
    });
    await key('p');
    await click(p0);
    const armed = await page.evaluate(() => !!plumbline.tools.push.s);
    const s = await at(p0);
    await page.evaluate(() => { Object.assign(window.__n, { ok: 0, moves: 0, scriptMs: [], syncMs: [], tasksBetween: [] }); });
    const N = 40;
    await page.mouse.move(s.x + dx, s.y + dy, { steps: N });
    await idle();
    const r = await page.evaluate(async () => {
        const n = window.__n, med = (xs) => +xs.slice().sort((a, b) => a - b)[Math.floor(xs.length / 2)].toFixed(1), max = (xs) => +Math.max(...xs).toFixed(1);
        // the dry run alone, same face, 20 distances
        const { K } = plumbline, c = plumbline.ctx(), s = plumbline.tools.push.s, dry = [];
        for (let i = 1; i <= 20; i++) { const t = performance.now(); await K.offset(c.part.model, { mode: 'push', faceIds: [s.faceId], distance: 0.05 * i }, { dryRun: true }); dry.push(performance.now() - t); }
        return { toolMoveCalls: n.moves, previewsRunToCompletion: n.ok, previewStillPendingWhenNextEventArrived: n.tasksBetween.filter((v) => v > 0).length,
            handlerOwnMedianMs: med(n.syncMs), scriptPerEventMedianMs: med(n.scriptMs), scriptPerEventMaxMs: max(n.scriptMs), dryRunAloneMedianMs: med(dry), faces: c.part.q.counts().faceCount };
    });
    await key('Escape');
    console.log(label, JSON.stringify({ armed, mousemoveEventsSent: N, ...r }), 'errors:', u.errors.length);
    await u.close();
}
await run('box 4x4x4, top face pulled up:      ', '?empty', (u) => u.boxFromOrigin(4, 4, 4), ft(2, 2, 4), null, 0, -150);
await run('sample walls, front wall pulled out: ', '?sample', null, ft(5.6, 0, 1.5), 'front', 0, 150);
