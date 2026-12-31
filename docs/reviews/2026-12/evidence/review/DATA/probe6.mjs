// Probe 6: what happens to paint across a Boolean, with colors in the app's map (as app.js
// followColors does it, lines 164-178) and with colors on the kernel's face records.
// Also: ids when two operands are clones of one source. Run: node probe6.mjs
import { K, newModel, must, rect } from './shapes.mjs';

const colored = (model, color) => { const d = JSON.parse(JSON.stringify(K.saveModel(model))); for (const f of d.mesh.faces) f.color = color; return K.loadModel(d, { tolerances: 'keep' }).model; };
const cube = async (x, s = 2) => { const m = newModel(); must(await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(x, 0, x + s, s, 0) }, height: s }), 'cube'); return m; };

// the app's rule, copied from Tx.followColors
function followColors(colors, r) {
    const lines = r.became?.faces;
    if (!lines || !colors.size) return colors;
    const before = colors, after = new Map(before);
    for (const b of lines) { if (b.kind === 'removed') continue; if (!after.has(b.face)) { const src = (b.from || []).find((f) => before.has(f)); if (src) after.set(b.face, before.get(src)); } }
    for (const b of lines) if (b.kind === 'removed') after.delete(b.face);
    return after;
}

for (const verb of ['unite', 'subtract']) {
    // A. the app's way: two maps, only the first operand's is followed (app.js 566: tx.k(defOf(a).part, ...))
    const a = await cube(0), b = await cube(1);
    const colorsA = new Map(K.query(a).faceIds().map((f) => [f, '#aa0000'])), colorsB = new Map(K.query(b).faceIds().map((f) => [f, '#0000bb']));
    const r = must(await K[verb](a, { other: b }), verb);
    const q = K.query(a), after = followColors(colorsA, r);
    const fromB = r.became.faces.filter((l) => (l.from || []).some((f) => colorsB.has(f)));
    console.log(`${verb}: result faces ${q.counts().faceCount} | painted by the app's rule ${q.faceIds().filter((f) => after.has(f)).length} | unpainted ${q.faceIds().filter((f) => !after.has(f)).length} | became lines that name a face of the second operand: ${fromB.length}`);
    console.log(`   a sample of became lines: ${JSON.stringify(r.became.faces.slice(0, 3))}`);
    console.log(`   result ids that are also ids of the second operand: ${q.faceIds().filter((f) => colorsB.has(f)).length}`);

    // B. colors on the kernel's records of both operands
    const ka = colored(await cube(0), '#aa0000'), kb = colored(await cube(1), '#0000bb');
    must(await K[verb](ka, { other: kb }), verb);
    const kq = K.query(ka), tally = {};
    for (const f of kq.faceIds()) { const c = kq.face(f).color ?? 'none'; tally[c] = (tally[c] || 0) + 1; }
    console.log(`   with colors on the kernel records: ${JSON.stringify(tally)}`);
}

// C. two operands cut from clones of one source hold the same ids
{
    const src = await cube(0);
    const c1 = src.clone(), c2 = src.clone();
    must(await K.move(c2, { matrix: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 1, 1, 1] } }), 'move');
    const ids1 = new Set(K.query(c1).faceIds()), shared = K.query(c2).faceIds().filter((f) => ids1.has(f)).length;
    const r = await K.unite(c1, { other: c2 });
    const q = K.query(c1);
    console.log(`\nclones: face ids the two operands share before the union: ${shared} of 6 | union ok ${r.ok}${r.ok ? '' : ' ' + r.error?.message} | result faces ${q.counts().faceCount} | distinct ids ${new Set(q.faceIds()).size} | validate problems ${K.validate(c1).problems.length}`);
}
