// What the kernel add-on packages (published 0.2.0, the same kernel version the app ships) do with a
// real Plumbline document: the sample building as the app saved it (out/sample.plumbline.json) and
// the app's own STEP and STL exports of it. One light run; no corpus tests.
// Run: node addons-on-sample.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NM = `${HERE}/pkgs/node_modules/@commonplace-technologies`;
const K = await import(`${NM}/kernel/index.js`);
const { writeStep, readStep } = await import(`${NM}/kernel-step/index.js`);
const { writeStl, readStl } = await import(`${NM}/kernel-stl/index.js`);
const { writeDxf, paperPageDxf, readDxf } = await import(`${NM}/kernel-dxf/index.js`);
await K.loadKernel();
const ms = async (f) => { const a = performance.now(); const v = await f(); return [v, +(performance.now() - a).toFixed(1)]; };
const count = (t, re) => (t.match(re) || []).length;
const ledger = (l) => (l || []).map((e) => `${e.effect} ${e.subject}${e.count === undefined ? '' : ' ' + e.count}`);
const report = {};

const file = JSON.parse(fs.readFileSync(`${HERE}/out/sample.plumbline.json`, 'utf8'));

// The document as bodies: each definition's model once, each instance a placement of it.
const load = (mesh) => { const r = K.loadModel(mesh, { tolerances: 'keep' }); if (!r.ok) throw new Error(r.error?.message); return r.model; };
// The same, with the app's own color table written into the saved face records first: the kernel's
// save format carries a per-face `color`, and the STEP writer styles faces that have one.
const walk = (node, fn) => { if (Array.isArray(node)) node.forEach((n) => walk(n, fn)); else if (node && typeof node === 'object') { fn(node); Object.values(node).forEach((n) => walk(n, fn)); } };
function loadColoured(part) {
    const colours = new Map(part.colors || []), mesh = structuredClone(part.mesh);
    let set = 0;
    walk(mesh, (n) => { if (typeof n.id === 'string' && colours.has(n.id) && ('outerLoop' in n || 'loops' in n || 'surface' in n)) { n.color = colours.get(n.id); set++; } });
    return { model: load(mesh), set, wanted: colours.size };
}
const defs = new Map(file.defs.map((d) => [d.id, { name: d.name, plain: load(d.mesh), coloured: loadColoured(d) }]));
const root = { plain: load(file.root.mesh), coloured: loadColoured(file.root) };
const bodies = (which) => [{ model: root[which].model ?? root[which], name: 'Model' }, ...file.insts.map((i) => ({ model: defs.get(i.defId)[which].model ?? defs.get(i.defId)[which], matrix: i.matrix, name: defs.get(i.defId).name }))];
report.document = { definitions: defs.size, instances: file.insts.length, paintedFacesInFile: file.defs.reduce((a, d) => a + d.colors.length, file.root.colors.length), colourWrittenIntoFaceRecords: [...defs.values()].reduce((a, d) => a + d.coloured.set, root.coloured.set) };

