// Per-operation latency on a small model, through plumbline.ops (the same functions the tools call).
// Each operation: total time awaited, the app's view rebuild (syncView) inside it, and the rest
// (kernel verbs + transaction bookkeeping). Instrumented app; `Tx.k` is the time inside kernel verbs
// run through a transaction. PAGES fresh browsers x ITER iterations: iteration 1 of each page is the
// "first use" (cold JIT) value, the later iterations are "warm".
//   node ops.mjs [pages=5] [iterations=6]
import fs from 'node:fs';
import { open, saveJSON, summary, loadavg } from './lib.mjs';
const PAGES = +(process.argv[2] || 5), ITER = +(process.argv[3] || 6);
const helpers = fs.readFileSync(new URL('./helpers-page.js', import.meta.url), 'utf8');

const scenario = async () => {
    const { ops, THREE, doc, selection } = plumbline, H = window.__h, P = window.__perf, F = 0.3048;
    const V = (x, y, z) => new THREE.Vector3(x * F, y * F, z * F);
    const rect = (x0, y0, x1, y1, z = 0) => [V(x0, y0, z), V(x1, y0, z), V(x1, y1, z), V(x0, y1, z)];
    const out = {}, strip = (o) => { const { value, ...r } = o; return r; };
    const run = async (name, fn) => { const r = await H.op(fn); out[name] = strip(r); if (!r.ok) throw new Error(name + ' was refused: ' + document.querySelector('#status').textContent); return r.value; };
    const sel = (faces) => { selection.faces.clear(); selection.edges.clear(); selection.insts.clear(); for (const f of faces) selection.faces.add(f); };
    P.replaceNow({ root: new P.Part(), defs: new Map(), insts: [] }); P.syncView();
    const q = () => doc.root.q;

    // walls: 20' x 14' rectangle, inset 6", push the ring up 9' (the floor goes to its own group), cut a 4' x 4' window
    let r = await run('rectangle (20\' x 14\' on the ground)', () => ops.rectangle(rect(0, 0, 20, 14)));
    r = await run('inset (offset 6" inward)', () => ops.inset(r.faces[0], 0.5 * F));
    const ring = q().faceIds().find((f) => q().face(f).holes.length > 0);
    await run('push (ring up 9\', floor moved to a group)', () => ops.push(ring, 9 * F));
    out.checkWalls = plumbline.stats().volumeFt3;
    r = await run('rectangle (4\' x 4\' on a wall)', () => ops.rectangle([V(8, 0, 3), V(12, 0, 3), V(12, 0, 7), V(8, 0, 7)]));
    await run('push (cut the window through, -6")', () => ops.push(r.faces[0], -0.5 * F));
    out.checkWindow = plumbline.stats().volumeFt3;

    // a circle on the ground, pushed into a cylinder
    r = await run('circle (r 1\'-6" on the ground)', () => ops.circle(V(30, 5, 0), 1.5 * F, new THREE.Vector3(0, 0, 1), null));
    await run('push (circle up 3\')', () => ops.push(r.faces[0], 3 * F));

    // a plain box, then undo and redo of its push
    r = await run('rectangle (4\' x 4\' on the ground)', () => ops.rectangle(rect(40, 0, 44, 4)));
    const boxFace = r.faces[0];
    await run('push (rectangle up 8\')', () => ops.push(boxFace, 8 * F));
    await run('undo (the push)', () => plumbline.undo());
    await run('redo (the push)', () => plumbline.redo());

    // two overlapping groups and a subtract (4x4x8 out of 8x8x5: 280 ft3)
    sel(q().bodyOf(boxFace).faceIds);
    const a = (await run('make group (6 faces out of a 4-body model)', () => ops.makeGroup())).inst;
    r = await run('rectangle (8\' x 8\' on the ground) ', () => ops.rectangle(rect(42, -2, 50, 6)));
    await ops.push(r.faces[0], 5 * F);
    sel(q().bodyOf(r.faces[0]).faceIds);
    const b = (await ops.makeGroup()).inst;
    await run('boolean subtract (group from group)', () => ops.boolean('subtract', b, a));
    out.checkSubtract = plumbline.stats(plumbline.defOf(b).part).volumeFt3;
    await run('undo (the subtract)', () => plumbline.undo());
    await run('redo (the subtract)', () => plumbline.redo());

    // Follow Me: a 1' x 1' profile all the way around a 12' x 8' rectangle (44 ft3)
    r = await ops.rectangle(rect(60, 0, 72, 8));
    const roof = r.faces[0];
    r = await run('line (closed 4-point profile, makes a face)', () => ops.line([V(66, 0, 0), V(66, 0, 1), V(66, -1, 1), V(66, -1, 0)], true));
    const profile = r.faces[0];
    const f = q().face(roof), ringV = new Set(f.outline);
    const path = f.edgeIds.map((id) => q().edgeIdOf(id)).filter((id) => { const e = q().edge(id); return e && ringV.has(e.start) && ringV.has(e.end); });
    const fm = await run('follow me (closed 12\' x 8\' path)', () => ops.followMe(path, profile));
    out.checkFollow = plumbline.stats(plumbline.defOf(fm.inst).part).volumeFt3;
    await run('undo (the follow me)', () => plumbline.undo());
    await run('redo (the follow me)', () => plumbline.redo());

    // paint and moving a group: edits that change no geometry
    await run('paint (one face)', () => ops.paint([q().faceIds()[0]], '#4f7a8a'));
    await run('move (one group instance)', () => ops.transform('Move', { insts: [doc.insts[0]] }, new THREE.Matrix4().makeTranslation(0.3, 0, 0)));
    out.final = { rootFaces: q().counts().faceCount, groups: doc.insts.length };
    return out;
};

