// What happens to ids when a clone (same ids) is united back into the model it was cloned from?
// This is the path Plumbline takes for: copy a solid (clone, keep original) -> explode the copy (unite into root).
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const rect = (x0, y0, x1, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
const T = (x, y, z) => ({ elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1] });
for (const [label, dx] of [['disjoint copy (moved 10)', 10], ['overlapping copy (moved 1)', 1], ['touching copy (moved 2, shares a face)', 2]]) {
    const a = new K.Model(); await K.draw.cuboid(a, { base: { kind: 'rectangle', corners: rect(0, 0, 2, 2, 0) }, height: 2 });
    const before = new Set([...K.query(a).faceIds(), ...K.query(a).edgeIds(), ...K.query(a).vertexIds()]);
    const b = a.clone(); await K.move(b, { matrix: T(dx, 0, 0) });
    const r = await K.unite(a, { other: b });
    const q = K.query(a); const f = q.faceIds(), e = q.edgeIds(), v = q.vertexIds();
    const uniq = new Set([...f, ...e, ...v]).size === f.length + e.length + v.length;
    console.log(`${label}: ${r.ok ? 'ok' : 'REFUSED ' + r.error.code + ': ' + r.error.message} | faces ${f.length}, all ids unique ${uniq}, ids kept from before ${[...f, ...e, ...v].filter((id) => before.has(id)).length}/${before.size}, vol ${q.massProperties()?.volume?.toFixed(2)}, closed ${q.bodies().map((x) => x.closed)}, problems ${K.validate(a).problems.length}, became.faces ${r.became?.faces?.length ?? '-'} lines (fromOther on ${(r.became?.faces || []).filter((x) => x.fromOther?.length).length})`);
    if (r.ok) { const again = K.loadModel(JSON.parse(JSON.stringify(K.saveModel(a)))); console.log('   save -> load of the result:', again.ok ? 'ok' : `refused ${again.error?.code}: ${again.error?.message}`, '| undo:', K.undo(a), K.query(a).counts().faceCount); }
}