// ── STEP: placements by matrix instead of baking a clone; with the colors carried ──
{
    const [w, t] = await ms(() => writeStep(bodies('plain'), { name: 'sample', timestamp: new Date('2026-01-01T00:00:00Z') }));
    const [c] = await ms(() => writeStep(bodies('coloured'), { name: 'sample', timestamp: new Date('2026-01-01T00:00:00Z') }));
    const app = fs.readFileSync(`${HERE}/out/sample.step`, 'utf8');
    report.step = {
        byMatrix: { ms: t, bytes: w.text.length, solids: count(w.text, /MANIFOLD_SOLID_BREP/g), products: count(w.text, /=PRODUCT\(/g), colours: count(w.text, /COLOUR_RGB/g), ledger: ledger(w.ledger) },
        byMatrixWithColours: { bytes: c.text.length, colours: count(c.text, /COLOUR_RGB/g), styledItems: count(c.text, /STYLED_ITEM/g), ledger: ledger(c.ledger) },
        theAppsFile: { bytes: app.length, solids: count(app, /MANIFOLD_SOLID_BREP/g), products: count(app, /=PRODUCT\(/g), colours: count(app, /COLOUR_RGB/g) },
    };
    fs.writeFileSync(`${HERE}/out/sample-coloured.step`, c.text);
    // Reading the app's own export back: what a round trip through STEP keeps.
    const [back, tr] = await ms(() => readStep(new TextEncoder().encode(app)));
    report.step.readBackOfTheAppsFile = back.ok ? { ms: tr, bodies: back.bodies.length, names: back.bodies.map((b) => b.name), unit: back.unit, faces: back.bodies.map((b) => K.query(b.model).counts().faceCount), closedShells: back.bodies.map((b) => K.query(b.model).bodies().filter((x) => x.closed).length), ledger: ledger(back.ledger) } : { refused: back.error?.message };
    const [backC] = await ms(() => readStep(new TextEncoder().encode(c.text)));
    report.step.readBackOfTheColouredFile = backC.ok ? { bodies: backC.bodies.length, facesWithColour: backC.bodies.reduce((a, b) => a + K.query(b.model).faceIds().filter((id) => K.query(b.model).face(id)?.color).length, 0), ledger: ledger(backC.ledger) } : { refused: backC.error?.message };
}

// ── STL through the kernel's writer ──
function binaryStlStats(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), n = dv.getUint32(80, true), edges = new Map();
    const key = (o) => `${dv.getFloat32(o, true)},${dv.getFloat32(o + 4, true)},${dv.getFloat32(o + 8, true)}`;
    for (let i = 0; i < n; i++) {
        const o = 84 + i * 50 + 12, v = [key(o), key(o + 12), key(o + 24)];
        for (let k = 0; k < 3; k++) { const a = v[k], b = v[(k + 1) % 3], id = a < b ? a + '|' + b : b + '|' + a; const e = edges.get(id) || [0, 0]; e[a < b ? 0 : 1]++; edges.set(id, e); }
    }
    let open = 0, over = 0, flipped = 0;
    for (const [f, r] of edges.values()) { const s = f + r; if (s === 1) open++; else if (s > 2) over++; else if (f !== 1) flipped++; }
    return { triangles: n, bytes: bytes.length, openEdges: open, overSharedEdges: over, flippedPairs: flipped };
}
{
    const b = bodies('plain');
    const [bin, t] = await ms(() => writeStl(b, { units: 'mm', name: 'sample' }));
    const [asc] = await ms(() => writeStl(b, { units: 'mm', ascii: true, name: 'sample' }));
    report.stl = {
        kernelBinary: { ms: t, ...binaryStlStats(bin.bytes), ledger: ledger(bin.ledger) },
        kernelAscii: { bytes: asc.bytes.length, firstLine: new TextDecoder().decode(asc.bytes.slice(0, 40)).split('\n')[0] },
        theAppsFile: { bytes: fs.statSync(`${HERE}/out/sample.stl`).size },
    };
    // A curved solid, to see the tolerance setting act: the holed block the app exported.
    const [holed] = await ms(() => readStep(new TextEncoder().encode(fs.readFileSync(`${HERE}/out/holed-block.step`, 'utf8'))));
    report.stl.toleranceOnTheHoledBlock = {};
    for (const dev of [undefined, 5, 1, 0.1, 0.01]) {
        const r = writeStl([{ model: holed.bodies[0].model }], { units: 'mm', maxDeviation: dev });
        report.stl.toleranceOnTheHoledBlock[dev === undefined ? 'default' : `${dev} mm`] = binaryStlStats(r.bytes);
    }
    report.stl.theAppsHoledBlock = { bytes: fs.statSync(`${HERE}/out/holed-block.stl`).size, triangles: count(fs.readFileSync(`${HERE}/out/holed-block.stl`, 'utf8'), /^facet /gm) };
    // Reading the app's STL back into kernel faces.
    for (const [label, f] of [['sample', 'sample.stl'], ['holedBlock', 'holed-block.stl']]) {
        const bytes = new Uint8Array(fs.readFileSync(`${HERE}/out/${f}`));
        const [fit, tf] = await ms(() => readStl(bytes, { units: 'mm' }));
        const [raw, tw] = await ms(() => readStl(bytes, { units: 'mm', fit: false }));
        report.stl[`readBack_${label}`] = {
            fitted: fit.ok ? { ms: tf, bodies: fit.bodies.length, faces: fit.report.faces, built: fit.report.built, components: fit.report.componentCount, closed: fit.report.closedComponentCount, unfitted: fit.report.unfitted.length, moved_mm: fit.report.moved, kernelFaces: fit.bodies.reduce((a, b) => a + K.query(b.model).counts().faceCount, 0) } : { refused: fit.error?.message },
            asTriangles: raw.ok ? { ms: tw, bodies: raw.bodies.length, kernelFaces: raw.bodies.reduce((a, b) => a + K.query(b.model).counts().faceCount, 0) } : { refused: raw.error?.message },
        };
    }
}

// ── Drawings out: a hidden-line elevation and the flat pattern, as DXF ──
{
    const view = [{ model: root.plain }, ...file.insts.map((i) => ({ model: defs.get(i.defId).plain, matrix: i.matrix }))];
    const [front, tv] = await ms(() => K.viewDrawing(view, { direction: [0, 1, 0], page: { width: 420, height: 297 }, style: 'cad', hidden: 'dashed' }));
    const [dxf, td] = await ms(() => writeDxf(paperPageDxf(front)));
    const text = typeof dxf === 'string' ? dxf : (dxf.text ?? new TextDecoder().decode(dxf.bytes ?? new Uint8Array()));
    report.dxf = { elevation: { viewMs: tv, lines: front.lines.length, layersDrawn: [...new Set(front.lines.map((l) => l.layer))], scale_mmPerMeter: +front.view.scale.toFixed(4), writeMs: td, resultKeys: typeof dxf === 'string' ? ['(string)'] : Object.keys(dxf), bytes: text.length, version: (text.match(/AC10\d\d/) || [])[0], entities: { LINE: count(text, /\n\s*0\r?\nLINE\r?\n/g), LWPOLYLINE: count(text, /\n\s*0\r?\nLWPOLYLINE\r?\n/g), ARC: count(text, /\n\s*0\r?\nARC\r?\n/g), TEXT: count(text, /\n\s*0\r?\n(?:M?TEXT)\r?\n/g) }, layers: [...new Set([...text.matchAll(/\n\s*0\r?\nLAYER\r?\n(?:.*\r?\n){1,12}?\s*2\r?\n(.*)\r?\n/g)].map((m) => m[1]))] } };
    fs.writeFileSync(`${HERE}/out/sample-front-elevation.dxf`, text);
    const [rd, tr] = await ms(() => readDxf(text));
    report.dxf.elevation.readBack = rd.ok === false ? { refused: rd.error?.message } : { ms: tr, entities: rd.drawing?.entities?.length ?? null, units: rd.drawing?.units ?? null, ledger: ledger(rd.ledger).slice(0, 6) };
    const paper = K.paperModel(root.plain, K.query(root.plain).faceIds(), { paper: { size: 'A3', orientation: 'landscape' } });
    const p = writeDxf(paperPageDxf(paper.pages[0]));
    const ptext = typeof p === 'string' ? p : (p.text ?? new TextDecoder().decode(p.bytes ?? new Uint8Array()));
    report.dxf.flatPattern = { bytes: ptext.length, layers: [...new Set([...ptext.matchAll(/\n\s*8\r?\n(.*)\r?\n/g)].map((m) => m[1]))].slice(0, 16) };
    fs.writeFileSync(`${HERE}/out/sample-flat-pattern.dxf`, ptext);
    // The same pattern with options the app does not pass: a stated scale, no glue flaps (a cutting file), A1 paper.
    const cut = K.paperModel(root.plain, K.query(root.plain).faceIds(), { paper: { size: 'A1', orientation: 'landscape' }, scale: 0.02, flaps: false, angles: false });
    report.dxf.patternOptions = { scale: cut.scale, pages: cut.pages.length, svgBytes: K.paperPageSvg(cut.pages[0]).length };
}

// ── Quantities: what a CSV would hold, from kernel queries alone ──
{
    const rows = [];
    const used = new Map();
    for (const i of file.insts) used.set(i.defId, (used.get(i.defId) || 0) + 1);
    for (const [id, d] of defs) {
        const q = K.query(d.plain), mp = q.massProperties(), b = q.bounds();
        rows.push({ name: d.name, count: used.get(id) || 0, volume_m3: mp ? +mp.volume.toFixed(4) : null, area_m2: mp?.surfaceArea !== undefined ? +mp.surfaceArea.toFixed(3) : null, size_m: b ? [0, 1, 2].map((k) => +(b.max[k] - b.min[k]).toFixed(3)) : null });
    }
    report.quantities = { massPropertyKeys: Object.keys(K.query(root.plain).massProperties() || {}), rows };
}
fs.writeFileSync(`${HERE}/out-addons-on-sample.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
