// Kernel-level probe of writeStep as the app's pinned versions ship it (kernel 0.2.0, kernel-step 0.2.0).
// Reads the packages from the repository's node_modules; writes only into this folder.
// Run: node step-probe.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NM = process.env.PLUMBLINE + '/node_modules/@commonplace-technologies';
const K = await import(`${NM}/kernel/index.js`);
const { writeStep, readStep } = await import(`${NM}/kernel-step/index.js`);
await K.loadKernel();

const must = (r, what) => { if (!r || !r.ok) throw new Error(`${what}: ${r?.error?.message}`); return r; };
const count = (text, re) => (text.match(re) || []).length;
const out = {};

// A: a 2 x 1 x 1.5 m box. B: a cylinder, radius 0.5 m, 2 m tall (circle pushed).
const A = new K.Model();
must(await K.draw.cuboid(A, { base: { kind: 'rectangle', corners: [[0, 0, 0], [2, 0, 0], [2, 1, 0], [0, 1, 0]] }, height: 1.5 }), 'box');
const B = new K.Model();
const c = must(await K.draw.circle(B, { center: [0, 0, 0], radius: 0.5, normal: [0, 0, 1] }), 'circle');
must(await K.offset(B, { mode: 'push', faceIds: [c.created.faces[0]], distance: 2 }), 'push');

