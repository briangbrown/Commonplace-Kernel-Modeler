// One light browser check: do painted faces keep their color through Explode and through a Boolean
// when they belong to the OTHER operand? (Workaround 7 carries color along became.faces[].from only: app.js:164-178.)
import { open } from './browser.mjs';
const { page, close, errors } = await open({ query: '?empty' });
const out = await page.evaluate(async () => {
    const { doc, ops, K, defOf, selection } = plumbline, res = {};
    const rect = (x0, y0, x1, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
    const m = doc.root.model;
    const mkGroup = async (x0, x1, color) => {
        const r = await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(x0, 0, x1, 2, 0) }, height: 2 });
        plumbline.syncView();
        selection.faces.clear(); selection.edges.clear(); selection.insts.clear();
        for (const f of r.created.faces) selection.faces.add(f);
        const g = await ops.makeGroup();
        if (color) await ops.paint([], color, [g.inst]);
        return g.inst;
    };
    // 1. Explode a painted group into a model that already holds a closed solid.
    await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: rect(20, 0, 22, 2, 0) }, height: 2 }); plumbline.syncView();
    const g1 = await mkGroup(0, 2, '#ff0000');
    res.groupColorsBefore = defOf(g1).part.colors.size;
    const rootBefore = doc.root.colors.size;
    const ex = await ops.explode(g1);
    res.explode = { ok: !!ex, status: document.querySelector('#status').textContent, rootColorsBefore: rootBefore, rootColorsAfter: doc.root.colors.size, rootFaces: doc.root.q.counts().faceCount };
    // 2. Boolean: unpainted A united with painted B (B is the "other" operand).
    const a = await mkGroup(40, 42, null), b = await mkGroup(41, 43, '#00ff00');
    const bColors = defOf(b).part.colors.size;
    const un = await ops.boolean('unite', a, b);
    res.unite = { ok: !!un, status: document.querySelector('#status').textContent, otherColorsBefore: bColors, resultColors: defOf(a).part.colors.size, resultFaces: defOf(a).part.q.counts().faceCount };
    // 3. Control: painted A (the receiving operand) united with unpainted B keeps its colors.
    const c = await mkGroup(60, 62, '#0000ff'), d = await mkGroup(61, 63, null);
    const un2 = await ops.boolean('unite', c, d);
    res.control = { ok: !!un2, resultColors: defOf(c).part.colors.size, resultFaces: defOf(c).part.q.counts().faceCount };
    return res;
});
console.log(JSON.stringify(out, null, 1));
if (errors.length) console.log('page errors:', errors.slice(0, 3));
await close();
