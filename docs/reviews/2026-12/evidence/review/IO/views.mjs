// Vector drawings from the bundle the app already ships: K.viewDrawing over the untouched sample
// building (root + every group placed by its matrix), written with K.paperPageSvg and K.paperPagesPdf.
// Measures time and size per view and style, and renders two of them to PNG to be looked at.
// Run: node views.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { open } from './browser.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const { page, browser, close, errors } = await open({ query: '?sample' });
const res = await page.evaluate(async () => {
    const P = window.plumbline, K = P.K, out = { rows: [], files: {} };
    const bodies = [{ model: P.doc.root.model }, ...P.doc.insts.map((i) => ({ model: P.defOf(i).part.model, matrix: Array.from(i.matrix.elements) }))];
    const colourOf = (faceId, body) => (body === 0 ? P.doc.root : P.defOf(P.doc.insts[body - 1]).part).colors.get(faceId) || null;
    const views = { front: [0, 1, 0], right: [-1, 0, 0], top: [0, 0, -1], iso: [-1, 1, -0.8] };
    const pages = [];
    for (const style of ['cad', 'technical', 'diagrammatic']) for (const [name, direction] of Object.entries(views)) {
        const a = performance.now();
        const v = K.viewDrawing(bodies, { direction, page: { width: 420, height: 297, margin: 15 }, style, hidden: style === 'cad' ? 'dashed' : 'omit', faceColors: colourOf, ...(name === 'iso' ? {} : { scale: 20 }) });
        const ms = +(performance.now() - a).toFixed(1);
        const svg = K.paperPageSvg(v);
        out.rows.push({ style, view: name, ms, strokes: v.lines.length, fills: v.fills.length, layers: [...new Set(v.lines.map((l) => l.layer))].join('+'), scale_mmPerMeter: +v.view.scale.toFixed(3), svgBytes: svg.length });
        if ((style === 'cad' && name === 'front') || (style === 'diagrammatic' && name === 'iso') || (style === 'technical' && name === 'front')) out.files[`${style}-${name}`] = svg;
        if (style === 'cad') pages.push(v);
    }
    const a = performance.now();
    const pdf = K.paperPagesPdf(pages, 'Sample building');
    out.pdf = { ms: +(performance.now() - a).toFixed(1), bytes: pdf.length, pages: (pdf.match(/\/Type\s*\/Page\b/g) || []).length, startsWith: pdf.slice(0, 8) };
    out.pdfText = pdf;
    out.viewKeys = Object.keys(pages[0].view);
    return out;
});
fs.writeFileSync(`${HERE}/out/views-cad.pdf`, Buffer.from(res.pdfText, 'latin1')); delete res.pdfText;
const plain = await browser.newPage({ viewport: { width: 1260, height: 891 } });
for (const [name, svg] of Object.entries(res.files)) {
    fs.writeFileSync(`${HERE}/out/view-${name}.svg`, svg);
    await plain.setContent(`<body style="margin:0;background:#fff">${svg.replace('<svg ', '<svg style="width:1260px;height:891px" ')}</body>`);
    await plain.screenshot({ path: `${HERE}/out/view-${name}.png` });
}
delete res.files;
res.errors = errors;
await close();
fs.writeFileSync(`${HERE}/out-views.json`, JSON.stringify(res, null, 2));
console.table(res.rows);
console.log(JSON.stringify({ pdf: res.pdf, viewKeys: res.viewKeys, errors: res.errors }));
