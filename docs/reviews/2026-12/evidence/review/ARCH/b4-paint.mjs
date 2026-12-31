// B4: workaround 7 (face colors kept by the app) across operations that merge two parts.
import { open } from './browser.mjs';
const { page, close, errors } = await open({ query: '?sample' });
const out = await page.evaluate(async () => {
    const { doc, ops, defOf, K } = plumbline, res = {};
    const byName = (n) => doc.insts.find((i) => defOf(i).name === n);
    const painted = (part) => { const ids = part.q.faceIds(); return { faces: ids.length, painted: ids.filter((f) => part.colors.has(f)).length, colors: [...new Set(part.colors.values())], staleKeys: [...part.colors.keys()].filter((k) => part.q.kindOf(k) !== 'face').length }; };
    // 1. Union: "Porch deck" (all faces #c9a27a) takes one "Post" (all faces #f5f1e8)
    const deck = byName('Porch deck'), post = byName('Post');
    res.unionBefore = { deck: painted(defOf(deck).part), post: painted(defOf(post).part) };
    await ops.boolean('unite', deck, post);
    res.unionAfter = painted(defOf(deck).part);
    // 2. Explode: "Porch roof" (all faces #a8482e) into the walls model, which is not empty
    const canopy = byName('Porch roof');
    res.explodeBefore = { root: painted(doc.root), canopy: painted(defOf(canopy).part) };
    await ops.explode(canopy);
    res.explodeAfter = painted(doc.root);
    res.status = document.querySelector('#status').textContent;
    return res;
});
console.log(JSON.stringify(out, null, 1));
console.log('page errors:', errors);
await close();
