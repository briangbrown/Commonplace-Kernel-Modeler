// Probe 4: growth of a saved file with editing (ghost carriers, `since`), what a group cut from the
// sample costs, whether ghosts can be dropped, how local a diff is, and color in STEP export.
// Run: node probe4.mjs
import { K, FT, newModel, must, rect, kmat, Matrix4, sampleBuilding, serializeLikeApp, boxes } from './shapes.mjs';
const bytes = (o) => JSON.stringify(o).length;
const reload = (m) => K.loadModel(JSON.parse(JSON.stringify(K.saveModel(m))), { tolerances: 'keep' }).model;
const ghosts = (d) => (d.mesh.carriers || []).filter((c) => c.ghost).length;

// --- A. an editing session on one reloaded model: the model ends as it began, the file does not
{
    let m = newModel();
    must(await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(0, 0, 4, 3, 0) }, height: 2.5 }), 'box');
    m = reload(m);
    const q = K.query(m), top = q.faceIds().find((f) => q.face(f).normal[2] > 0.9);
    const start = K.saveModel(m);
    console.log('A. start: faces', q.counts().faceCount, '| bytes', bytes(start), '| carriers', start.mesh.carriers.length, '| ghosts', ghosts(start));
    const log = [];
    for (let i = 1; i <= 200; i++) {
        // push the top up, then back down: the same solid afterwards
        must(await K.offset(m, { mode: 'push', faceIds: [top], distance: 0.25 }), 'up');
        must(await K.offset(m, { mode: 'push', faceIds: [top], distance: -0.25 }), 'down');
        if ([1, 10, 50, 100, 200].includes(i)) { const s = K.saveModel(m); log.push({ pushPairs: i, faces: q.counts().faceCount, bytes: bytes(s), mesh: bytes(s.mesh), since: bytes(s.since), edits: s.since.edits?.length, carriers: s.mesh.carriers.length, ghosts: ghosts(s) }); }
    }
    console.table(log);
    // window cut and filled back by undo-free means: draw a rectangle on a wall, erase it
    const before = bytes(K.saveModel(m));
    for (let i = 0; i < 50; i++) {
        const r = must(await K.draw.rectangle(m, { corners: [[1, 0, 1], [2, 0, 1], [2, 0, 2], [1, 0, 2]] }), 'rect');
        const qq = K.query(m), inner = r.created.faces[0];
        const eids = [...new Set(qq.face(inner).edgeIds.map((e) => qq.edgeIdOf(e)))];
        must(await K.erase(m, { entityIds: eids }), 'erase');
    }
    const s = K.saveModel(m);
    console.log('A. then 50 rectangles drawn on a wall and erased: faces', q.counts().faceCount, '| bytes', before, '->', bytes(s), '| per draw+erase', Math.round((bytes(s) - before) / 50), 'B | carriers', s.mesh.carriers.length, 'ghosts', ghosts(s));
    // can the ghosts and the lineage be dropped by the host?
    const slim = JSON.parse(JSON.stringify(s));
    delete slim.since; delete slim.version;
    const live = new Set([...(slim.mesh.carrierOfFace || []), ...(slim.mesh.carrierOfHalfEdge || [])].map((r) => r.carrier));
    const into = new Set(slim.mesh.carriers.filter((c) => !c.ghost && c.into).map((c) => c.into));
    slim.mesh.carriers = slim.mesh.carriers.filter((c) => !c.ghost);
    const L = K.loadModel(slim, { tolerances: 'keep' });
    console.log('A. same save without `since`, `version` and ghost carriers:', bytes(slim), 'bytes | loads', L.ok, L.ok ? '| validate problems ' + K.validate(L.model).problems.length + ' | counts ' + JSON.stringify(K.query(L.model).counts()) : L.error?.message);
    if (L.ok) { const e = await K.offset(L.model, { mode: 'push', faceIds: [top], distance: 0.5 }); console.log('A. an edit on the slimmed model: ok', e.ok, '| volume', K.query(L.model).massProperties()?.volume?.toFixed(3), '(expect 36.000)'); }
    console.log('A. non-ghost carriers that are not referenced by a face or half-edge row:', slim.mesh.carriers.filter((c) => !live.has(c.id) && !into.has(c.id)).length, 'of', slim.mesh.carriers.length);
}

