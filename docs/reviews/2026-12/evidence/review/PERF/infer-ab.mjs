// Experiment (nothing in the repository is changed): how much of the per-pointer-move inference cost is the
// two per-point calls the CPU profile names, viewSize() (reads clientWidth/clientHeight) and camBasis()?
// Variant A: app.js as committed.  Variant B: the same file with viewSize() cached until the view resizes.
// Variant C: B plus the camera forward vector in project() cached per camera angle.
// The patched text is served from memory by lib.mjs (`extra`); results are compared point by point.
//   node infer-ab.mjs root-1000 [defs-1000 ...]
import fs from 'node:fs';
import { open, saveJSON, summary, sleep } from './lib.mjs';
const src = fs.readFileSync(process.env.PLUMBLINE + '/app.js', 'utf8');
const A1 = `const viewSize = () => ({ w: viewEl.clientWidth || 1, h: viewEl.clientHeight || 1 });`;
const B1 = `let __vs = null; new ResizeObserver(() => { __vs = null; }).observe(viewEl);\nconst viewSize = () => (__vs || (__vs = { w: viewEl.clientWidth || 1, h: viewEl.clientHeight || 1 }));`;
const A2 = `const behind = p.clone().sub(cam.pos).dot(camBasis().d) <= camera.near;`;
const B2 = `const behind = p.clone().sub(cam.pos).dot(__fwd()) <= camera.near;`;
const B2def = `let __f = null; const __fwd = () => { if (!__f || __f.yaw !== cam.yaw || __f.pitch !== cam.pitch) __f = { yaw: cam.yaw, pitch: cam.pitch, d: camBasis().d }; return __f.d; };\n`;
if (!src.includes(A1) || !src.includes(A2)) throw new Error('the lines to patch were not found');
const variants = { A: null, B: src.replace(A1, B1), C: src.replace(A1, B1).replace(A2, B2).replace('function rayAt(x, y) {', B2def + 'function rayAt(x, y) {') };
const out = {};
for (const name of process.argv.slice(2)) {
    const text = fs.readFileSync(new URL(`./out/doc-${name}.json`, import.meta.url), 'utf8');
    out[name] = {};
    let ref = null;
    for (const [v, patched] of Object.entries(variants)) {
        const s = await open({ query: '?empty', instrument: false, extra: patched ? { '/app.js': patched } : {} });
        const { page } = s; page.setDefaultTimeout(0);
        await page.evaluate((t) => plumbline.openText(t), text);
        await page.evaluate(() => { plumbline.setView('iso'); return plumbline.idle(); });
        const r = await page.evaluate(() => {
            const el = document.querySelector('#view'), w = el.clientWidth, h = el.clientHeight, pts = [];
            for (let j = 0; j < 5; j++) for (let i = 0; i < 7; i++) pts.push([Math.round((i + 0.5) / 7 * w), Math.round((j + 0.5) / 5 * h)]);
            for (const [x, y] of pts) plumbline.infer(x, y);                                   // warm up and fill the snap caches
            const calls = [];
            for (let k = 0; k < 4; k++) for (const [x, y] of pts) { const t = performance.now(); plumbline.infer(x, y); calls.push(performance.now() - t); }
            const res = pts.map(([x, y]) => { const s = plumbline.infer(x, y); return [s.type, s.label, +s.p.x.toFixed(9), +s.p.y.toFixed(9), +s.p.z.toFixed(9)].join(' '); });
            return { calls, res };
        });
        // real pointer moves with the Line tool, timed in the page by a pointermove listener pair
        await page.evaluate(() => {
            plumbline.setTool('line'); window.__mv = [];
            const el = document.querySelector('#view'); let t0 = 0;
            window.addEventListener('pointermove', () => { t0 = performance.now(); }, true);            // capture: before the app's handler
            el.addEventListener('pointermove', () => { window.__mv.push(performance.now() - t0); });      // after the app's handler on the same element
        });
        const box = await page.evaluate(() => { const b = document.querySelector('#view').getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; });
        for (let i = 0; i < 80; i++) await page.mouse.move(box.x + box.w * (0.12 + 0.76 * i / 79), box.y + box.h * (0.25 + 0.5 * ((i * 7) % 80) / 79));
        const mv = await page.evaluate(() => window.__mv);
        if (!ref) ref = r.res;
        out[name][v] = { infer_perCall_ms: summary(r.calls, 2), pointermoveHandler_ms: mv.length ? summary(mv.slice(5), 2) : null, moves: mv.length, sameResultsAsCommitted: JSON.stringify(ref) === JSON.stringify(r.res), errors: s.errors.slice(0, 2) };
        console.log(name, v, JSON.stringify(out[name][v]));
        await s.close();
    }
}
saveJSON('infer-ab.json', out);
