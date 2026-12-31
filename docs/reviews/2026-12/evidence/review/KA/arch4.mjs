// Follow-up to arch3.mjs: where is the boundary, and does turning the arc flat first work? Kernel 0.2.0, Node.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const kindsOf = (m) => { const q = K.query(m); const kinds = {}; for (const f of q.faceIds()) { const rec = q.face(f); const k = rec.flat ? 'flat' : `curved:${rec.surface}`; kinds[k] = (kinds[k] || 0) + 1; } return JSON.stringify(kinds); };
const info = (m) => { const q = K.query(m); const b = q.bounds(); return `faces ${q.counts().faceCount} closed ${JSON.stringify(q.bodies().map((x) => x.closed))} vol ${q.massProperties()?.volume?.toFixed(4)} problems ${K.validate(m).problems.length} kinds ${kindsOf(m)} bounds ${JSON.stringify(b, (k, v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)}`; };
const rad = (d) => d * Math.PI / 180;
// An arc in the plane y = 0, centre (0,0,0), radius R, from angle a0 to a1 (degrees from +X toward +Z), with a 0.4 square profile square to its start.
async function vertArc(label, R, a0, a1) {
    const m = new K.Model();
    const pt = (a) => [R * Math.cos(rad(a)), 0, R * Math.sin(rad(a))];
    const rdir = [Math.cos(rad(a0)), 0, Math.sin(rad(a0))]; // radial direction at the start; the profile spans it and Y
    const s = pt(a0), h = 0.2;
    const corners = [[s[0] - h * rdir[0], -h, s[2] - h * rdir[2]], [s[0] + h * rdir[0], -h, s[2] + h * rdir[2]], [s[0] + h * rdir[0], h, s[2] + h * rdir[2]], [s[0] - h * rdir[0], h, s[2] - h * rdir[2]]];
    const p = await K.draw.rectangle(m, { corners });
    const a = await K.draw.arcTwoPoint(m, { start: pt(a0), end: pt(a1), bulge: pt((a0 + a1) / 2) });
    const r = await K.sweep(m, { profileFaceId: p.created.faces[0], pathEdgeIds: a.value.edgeIds });
    const exact = rad(Math.abs(a1 - a0)) * R * 0.16;
    console.log(`\n# ${label}\n${r.ok ? 'ok notices ' + JSON.stringify(r.notices.map((n) => n.code)) : 'REFUSED ' + r.error.code + ': ' + r.error.message}\n${r.ok ? info(m) : ''}\nexact volume ${exact.toFixed(4)}`);
}
await vertArc('L: vertical-plane arc, 120 degrees over the top (30..150): tangent never vertical', 2, 30, 150);
await vertArc('L2: vertical-plane arc 10..170: tangent 10 degrees off vertical at both ends', 2, 10, 170);
await vertArc('L3: vertical-plane arc 1..179', 2, 1, 179);
await vertArc('M: vertical-plane arc -45..45: tangent passes through vertical in the middle', 2, -45, 45);
await vertArc('M2: vertical-plane arc 0..90 (start tangent vertical), as F', 2, 0, 90);
await vertArc('M3: vertical-plane arc 200..340 under the centre (a sag): tangent never vertical', 2, 200, 340);

// O: the semicircular arch of case B, swept after turning the whole model so the arc lies flat, then turned back.
{
    const m = new K.Model();
    const p = await K.draw.rectangle(m, { corners: [[-0.2, -0.2, 0], [0.2, -0.2, 0], [0.2, 0.2, 0], [-0.2, 0.2, 0]] });
    const a = await K.draw.arcTwoPoint(m, { start: [0, 0, 0], end: [4, 0, 0], bulge: [2, 0, 2] });
    // rotation about X by -90 degrees: (x, y, z) -> (x, z, -y); column-major 4x4
    const rx = (c, s) => ({ elements: [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1] });
    const r1 = await K.move(m, { matrix: rx(0, -1) });
    const r = await K.sweep(m, { profileFaceId: p.created.faces[0], pathEdgeIds: a.value.edgeIds });
    const r2 = await K.move(m, { matrix: rx(0, 1) });
    console.log(`\n# O: case B turned flat, swept, turned back\nmove ${r1.ok} sweep ${r.ok ? 'ok notices ' + JSON.stringify(r.notices.map((n) => n.code)) : r.error.code} move back ${r2.ok}\n${info(m)}\nexact volume ${(Math.PI * 2 * 0.16).toFixed(4)}; wanted bounds x -0.2..4.2, y -0.2..0.2, z 0..2.2`);
}
