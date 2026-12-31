// Two small fidelity checks with the kernel version the app ships (0.2.0):
//  1. a cylinder stretched 2x along X, written to STEP: which surface entities carry it;
//  2. a 1 m cube placed far from the origin: what the display triangles (Float32, the source of the
//     app's STL) hold, against the kernel query's own numbers (Float64) and against writeStep.
// Run: node precision-probe.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const NM = process.env.PLUMBLINE + '/node_modules/@commonplace-technologies';
const K = await import(`${NM}/kernel/index.js`);
const { writeStep } = await import(`${NM}/kernel-step/index.js`);
await K.loadKernel();
const must = (r, what) => { if (!r || !r.ok) throw new Error(`${what}: ${r?.error?.message}`); return r; };
const report = {};
{
    const cyl = new K.Model();
    const c = must(await K.draw.circle(cyl, { center: [0, 0, 0], radius: 0.5, normal: [0, 0, 1] }), 'circle');
    must(await K.offset(cyl, { mode: 'push', faceIds: [c.created.faces[0]], distance: 2 }), 'push');
    const t = writeStep([{ model: cyl, matrix: [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] }], { name: 'p' }).text;
    const kinds = {};
    for (const m of t.matchAll(/^#\d+=\(?\s*([A-Z_0-9]+)/gm)) kinds[m[1]] = (kinds[m[1]] || 0) + 1;
    report.stretchedCylinder = { advancedFaces: kinds.ADVANCED_FACE, planes: kinds.PLANE || 0, cylinders: kinds.CYLINDRICAL_SURFACE || 0, surfaceEntities: Object.fromEntries(Object.entries(kinds).filter(([k]) => /SURFACE|ELLIPSE|CIRCLE|B_SPLINE_CURVE|BOUNDED/.test(k))), rationalMentions: (t.match(/RATIONAL_B_SPLINE_SURFACE/g) || []).length };
}
report.farFromOrigin = [];
for (const far of [0, 1000, 100000, 500000]) {
    const m = new K.Model();
    const x0 = far + 0.3, corners = [[x0, 0.1, 0], [x0 + 1, 0.1, 0], [x0 + 1, 1.1, 0], [x0, 1.1, 0]];
    must(await K.draw.cuboid(m, { base: { kind: 'rectangle', corners }, height: 1 }), 'cuboid');
    const q = K.query(m);
    const frame = K.tessellate(m).frame({ curvature: false, faceDebug: false });
    let lo = Infinity, hi = -Infinity, type = null;
    for (const f of frame.faces ?? frame) { type = f.positions.constructor.name; for (let i = 0; i < f.positions.length; i += 3) { lo = Math.min(lo, f.positions[i]); hi = Math.max(hi, f.positions[i]); } }
    const b = q.bounds();
    const step = writeStep([{ model: m }], { name: 'far' }).text;
    const xs = [...step.matchAll(/CARTESIAN_POINT\('[^']*',\(([-\d.eE+]+),/g)].map((s) => +s[1]).filter((v) => v > far - 1);
    report.farFromOrigin.push({ cubeStartsAtX_m: x0, displayArray: type, displayMinX: lo, displayWidthX: hi - lo, displayErrorAtCorner_mm: +((lo - x0) * 1000).toFixed(3), queryMinX: b.min[0], queryWidthX: b.max[0] - b.min[0], stepMinX: Math.min(...xs), stepWidthX: +(Math.max(...xs) - Math.min(...xs)).toFixed(9) });
}
fs.writeFileSync(`${HERE}/out-precision-probe.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
