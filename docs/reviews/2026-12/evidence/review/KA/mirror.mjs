// Independent check of roll3/roll4: is the swept solid where the drawn profile's extrusion would be? Kernel 0.2.0, Node.
// L-shaped profile in the plane y = 0: long leg along the bottom (x 0..3, z 0..1), short leg up the left (x 0..1, z 1..2).
// Path: straight, from the profile's vertex mean (4/3, 0, 1), along +Y, so sweep has nothing to centre.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const L = [[0, 0], [3, 0], [3, 1], [1, 1], [1, 2], [0, 2]];
const probes = { 'in the long leg as drawn (2.5, z 0.5)': [2.5, 5, 0.5], 'above the long leg (2.5, z 1.5)': [2.5, 5, 1.5], 'in the short leg as drawn (0.5, z 1.5)': [0.5, 5, 1.5], 'corner both share (0.5, z 0.5)': [0.5, 5, 0.5] };
for (const [label, build] of Object.entries({
    'sweep, path drawn from the vertex mean along +Y': async (m, face) => {
        const line = await K.draw.line(m, { points: [[4 / 3, 0, 1], [4 / 3, 10, 1]] });
        return K.sweep(m, { profileFaceId: face, pathEdgeIds: line.value.halfEdgeIds });
    },
    'control: offset push of the same face by 10 along +Y': async (m, face) => K.offset(m, { mode: 'push', faceIds: [face], distance: 10 }),
})) {
    const m = new K.Model();
    const p = await K.draw.line(m, { points: L.map(([x, z]) => [x, 0, z]), closed: true });
    const r = await build(m, p.created.faces[0]);
    const q = K.query(m);
    console.log(`\n${label}: ${r.ok ? 'ok' : r.error.code}, volume ${q.massProperties()?.volume?.toFixed(2)}, bounds ${JSON.stringify(q.bounds().min.map((v) => +v.toFixed(3)))}..${JSON.stringify(q.bounds().max.map((v) => +v.toFixed(3)))}`);
    for (const [name, pt] of Object.entries(probes)) console.log(`   ${name}: ${q.classifyPointInBody(pt[1] > 0 && q.bounds().max[1] < 1 ? [pt[0], -pt[1], pt[2]] : pt)}`);
}
