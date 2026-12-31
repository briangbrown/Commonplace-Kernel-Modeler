// Follow-up to arch2.mjs: which vertical-plane arcs does sweep get wrong at 0.2.0? Node.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const kindsOf = (m) => { const q = K.query(m); const kinds = {}; for (const f of q.faceIds()) { const rec = q.face(f); const k = rec.flat ? 'flat' : `curved:${rec.surface}`; kinds[k] = (kinds[k] || 0) + 1; } return JSON.stringify(kinds); };
const info = (m) => { const q = K.query(m); const b = q.bounds(); return `faces ${q.counts().faceCount} closed ${JSON.stringify(q.bodies().map((x) => x.closed))} vol ${q.massProperties()?.volume?.toFixed(4)} problems ${K.validate(m).problems.length} kinds ${kindsOf(m)} bounds ${JSON.stringify(b, (k, v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)}`; };

async function run(label, exact, build, opts) {
    const m = new K.Model();
    const { profile, ids } = await build(m);
    const r = await K.sweep(m, { profileFaceId: profile, pathEdgeIds: ids }, opts);
    const head = r.ok ? `ok notices ${JSON.stringify(r.notices)}` : `REFUSED ${r.error.code}: ${r.error.message}`;
    console.log(`\n# ${label}\n${head}\n${r.ok ? info(m) : ''}\nexact volume ${exact.toFixed(4)}`);
}
const sq = 0.16; // profile area, 0.4 x 0.4
const flatZ = (cx, cy, cz) => [[cx - 0.2, cy - 0.2, cz], [cx + 0.2, cy - 0.2, cz], [cx + 0.2, cy + 0.2, cz], [cx - 0.2, cy + 0.2, cz]]; // in a plane z = const
const flatX = (cx, cy, cz) => [[cx, cy - 0.2, cz - 0.2], [cx, cy + 0.2, cz - 0.2], [cx, cy + 0.2, cz + 0.2], [cx, cy - 0.2, cz + 0.2]]; // in a plane x = const
const s = Math.SQRT1_2;

await run('F: quarter arc in plane y = 0 from (0,0,0), tangent +Z, to (2,0,2), tangent +X', Math.PI * 2 / 2 * sq, async (m) => {
    const p = await K.draw.rectangle(m, { corners: flatZ(0, 0, 0) });
    const a = await K.draw.arcTwoPoint(m, { start: [0, 0, 0], end: [2, 0, 2], bulge: [2 - 2 * s, 0, 2 * s] });
    return { profile: p.created.faces[0], ids: a.value.edgeIds };
});
await run('G: the same quarter arc run the other way: from (2,0,2), tangent -X, down to (0,0,0), tangent -Z', Math.PI * 2 / 2 * sq, async (m) => {
    const p = await K.draw.rectangle(m, { corners: flatX(2, 0, 2) });
    const a = await K.draw.arcTwoPoint(m, { start: [2, 0, 2], end: [0, 0, 0], bulge: [2 - 2 * s, 0, 2 * s] });
    return { profile: p.created.faces[0], ids: a.value.edgeIds };
});
await run('H: post then arch: vertical line (0,0,0)-(0,0,3), then the semicircle to (4,0,3)', (3 + Math.PI * 2) * sq, async (m) => {
    const p = await K.draw.rectangle(m, { corners: flatZ(0, 0, 0) });
    const l = await K.draw.line(m, { points: [[0, 0, 0], [0, 0, 3]] });
    const a = await K.draw.arcTwoPoint(m, { start: [0, 0, 3], end: [4, 0, 3], bulge: [2, 0, 5] });
    return { profile: p.created.faces[0], ids: [...l.value.halfEdgeIds, ...a.value.edgeIds] };
});
await run('I: semicircular arch in plane y = 0 drawn as two quarter arcs', Math.PI * 2 * sq, async (m) => {
    const p = await K.draw.rectangle(m, { corners: flatZ(0, 0, 0) });
    const a = await K.draw.arcTwoPoint(m, { start: [0, 0, 0], end: [2, 0, 2], bulge: [2 - 2 * s, 0, 2 * s] });
    const b = await K.draw.arcTwoPoint(m, { start: [2, 0, 2], end: [4, 0, 0], bulge: [2 + 2 * s, 0, 2 * s] });
    return { profile: p.created.faces[0], ids: [...a.value.edgeIds, ...b.value.edgeIds] };
});
await run('J: semicircular arch in a tilted plane (start tangent 45 degrees off vertical): plane through x axis and (0,1,1)', Math.PI * 2 * sq, async (m) => {
    // arch from (0,0,0) to (4,0,0) through (2, 2s, 2s); start tangent (0, s, s). Profile square to it, centred on the start.
    const u = [1, 0, 0], v = [0, -s, s]; const c = (a, b) => [a * u[0] + b * v[0], a * u[1] + b * v[1], a * u[2] + b * v[2]];
    const p = await K.draw.rectangle(m, { corners: [c(-0.2, -0.2), c(0.2, -0.2), c(0.2, 0.2), c(-0.2, 0.2)] });
    const a = await K.draw.arcTwoPoint(m, { start: [0, 0, 0], end: [4, 0, 0], bulge: [2, 2 * s, 2 * s] });
    return { profile: p.created.faces[0], ids: a.value.edgeIds };
});
await run("K: case B (semicircular arch, vertical start tangent) with orientation 'keep'", Math.PI * 2 * sq, async (m) => {
    const p = await K.draw.rectangle(m, { corners: flatZ(0, 0, 0) });
    const a = await K.draw.arcTwoPoint(m, { start: [0, 0, 0], end: [4, 0, 0], bulge: [2, 0, 2] });
    return { profile: p.created.faces[0], ids: a.value.edgeIds };
}, { orientation: 'keep' });
