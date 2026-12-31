// B5: what one commit costs on the display side. syncView() re-tessellates every part and rebuilds every buffer,
// whatever the edit touched. CPU-side timings (headless Chromium, software GL; the WebGL draw itself is not timed).
import { open } from './browser.mjs';
const { page, close, errors } = await open({ query: '?sample' });
const out = await page.evaluate(async () => {
    const { doc, ops, defOf, K, THREE, history } = plumbline, res = {};
    const med = (xs) => xs.slice().sort((a, b) => a - b)[Math.floor(xs.length / 2)];
    const time = (fn, n = 15) => { const xs = []; for (let i = 0; i < n; i++) { const t = performance.now(); fn(); xs.push(performance.now() - t); } return +med(xs).toFixed(2); };
    const timeAsync = async (fn, n = 9) => { const xs = []; for (let i = 0; i < n; i++) { const t = performance.now(); await fn(); xs.push(performance.now() - t); } return +med(xs).toFixed(2); };
    const describe = () => { const parts = new Set([doc.root, ...doc.insts.map((i) => defOf(i).part)]); let faces = 0, tris = 0; for (const p of parts) { faces += p.q.counts().faceCount; tris += p.geo.count / 3; } return { instances: doc.insts.length, partsTessellated: parts.size, faces, triangles: tris }; };
    const measure = async (label) => {
        const d = describe();
        const sync = time(() => plumbline.syncView());
        // tessellation alone: a fresh tessellation per part (what buildGeo does) versus asking one kept tessellation for its next frame
        const parts = [...new Set([doc.root, ...doc.insts.map((i) => defOf(i).part)])];
        const fresh = time(() => { for (const p of parts) K.tessellate(p.model).frame({ curvature: false, faceDebug: false }); });
        const kept = parts.map((p) => K.tessellate(p.model)); for (const t of kept) t.frame({ curvature: false, faceDebug: false });
        const again = time(() => { for (const t of kept) t.frame({ curvature: false, faceDebug: false }); });
        // an edit that does no kernel work at all: paint one face, then undo
        const f = doc.root.q.faceIds()[0];
        const paint = await timeAsync(async () => { await ops.paint([f], '#4f7a8a'); await plumbline.undo(); });
        res[label] = { ...d, syncViewMs: sync, tessellateFreshAllPartsMs: fresh, tessellateKeptNoChangeMs: again, paintPlusUndoMs: paint, perActionFixedMs: +(paint / 2).toFixed(2) };
    };
    await measure('sample building');
    // 60 more instances of ONE definition (the post): placements grow, parts do not
    const post = doc.insts.find((i) => defOf(i).name === 'Post');
    await ops.arrayCopies('Copy array', [{ defId: post.defId, matrix: post.matrix.clone() }], [], 60, (k) => new THREE.Matrix4().makeTranslation(0.4 * k, -3, 0));
    await measure('sample + 60 copies of one definition');
    // 60 unique definitions: parts grow
    for (let i = 0; i < 60; i++) await ops.makeUnique(doc.insts[doc.insts.length - 1 - i]);
    await measure('sample + 60 unique definitions');
    return res;
});
console.log(JSON.stringify(out, null, 1));
console.log('page errors:', errors);
await close();
