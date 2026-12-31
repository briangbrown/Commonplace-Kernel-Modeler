// Does writeStep's own `matrix` (kernel-step 0.2.0) place a model correctly when the placement is
// rigid, scaled unevenly, sheared or mirrored? If it does, the app need not bake placements through
// transformEntities before export. Each file is read back with readStep and measured.
// Run: node step-matrix-probe.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NM = process.env.PLUMBLINE + '/node_modules/@commonplace-technologies';
const K = await import(`${NM}/kernel/index.js`);
const { writeStep, readStep } = await import(`${NM}/kernel-step/index.js`);
await K.loadKernel();
const must = (r, what) => { if (!r || !r.ok) throw new Error(`${what}: ${r?.error?.message}`); return r; };

const box = new K.Model();
must(await K.draw.cuboid(box, { base: { kind: 'rectangle', corners: [[0, 0, 0], [1, 0, 0], [1, 2, 0], [0, 2, 0]] }, height: 3 }), 'box');
const cyl = new K.Model();
const c = must(await K.draw.circle(cyl, { center: [0, 0, 0], radius: 0.5, normal: [0, 0, 1] }), 'circle');
must(await K.offset(cyl, { mode: 'push', faceIds: [c.created.faces[0]], distance: 2 }), 'push');

const cos = Math.cos(Math.PI / 6), sin = Math.sin(Math.PI / 6);
const placements = {
    'rigid: turned 30 degrees about Z and moved': [cos, sin, 0, 0, -sin, cos, 0, 0, 0, 0, 1, 0, 5, 6, 7, 1],
    'uniform scale 2': [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1],
    'stretched 2x along X': [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    'turned 30 degrees then stretched 2x along world X (a shear)': [2 * cos, sin, 0, 0, -2 * sin, cos, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    'mirrored in X': [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
};
const det = (m) => m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2]);
const report = [];
for (const [shapeName, model, volume] of [['box 1 x 2 x 3 m', box, 6], ['cylinder r 0.5 m, 2 m tall', cyl, Math.PI * 0.25 * 2]]) {
    for (const [name, matrix] of Object.entries(placements)) {
        const row = { shape: shapeName, placement: name, expectedVolume: +(volume * Math.abs(det(matrix))).toFixed(6) };
        try {
            const w = writeStep([{ model, matrix }], { name: 'probe' });
            row.written = { bytes: w.text.length, cylinders: (w.text.match(/CYLINDRICAL_SURFACE/g) || []).length, bsplines: (w.text.match(/B_SPLINE_SURFACE/g) || []).length, ledger: w.ledger.map((l) => `${l.effect} ${l.subject} ${l.count ?? ''}`.trim()) };
            const back = await readStep(new TextEncoder().encode(w.text));
            if (!back.ok) row.readBack = { refused: back.code, message: back.message };
            else {
                const b = back.bodies[0], q = K.query(b.model), mp = q.massProperties();
                row.readBack = { bodies: back.bodies.length, closed: q.bodies().map((x) => x.closed), volume: mp ? +mp.volume.toFixed(6) : null, problems: K.validate(b.model).problems.length, ledger: (back.ledger || []).map((l) => `${l.effect} ${l.subject} ${l.count ?? ''}`.trim()) };
                row.volumeMatches = mp ? Math.abs(mp.volume - row.expectedVolume) < 1e-6 * Math.max(1, row.expectedVolume) : false;
            }
        } catch (e) { row.threw = e.message; }
        report.push(row);
    }
}
fs.writeFileSync(`${HERE}/out-step-matrix-probe.json`, JSON.stringify(report, null, 2));
for (const r of report) console.log(JSON.stringify(r));