// --- B. a group cut from the sample's walls, the way the app does it (clone, erase the rest)
{
    const doc = await sampleBuilding();
    const root = doc.root.model, q = K.query(root);
    const pick = q.faceIds().slice(0, 1);
    const c = root.clone(), qc = K.query(c);
    must(await K.erase(c, { entityIds: qc.faceIds().filter((f) => !pick.includes(f)) }), 'erase');
    const keepE = new Set(qc.face(pick[0]).edgeIds.map((e) => qc.edgeIdOf(e)));
    const loose = qc.edgeIds().filter((e) => !keepE.has(e));
    if (loose.length) must(await K.erase(c, { entityIds: loose }), 'erase');
    const s = K.saveModel(c);
    console.log('\nB. sample walls: faces', q.counts().faceCount, 'bytes', bytes(K.saveModel(root)), '| a one-face group cut from them: faces', qc.counts().faceCount, 'edges', qc.counts().edgeCount, '| bytes', bytes(s), '| carriers', s.mesh.carriers.length, 'ghosts', ghosts(s), '| carriers bytes', bytes(s.mesh.carriers));
    const sroot = K.saveModel(root);
    console.log('B. sample walls as built: carriers', sroot.mesh.carriers.length, 'for', q.counts().faceCount, 'faces | ghosts', ghosts(sroot), '| carriers bytes', bytes(sroot.mesh.carriers), 'of', bytes(sroot));
}

// --- C. how local is the change in the file after one small edit? (pretty-printed, line diff)
{
    const m = await boxes(50);
    const q = K.query(m);
    const a = K.saveModel(m);
    must(await K.offset(m, { mode: 'push', faceIds: [q.faceIds().find((f) => q.face(f).normal[2] > 0.9)], distance: 0.1 }), 'push');
    const b = K.saveModel(m);
    const la = JSON.stringify(a.mesh, null, 1).split('\n'), lb = JSON.stringify(b.mesh, null, 1).split('\n');
    const sa = new Set(la); let changed = 0; for (const l of lb) if (!sa.has(l)) changed++;
    console.log('\nC. 50 boxes, one face pushed 0.1: pretty-printed lines', la.length, '->', lb.length, '| lines not in the earlier save', changed, `(${(changed / lb.length * 100).toFixed(2)}%)`);
    console.log('C. minified, the app\'s file is one line:', JSON.stringify(a).split('\n').length, 'line(s)');
    const va = a.mesh.vertices.map((v) => v.id), vb = b.mesh.vertices.map((v) => v.id);
    console.log('C. record order kept for the records both saves hold:', JSON.stringify(vb.filter((id) => va.includes(id))) === JSON.stringify(va.filter((id) => vb.includes(id))));
    // number formatting
    const p = newModel(); must(await K.draw.rectangle(p, { corners: [[0, 0, 0], [16 * FT, 0, 0], [16 * FT, 12 * FT, 0], [0, 12 * FT, 0]] }), 'r');
    console.log('C. how feet are stored (meters, full doubles):', JSON.stringify(K.saveModel(p).mesh.vertices.map((v) => v.position)));
}

// --- D. face color and STEP export
{
    const { writeStep } = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel-step/index.js');
    const m = newModel();
    must(await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(0, 0, 1, 1, 0) }, height: 1 }), 'box');
    const plain = writeStep([{ model: m, name: 'Box' }], { name: 'x' });
    const d = JSON.parse(JSON.stringify(K.saveModel(m))); for (const f of d.mesh.faces) f.color = '#a8482e';
    const colored = writeStep([{ model: K.loadModel(d, { tolerances: 'keep' }).model, name: 'Box' }], { name: 'x' });
    const count = (t, w) => (t.match(new RegExp(w, 'g')) || []).length;
    console.log('\nD. STEP of a box whose colors live only in the app\'s map: COLOUR_RGB', count(plain.text, 'COLOUR_RGB'), 'STYLED_ITEM', count(plain.text, 'STYLED_ITEM'), '| bytes', plain.text.length);
    console.log('D. STEP of the same box with `color` on its kernel face records: COLOUR_RGB', count(colored.text, 'COLOUR_RGB'), 'STYLED_ITEM', count(colored.text, 'STYLED_ITEM'), '| bytes', colored.text.length);
}
