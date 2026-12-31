// Semicircular arch in the plane y = 0 with vertical tangents at both feet: which ways of drawing it sweep exactly? Kernel 0.2.0, Node.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const exact = Math.PI * 2 * 0.16;
const rows = [];
for (const dir of ['left foot to right foot', 'right foot to left foot']) {
    for (const winding of ['ccw seen from above', 'cw seen from above']) {
        for (let startVertex = 0; startVertex < 4; startVertex++) {
            const m = new K.Model();
            const foot = dir.startsWith('left') ? [0, 0, 0] : [4, 0, 0], other = dir.startsWith('left') ? [4, 0, 0] : [0, 0, 0];
            let c = [[-0.2, -0.2], [0.2, -0.2], [0.2, 0.2], [-0.2, 0.2]].map(([x, y]) => [foot[0] + x, y, 0]);
            if (winding.startsWith('cw')) c.reverse();
            c = [...c.slice(startVertex), ...c.slice(0, startVertex)];
            const p = await K.draw.line(m, { points: c, closed: true });
            const a = await K.draw.arcTwoPoint(m, { start: foot, end: other, bulge: [2, 0, 2] });
            const r = await K.sweep(m, { profileFaceId: p.created.faces[0], pathEdgeIds: a.value.edgeIds });
            const q = K.query(m); const vol = q.massProperties()?.volume ?? NaN;
            const curved = q.faceIds().filter((f) => !q.face(f).flat).length;
            rows.push(`${dir} | profile ${winding}, outline starts at vertex ${startVertex} | ${r.ok ? 'ok' : r.error.code} | faces ${q.counts().faceCount}, curved ${curved} | volume ${vol.toFixed(4)} | ${Math.abs(vol - exact) < 1e-3 ? 'EXACT' : 'WRONG'} | notices ${JSON.stringify((r.notices || []).map((n) => n.code))}`);
        }
    }
}
console.log(`exact volume ${exact.toFixed(4)}`); console.log(rows.join('\n'));