const summarize = (text) => ({
    bytes: text.length,
    schema: (text.match(/FILE_SCHEMA\s*\(\(([^)]*)\)\)/) || [])[1],
    fileName: (text.match(/FILE_NAME\s*\(([^,]*),/) || [])[1],
    products: [...text.matchAll(/PRODUCT\('([^']*)','([^']*)'/g)].map((m) => m[1]),
    nauo: count(text, /NEXT_ASSEMBLY_USAGE_OCCURRENCE/g),
    manifoldSolids: count(text, /MANIFOLD_SOLID_BREP/g),
    shellSurfaceModels: count(text, /SHELL_BASED_SURFACE_MODEL/g),
    advancedFaces: count(text, /ADVANCED_FACE/g),
    planes: count(text, /=\s*PLANE\(/g),
    cylinders: count(text, /CYLINDRICAL_SURFACE/g),
    bsplineSurfaces: count(text, /B_SPLINE_SURFACE/g),
    circles: count(text, /=\s*CIRCLE\(/g),
    colours: count(text, /COLOUR_RGB/g),
    styledItems: count(text, /STYLED_ITEM/g),
    siMetre: count(text, /SI_UNIT\(\$,\.METRE\.\)/g),
    siMilli: count(text, /SI_UNIT\(\.MILLI\.,\.METRE\.\)/g),
    inch: count(text, /'INCH'/g),
    uncertainty: (text.match(/UNCERTAINTY_MEASURE_WITH_UNIT\(LENGTH_MEASURE\(([^)]*)\)/) || [])[1],
});

// 1. What the app does: one item per model, each with a `name`, no matrix.
let r = writeStep([{ model: A, name: 'Alpha' }, { model: B, name: 'Beta' }], { name: 'plumbline-model' });
fs.writeFileSync(`${HERE}/out-probe-two-named.step`, r.text);
out.twoNamedItems = { ...summarize(r.text), ledger: r.ledger.map((l) => `${l.effect} ${l.subject} ${l.count ?? ''}`.trim()) };

// 2. The same with a placement matrix on B (column-major translation +10 m in x): does the option move it?
const T = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 10, 0, 0, 1];
r = writeStep([{ model: A }, { model: B, matrix: T }], { name: 'placed' });
const xs = [...r.text.matchAll(/CARTESIAN_POINT\('[^']*',\(([-\d.eE+]+),([-\d.eE+]+),([-\d.eE+]+)\)\)/g)].map((m) => +m[1]);
out.matrixOption = { maxX: Math.max(...xs), minX: Math.min(...xs), products: summarize(r.text).products };

// 3. Units option.
for (const units of ['mm', 'in', 'ft']) {
    r = writeStep([{ model: A }], { name: 'u', units });
    const s = summarize(r.text);
    const xs2 = [...r.text.matchAll(/CARTESIAN_POINT\('[^']*',\(([-\d.eE+]+),([-\d.eE+]+),([-\d.eE+]+)\)\)/g)].map((m) => Math.max(Math.abs(+m[1]), Math.abs(+m[2]), Math.abs(+m[3])));
    out[`units_${units}`] = { siMetre: s.siMetre, siMilli: s.siMilli, inch: s.inch, largestCoordinate: Math.max(...xs2), uncertainty: s.uncertainty };
}

// 4. Schema option and a pinned timestamp (reproducible output?).
const t = new Date('2026-01-01T00:00:00Z');
const a1 = writeStep([{ model: A }], { name: 'x', timestamp: t }).text, a2 = writeStep([{ model: A }], { name: 'x', timestamp: t }).text;
out.reproducibleWithPinnedTimestamp = a1 === a2;
out.ap214 = summarize(writeStep([{ model: A }], { name: 'x', schema: 'ap214' }).text).schema;
out.defaultSchema = summarize(a1).schema;

// 5. Face colour: the saved mesh record can carry `color` per face. Put one in, load, write.
const saved = JSON.parse(JSON.stringify(K.saveModel(A)));
const faces = saved.mesh.faces;
out.savedFaceKeys = Object.keys(faces[0]);
faces[0].color = '#a8482e';
const loaded = K.loadModel(saved, { tolerances: 'keep' });
if (loaded.ok) {
    const q = K.query(loaded.model);
    out.colourReadBackByQuery = q.faceIds().map((id) => q.face(id).color).filter(Boolean);
    r = writeStep([{ model: loaded.model }], { name: 'coloured' });
    fs.writeFileSync(`${HERE}/out-probe-coloured.step`, r.text);
    const s = summarize(r.text);
    out.colourViaSavedRecord = { colours: s.colours, styledItems: s.styledItems, rgb: (r.text.match(/COLOUR_RGB\('',([^)]*)\)/) || [])[1] };
} else out.colourViaSavedRecord = { refused: loaded.error };

// 6. Does the kernel offer a public way to set a face colour? List exported names that look like it.
out.kernelExportsMentioningColour = Object.keys(K).filter((k) => /colou?r|paint|tag/i.test(k));
out.modelMethods = Object.getOwnPropertyNames(Object.getPrototypeOf(A)).filter((k) => k !== 'constructor');

// 7. An empty model and a wire-only model among the items.
const E = new K.Model();
const W = new K.Model();
must(await K.draw.line(W, { points: [[0, 0, 0], [1, 0, 0]] }), 'wire');
try { r = writeStep([{ model: E }], { name: 'empty' }); out.emptyModel = { ok: r.ok, ...summarize(r.text) }; } catch (e) { out.emptyModel = { threw: e.message }; }
try { r = writeStep([{ model: W }], { name: 'wire' }); out.wireOnly = { ok: r.ok, products: summarize(r.text).products, ledger: r.ledger.map((l) => `${l.effect} ${l.subject} ${l.count ?? ''}`.trim()) }; } catch (e) { out.wireOnly = { threw: e.message }; }

// 8. A lone flat face (a sheet) is written as a surface model, not a solid.
const S = new K.Model();
must(await K.draw.rectangle(S, { corners: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]] }), 'sheet');
out.sheet = (({ manifoldSolids, shellSurfaceModels, advancedFaces }) => ({ manifoldSolids, shellSurfaceModels, advancedFaces }))(summarize(writeStep([{ model: S }], { name: 's' }).text));

// 9. Round trip: read the two-solid file back; what does the reader report for names and placements?
const back = await readStep(new TextEncoder().encode(fs.readFileSync(`${HERE}/out-probe-two-named.step`, 'utf8')));
out.readBack = back.ok
    ? { bodies: back.bodies.length, names: back.bodies.map((b) => b.name), open: back.bodies.map((b) => !!b.open), unit: back.unit, placements: back.bodies.map((b) => b.placements?.length), ledger: (back.ledger || []).map((l) => `${l.effect} ${l.subject} ${l.count ?? ''}`.trim()) }
    : { refused: back.code, message: back.message };

fs.writeFileSync(`${HERE}/out-step-probe.json`, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
