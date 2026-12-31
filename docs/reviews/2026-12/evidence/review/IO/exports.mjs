// What the three export commands of the real application write.
// Drives the app in headless Chromium (served read-only with the production headers) and
// analyses the text each export returns. Outputs go into ./out.
// Run: node exports.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { open } from './browser.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = `${HERE}/out`;
fs.mkdirSync(OUT, { recursive: true });
const count = (text, re) => (text.match(re) || []).length;
const report = {};

/** Parse ASCII STL into triangles of vertex keys (the text of each vertex line). */
function parseStl(text) {
    const tris = [], v = [];
    for (const line of text.split('\n')) {
        if (line.startsWith('vertex ')) { v.push(line.slice(7)); if (v.length === 3) { tris.push(v.splice(0, 3)); } }
    }
    return tris;
}
/** Edge statistics of a triangle soup welded by exact coordinate text. */
function manifold(tris) {
    const edges = new Map();
    let degenerate = 0, vol = 0;
    for (const t of tris) {
        if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) { degenerate++; continue; }
        for (let i = 0; i < 3; i++) {
            const a = t[i], b = t[(i + 1) % 3];
            const key = a < b ? `${a}|${b}` : `${b}|${a}`;
            const e = edges.get(key) || { fwd: 0, rev: 0 };
            if (a < b) e.fwd++; else e.rev++;
            edges.set(key, e);
        }
        const [p, q, r] = t.map((s) => s.split(' ').map(Number));
        vol += (p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
    }
    let open = 0, over = 0, misoriented = 0;
    for (const e of edges.values()) {
        const n = e.fwd + e.rev;
        if (n === 1) open++; else if (n > 2) over++; else if (e.fwd !== 1 || e.rev !== 1) misoriented++;
    }
    return { triangles: tris.length, degenerate, edges: edges.size, openEdges: open, edgesSharedByMoreThanTwo: over, misorientedPairs: misoriented, signedVolume: vol };
}
const stepSummary = (text) => ({
    bytes: text.length,
    products: [...text.matchAll(/PRODUCT\('([^']*)','([^']*)'/g)].map((m) => m[1]),
    assemblyOccurrences: count(text, /NEXT_ASSEMBLY_USAGE_OCCURRENCE/g),
    solids: count(text, /MANIFOLD_SOLID_BREP/g),
    surfaceModels: count(text, /SHELL_BASED_SURFACE_MODEL/g),
    faces: count(text, /ADVANCED_FACE/g),
    planes: count(text, /=\s*PLANE\(/g),
    cylinders: count(text, /CYLINDRICAL_SURFACE/g),
    bsplineSurfaces: count(text, /B_SPLINE_SURFACE/g),
    colours: count(text, /COLOUR_RGB/g),
    lengthUnit: /SI_UNIT\(\$,\.METRE\.\)/.test(text) ? 'metre' : /SI_UNIT\(\.MILLI\.,\.METRE\.\)/.test(text) ? 'millimetre' : '?',
    header: text.slice(0, text.indexOf('ENDSEC;')).replace(/\s+/g, ' ').slice(0, 400),
});
const pdfSummary = (text) => ({
    bytes: text.length,
    pages: count(text, /\/Type\s*\/Page[^s]/g),
    mediaBox: (text.match(/\/MediaBox\s*\[([^\]]*)\]/) || [])[1],
    title: (text.match(/\/Title\s*\(([^)]*)\)/) || [])[1],
    fonts: [...new Set([...text.matchAll(/\/BaseFont\s*\/(\w+)/g)].map((m) => m[1]))],
    hasImages: /\/Subtype\s*\/Image/.test(text),
});

