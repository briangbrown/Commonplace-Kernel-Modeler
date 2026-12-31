// How many kernel history steps does each verb call record? Tx.k (app.js:152-159) assumes exactly one per ok result:
// it pushes one { model } step, and Tx.rewind/redo call K.undo/K.redo once per such step (app.js:186-195).
const { K } = await import(process.env.PLUMBLINE + '/vendor.js');
await K.loadKernel?.();
// A model does not expose its history (it has no public fields), so keep the MeshHistory each model was made with;
// for a clone (which gets a history of its own) count by undoing to the bottom and redoing back.
const H = new WeakMap();
const newModel = () => { const h = new K.MeshHistory({ maxStackSize: 400 }); const m = new K.Model({ history: h }); H.set(m, h); return m; };
const depth = (x) => { if (H.has(x)) return H.get(x).undoCount(); let n = 0; while (K.undo(x)) n++; for (let i = 0; i < n; i++) K.redo(x); return n; };
const hist = (x) => ({ undoCount: () => depth(x) });
const m = newModel();
const count = () => depth(m);
const rows = [];
async function step(label, run) {
    const before = count(); let r;
    try { r = await run(); } catch (e) { rows.push({ label, threw: e.message.slice(0, 80) }); return null; }
    const d = count() - before;
    rows.push({ label, ok: !!r?.ok, steps: d, code: r?.ok ? '' : (r?.error?.code || ''), created: r?.ok ? `f${r.created?.faces?.length || 0} e${r.created?.halfEdges?.length || 0}` : '' });
    return r;
}
const q = () => K.query(m);
await step('draw.rectangle 4x4 on the ground', () => K.draw.rectangle(m, { corners: [[0, 0, 0], [4, 0, 0], [4, 4, 0], [0, 4, 0]] }));
await step('draw.rectangle, the same rectangle again', () => K.draw.rectangle(m, { corners: [[0, 0, 0], [4, 0, 0], [4, 4, 0], [0, 4, 0]] }));
await step('draw.line over an existing edge', () => K.draw.line(m, { points: [[0, 0, 0], [4, 0, 0]], closed: false }));
await step('draw.line over part of an existing edge', () => K.draw.line(m, { points: [[1, 0, 0], [3, 0, 0]], closed: false }));
await step('draw.line across the face (splits it)', () => K.draw.line(m, { points: [[2, 0, 0], [2, 4, 0]], closed: false }));
await step('draw.line, the same split line again', () => K.draw.line(m, { points: [[2, 0, 0], [2, 4, 0]], closed: false }));
await step('draw.line, a new loose edge', () => K.draw.line(m, { points: [[6, 0, 0], [8, 0, 0]], closed: false }));
await step('draw.line closed, 3 points (a triangle face)', () => K.draw.line(m, { points: [[6, 2, 0], [8, 2, 0], [7, 3, 0]], closed: true }));
await step('draw.circle r=1', () => K.draw.circle(m, { center: [12, 2, 0], radius: 1, normal: [0, 0, 1] }));
await step('draw.arcTwoPoint', () => K.draw.arcTwoPoint(m, { start: [15, 0, 0], end: [17, 0, 0], bulge: [16, 0.5, 0] }));
let f = q().faceIds()[0];
await step('offset push distance 0', () => K.offset(m, { mode: 'push', faceIds: [f], distance: 0 }));
await step('offset push distance 1', () => K.offset(m, { mode: 'push', faceIds: [f], distance: 1 }));
f = q().faceIds().find((id) => q().face(id)?.flat);
await step('offset inset 0', () => K.offset(m, { mode: 'inset', faceIds: [f], distance: 0 }));
await step('offset inset 0.2', () => K.offset(m, { mode: 'inset', faceIds: [f], distance: 0.2 }));
const I = { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] };
const T = { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0.5, 1] };
const top = q().faceIds().find((id) => { const fc = q().face(id); return fc?.flat && fc.normal && Math.abs(fc.normal[2] ?? fc.normal.z) > 0.9; }) || q().faceIds()[0];
await step('transformEntities, identity matrix', () => K.transformEntities(m, { entityIds: [top], matrix: I }, { bend: 'fold' }));
await step('transformEntities, move 0.5 up', () => K.transformEntities(m, { entityIds: [top], matrix: T }, { bend: 'fold' }));
await step('erase with an empty id list', () => K.erase(m, { entityIds: [] }));
const loose = q().edgeIds().find((id) => q().edge(id)?.wire);
await step('erase one loose edge', () => K.erase(m, { entityIds: [loose] }));
await step('erase an id that is gone', () => K.erase(m, { entityIds: [loose] }));
// Booleans between two closed boxes in separate models
const a = newModel(), b = newModel();
await K.draw.cuboid(a, { base: { kind: 'rectangle', corners: [[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0]] }, height: 2 }); await K.draw.cuboid(b, { base: { kind: 'rectangle', corners: [[1, 1, 1], [3, 1, 1], [3, 3, 1], [1, 3, 1]] }, height: 2 });
for (const kind of ['unite', 'subtract', 'intersect']) {
    const x = a.clone(); const hx = hist(x); const before = hx.undoCount();
    const r = await K[kind](x, { other: b.clone() });
    rows.push({ label: `${kind} of two overlapping boxes`, ok: !!r?.ok, steps: hx.undoCount() - before, code: r?.ok ? '' : r?.error?.code, created: '' });
}
{   // a Boolean with a far-away operand (nothing to cut)
    const x = a.clone(), far = newModel(); await K.draw.cuboid(far, { base: { kind: 'rectangle', corners: [[10, 10, 10], [11, 10, 10], [11, 11, 10], [10, 11, 10]] }, height: 1 });
    for (const kind of ['subtract', 'intersect']) { const y = x.clone(); const before = hist(y).undoCount(); const r = await K[kind](y, { other: far.clone() }); rows.push({ label: `${kind} with a box that does not touch`, ok: !!r?.ok, steps: hist(y).undoCount() - before, code: r?.ok ? '' : r?.error?.code, created: '' }); }
}
console.table(rows);
const bad = rows.filter((r) => r.ok && r.steps !== 1);
console.log(bad.length ? `MISMATCH: ${bad.length} ok result(s) recorded a number of history steps other than 1:` : 'every ok result recorded exactly one history step');
for (const r of bad) console.log('  ', r.label, '-> steps', r.steps);
