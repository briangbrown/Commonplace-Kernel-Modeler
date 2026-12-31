// How much does the `since` section add to a save as a session goes on? Kernel 0.2.0, Node.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const base = new K.Model();
for (let i = 0; i < 25; i++) await K.draw.cuboid(base, { base: { kind: 'rectangle', corners: [[i * 3, 0, 0], [i * 3 + 2, 0, 0], [i * 3 + 2, 2, 0], [i * 3, 2, 0]] }, height: 2 });
const v0 = K.saveModel(base);
const size = (d) => JSON.stringify(d).length;
console.log(`fresh model of ${K.query(base).counts().faceCount} faces: ${size(v0)} bytes, since: ${v0.since ? 'yes' : 'no'}`);
const m = K.loadModel(JSON.parse(JSON.stringify(v0))).model;
const tops = K.query(m).faceIds().filter((f) => (K.query(m).face(f).normal?.[2] ?? 0) > 0.5);
let n = 0;
for (const mark of [1, 10, 50, 200]) {
    while (n < mark) { await K.offset(m, { mode: 'push', faceIds: [tops[n % tops.length]], distance: 0.01 }); n++; }
    const d = K.saveModel(m); const whole = size(d), since = d.since ? size(d.since) : 0;
    console.log(`after ${n} pushes since the load: ${whole} bytes, of which since ${since} (${(100 * since / whole).toFixed(1)}%), became lines ${d.since?.became?.faces?.length ?? '-'}, edits ${d.since?.edits?.length ?? '-'}`);
}
// a line drawn across a face each time (splits faces, so lineage grows)
const m2 = K.loadModel(JSON.parse(JSON.stringify(v0))).model;
for (let i = 0; i < 25; i++) await K.draw.line(m2, { points: [[i * 3 + 1, 0, 2], [i * 3 + 1, 2, 2]] });
{ const d = K.saveModel(m2); console.log(`after 25 lines across 25 tops: ${size(d)} bytes, of which since ${size(d.since)}, edits ${d.since.edits.length}; first edit ${JSON.stringify(d.since.edits[0]).slice(0, 140)}`); }
// does the app's way of saving (a clone? no: the model itself) keep `since`? and does a clone keep it?
{ const c = m2.clone(); const d = K.saveModel(c); console.log(`a clone of that model saves since: ${d.since ? 'yes, edits ' + d.since.edits.length : 'no'}`); }
// undo past the load point then edit anew
{ const m3 = K.loadModel(JSON.parse(JSON.stringify(v0))).model; await K.draw.line(m3, { points: [[1, 0, 2], [1, 2, 2]] }); K.undo(m3); await K.draw.line(m3, { points: [[4, 0, 2], [4, 2, 2]] }); const d = K.saveModel(m3); console.log(`edit, undo, edit anew: since ${d.since ? 'yes, edits ' + d.since.edits.length : 'no'}`); }