// ───── 1. The sample building ─────
{
    const { page, close, errors } = await open({ query: '?sample' });
    const r = await page.evaluate(async () => {
        const P = window.plumbline, t = (f) => { const a = performance.now(); return f().then((v) => [v, performance.now() - a]); };
        const [step, stepMs] = await t(() => P.exportText('step'));
        const [stl, stlMs] = await t(() => P.exportText('stl'));
        const [pdf, pdfMs] = await t(() => P.exportText('pdf'));
        const json = JSON.stringify(P.serialize());
        // The same triangles the STL writer reads, per drawn part, in millimetres at 4 decimals.
        const parts = [{ name: 'Model (root)', part: P.doc.root, n: 1 }];
        const seen = new Map();
        for (const inst of P.doc.insts) { const d = P.defOf(inst); if (seen.has(d.id)) { seen.get(d.id).n++; continue; } const row = { name: d.name, part: d.part, n: 1 }; seen.set(d.id, row); parts.push(row); }
        const perPart = parts.map(({ name, part, n }) => {
            const p = part.geo?.pos, tris = [];
            const f = (i) => `${+(p[i] * 1000).toFixed(4)} ${+(p[i + 1] * 1000).toFixed(4)} ${+(p[i + 2] * 1000).toFixed(4)}`;
            if (p) for (let i = 0; i + 8 < p.length; i += 9) tris.push([f(i), f(i + 3), f(i + 6)]);
            const q = part.q, mp = q.massProperties();
            return { name, instances: n, tris, faces: q.counts().faceCount, bodies: q.bodies().map((b) => b.closed), kernelVolume: mp ? mp.volume : null, colours: part.colors.size };
        });
        return { step, stl, pdf, json, stepMs, stlMs, pdfMs, perPart, groups: P.doc.insts.length, defs: P.doc.defs.size, status: document.querySelector('#status')?.textContent };
    });
    fs.writeFileSync(`${OUT}/sample.step`, r.step); fs.writeFileSync(`${OUT}/sample.stl`, r.stl);
    fs.writeFileSync(`${OUT}/sample-flat.pdf`, Buffer.from(r.pdf, 'latin1')); fs.writeFileSync(`${OUT}/sample.plumbline.json`, r.json);
    const tris = parseStl(r.stl);
    report.sample = {
        groups: r.groups, definitions: r.defs,
        ms: { step: +r.stepMs.toFixed(1), stl: +r.stlMs.toFixed(1), pdf: +r.pdfMs.toFixed(1) },
        jsonBytes: r.json.length,
        step: stepSummary(r.step),
        stl: { bytes: r.stl.length, bytesPerTriangle: +(r.stl.length / tris.length).toFixed(1), binaryWouldBe: 84 + 50 * tris.length, firstLine: r.stl.split('\n')[0], whole: manifold(tris) },
        stlPerPart: r.perPart.map((p) => ({ name: p.name, instances: p.instances, kernelFaces: p.faces, closedBodies: p.bodies, paintedFaces: p.colours, ...manifold(p.tris), kernelVolume_mm3: p.kernelVolume === null ? null : p.kernelVolume * 1e9 })),
        pdf: pdfSummary(r.pdf),
        errors,
    };
    await close();
}

// ───── 2. Curved geometry: a block with a round hole through it (acceptance check 2 without the ridge) and a lone cylinder ─────
{
    const { page, close, errors } = await open({ query: '?empty' });
    const r = await page.evaluate(async () => {
        const P = window.plumbline, V = P.THREE.Vector3, FT = 0.3048;
        const v = (x, y, z) => new V(x * FT, y * FT, z * FT);
        const res = {};
        let a = await P.ops.rectangle([v(0, 0, 0), v(20, 0, 0), v(20, 14, 0), v(0, 14, 0)]);
        await P.ops.push(a.faces[0], 8 * FT);
        const q = P.doc.root.q;
        const front = q.pickFace([10 * FT, -5, 4 * FT], [0, 1, 0]);
        res.frontPicked = !!front;
        const c = await P.ops.circle(v(10, 0, 4), 1.5 * FT, new V(0, -1, 0), front.faceId);
        res.circleFaces = c?.faces?.length;
        const p = await P.ops.push(c.faces[0], -14 * FT);
        res.pushOk = !!p;
        res.stats = P.stats();
        res.surfaces = q.faceIds().map((id) => q.face(id).flat ? 'flat' : 'curved').reduce((m, k) => (m[k] = (m[k] || 0) + 1, m), {});
        res.step = await P.exportText('step');
        res.stl = await P.exportText('stl');
        res.pdf = await P.exportText('pdf');
        res.status = document.querySelector('#status')?.textContent;
        return res;
    });
    fs.writeFileSync(`${OUT}/holed-block.step`, r.step || ''); fs.writeFileSync(`${OUT}/holed-block.stl`, r.stl || '');
    if (r.pdf) fs.writeFileSync(`${OUT}/holed-block-flat.pdf`, Buffer.from(r.pdf, 'latin1'));
    const tris = parseStl(r.stl || '');
    const m = manifold(tris);
    report.holedBlock = {
        built: { frontPicked: r.frontPicked, circleFaces: r.circleFaces, pushOk: r.pushOk, volumeFt3: r.stats.volumeFt3, bodies: r.stats.bodies, problems: r.stats.problems, surfaces: r.surfaces },
        step: r.step ? stepSummary(r.step) : null,
        stl: { bytes: (r.stl || '').length, ...m, volumeFt3: m.signedVolume / 1e9 / 0.3048 ** 3, kernelVolumeFt3: r.stats.volumeFt3 },
        pdf: r.pdf ? pdfSummary(r.pdf) : null, status: r.status, errors,
    };
    await close();
}

fs.writeFileSync(`${OUT}/exports-report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
