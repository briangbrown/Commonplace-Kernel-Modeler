// Follow-up to arch.mjs: what does sweep make along an arc in a vertical plane? Kernel 0.2.0, Node.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const r3 = (v) => v.map((x) => Math.round(x * 1000) / 1000);
const say = (label, r) => console.log(label, r.ok ? 'ok' : `REFUSED ${r.error.code} [${K.refusalKind(r.error.code)}]: ${r.error.message}`,
    r.ok ? `created f${r.created.faces.length}` : '', r.notices?.length ? `notices ${JSON.stringify(r.notices)}` : '');
const kindsOf = (m) => { const q = K.query(m); const kinds = {}; for (const f of q.faceIds()) { const rec = q.face(f); const k = rec.flat ? 'flat' : `curved:${rec.surface}`; kinds[k] = (kinds[k] || 0) + 1; } return JSON.stringify(kinds); };
const info = (m) => { const q = K.query(m); const b = q.bounds(); return `${JSON.stringify(q.counts())} closed ${JSON.stringify(q.bodies().map((x) => x.closed))} vol ${q.massProperties()?.volume?.toFixed(4)} problems ${K.validate(m).problems.length} kinds ${kindsOf(m)} bounds ${JSON.stringify(b, (k, v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)}`; };
const verts = (m) => { const q = K.query(m); return q.vertexIds().map((v) => JSON.stringify(r3(q.position(v)))).join(' '); };

async function run(label, profile, arc, opts) {
    console.log('\n# ' + label);
    const m = new K.Model();
    const p = await K.draw.rectangle(m, { corners: profile });
    const a = await K.draw.arcTwoPoint(m, arc);
    if (!p.ok || !a.ok) { say('profile', p); say('arc', a); return; }
    const curve = K.query(m).edgeCurve(a.value.edgeIds[0]);
    console.log('path curve:', JSON.stringify(curve, (k, v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v).slice(0, 220));
    const r = await K.sweep(m, { profileFaceId: p.created.faces[0], pathEdgeIds: a.value.edgeIds }, opts); say('sweep', r);
    console.log('result:', info(m));
    if (K.query(m).counts().vertexCount <= 16) console.log('vertices:', verts(m));
}

// B again, with the vertices printed. Exact half ring volume = pi * 2 * 0.16 = 1.0053.
await run('B: semicircular arch radius 2 in plane y = 0, start tangent vertical; profile 0.4 square in plane z = 0',
    [[-0.2, -0.2, 0], [0.2, -0.2, 0], [0.2, 0.2, 0], [-0.2, 0.2, 0]], { start: [0, 0, 0], end: [4, 0, 0], bulge: [2, 0, 2] });

// D: a segmental (shallow) arch: chord 4, rise 0.5, in plane y = 0. Radius = (4 + 0.25) / 1 = 4.25; centre (2, 0, -3.75).
// Start tangent at (0,0,0): perpendicular to radius (-2, 0, 3.75) -> (3.75, 0, 2)/4.25. Profile square to it, 0.4 wide in y, 0.4 along the radius.
{
    const rx = -2 / 4.25, rz = 3.75 / 4.25; // unit radius direction at the start
    const h = 0.2;
    await run('D: segmental arch, chord 4, rise 0.5, in plane y = 0; profile 0.4 square, square to the start tangent',
        [[-h * rx, -h, -h * rz], [-h * rx, h, -h * rz], [h * rx, h, h * rz], [h * rx, -h, h * rz]], { start: [0, 0, 0], end: [4, 0, 0], bulge: [2, 0, 0.5] });
    // exact volume: arc length * 0.16; half angle = asin(2/4.25)
    console.log('exact volume for D =', (2 * Math.asin(2 / 4.25) * 4.25 * 0.16).toFixed(4));
}

// E: the same semicircular arch as B, but lying flat (plane z = 0): exact half ring = 1.0053.
await run('E: the same semicircle lying flat in plane z = 0; profile 0.4 square in plane y = 0',
    [[-0.2, 0, -0.2], [0.2, 0, -0.2], [0.2, 0, 0.2], [-0.2, 0, 0.2]], { start: [0, 0, 0], end: [4, 0, 0], bulge: [2, 2, 0] });