const all = [];
for (let p = 0; p < PAGES; p++) {
    const s = await open({ query: '?empty', instrument: true });
    await s.page.evaluate(helpers);
    for (let i = 0; i < ITER; i++) {
        const r = await s.page.evaluate(scenario);
        all.push({ page: p, iter: i, load: loadavg(), r });
        if (i === 0 && p === 0) console.log('checks: walls', r.checkWalls.toFixed(2), 'window', r.checkWindow.toFixed(2), 'subtract', r.checkSubtract.toFixed(2), 'follow', r.checkFollow.toFixed(2), JSON.stringify(r.final));
    }
    if (s.errors.length) console.log('page errors', s.errors.slice(0, 3));
    await s.close();
    process.stdout.write(`page ${p + 1}/${PAGES}\r`);
}
const names = Object.keys(all[0].r).filter((k) => typeof all[0].r[k] === 'object' && all[0].r[k].total_ms !== undefined);
const table = {};
console.log('\n' + 'operation'.padEnd(48), 'cold total min/med', ' warm total min/med', ' warm syncView min/med', ' warm rest min/med', ' Tx.k med');
for (const n of names) {
    const cold = all.filter((x) => x.iter === 0).map((x) => x.r[n]), warm = all.filter((x) => x.iter > 0).map((x) => x.r[n]);
    const col = (rows, f) => rows.map(f);
    const row = table[n] = {
        cold_total_ms: summary(col(cold, (r) => r.total_ms), 1), cold_syncView_ms: summary(col(cold, (r) => r.syncView_ms), 1),
        warm_total_ms: summary(col(warm, (r) => r.total_ms), 1), warm_syncView_ms: summary(col(warm, (r) => r.syncView_ms), 1),
        warm_rest_ms: summary(col(warm, (r) => r.total_ms - r.syncView_ms), 1), warm_kernelVerb_ms: summary(col(warm, (r) => r.kernelVerb_ms), 1),
        warm_tessellate_ms: summary(col(warm, (r) => r.tessellate_ms), 1), warm_buildGeo_ms: summary(col(warm, (r) => r.buildGeo_ms), 1), warm_updatePanel_ms: summary(col(warm, (r) => r.updatePanel_ms), 1),
        warm_massProps_ms: summary(col(warm, (r) => r.massProps_ms), 1), warm_isolate_ms: summary(col(warm, (r) => r.isolate_ms), 1), warm_bake_ms: summary(col(warm, (r) => r.bake_ms), 1),
        warm_followMeSolid_ms: summary(col(warm, (r) => r.followMeSolid_ms), 1), warm_txUndo_ms: summary(col(warm, (r) => r.txUndo_ms), 1), warm_txRedo_ms: summary(col(warm, (r) => r.txRedo_ms), 1),
        buildGeo_calls: warm[0].buildGeo_calls,
    };
    const mm = (s) => `${String(s.min).padStart(7)} /${String(s.median).padStart(7)}`;
    console.log(n.padEnd(48), mm(row.cold_total_ms), '   ', mm(row.warm_total_ms), '    ', mm(row.warm_syncView_ms), '   ', mm(row.warm_rest_ms), '  ', String(row.warm_kernelVerb_ms.median).padStart(6));
}
saveJSON('ops.json', { pages: PAGES, iterations: ITER, table, loads: all.map((x) => x.load), checks: all.map((x) => [x.r.checkWalls, x.r.checkWindow, x.r.checkSubtract, x.r.checkFollow]) });
