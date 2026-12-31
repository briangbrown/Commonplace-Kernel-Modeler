// B2: the "type a new value after the fact" path (transact { replaceLast }) against stale tool state.
import { open, ft, FT } from './ui.mjs';

// ── (a) API level: a replaceLast transaction that records no step drops the step it replaced ──
{
    const u = await open({ query: '?empty' });
    const r = await u.page.evaluate(async () => {
        const { ops, THREE, history, doc } = plumbline;
        await ops.line([new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 0, 0)]);
        const before = { edges: doc.root.q.counts().edgeCount, undo: history.undo.map((t) => t.label), redo: history.redo.length };
        const res = await ops.transform('Move', { ids: ['no-such-id'] }, new THREE.Matrix4().makeTranslation(1, 0, 0), { replaceLast: true });
        const after = { edges: doc.root.q.counts().edgeCount, undo: history.undo.map((t) => t.label), redo: history.redo.length };
        return { before, result: res, after, status: document.querySelector('#status').textContent };
    });
    console.log('(a) API:', JSON.stringify(r));
    await u.close();
}

// ── (b) UI: move a face inside a group, leave the group, type a distance ──
{
    const u = await open({ query: '?empty' });
    const { page, click, key, type, hover, stats, labels, status, fit, boxFromOrigin, idle } = u;
    await boxFromOrigin(4, 4, 4);
    await key('Space'); await click(ft(2, 0, 2), { count: 3 }); await key('g'); await idle();
    await click(ft(2, 0, 2), { count: 2 });                                   // enter the group
    const entered = await page.evaluate(() => !!plumbline.state.editInst);
    await click(ft(2, 2, 4));                                                 // select the top face
    await key('m'); await click(ft(2, 2, 4)); await key('ArrowUp'); await hover(ft(2, 2, 5)); await type(`1'`);
    const afterMove = { vol: (await stats(0)).volumeFt3, ...(await labels()) };
    await key('Escape'); await key('Escape');                                 // clear the selection, then leave the group
    const left = await page.evaluate(() => ({ editing: !!plumbline.state.editInst, tool: plumbline.state.tool }));
    await type(`2'`);                                                         // "correct" the distance
    const afterType = { vol: (await stats(0)).volumeFt3, ...(await labels()), status: await status() };
    console.log('(b) UI move-in-group:', JSON.stringify({ entered, afterMove, left, afterType }));
    await u.close();
}

// ── (c) UI: copy loose geometry (the copy is a group with the same ids), push the copy's top, leave, type a distance ──
{
    const u = await open({ query: '?empty' });
    const { page, click, key, type, hover, stats, labels, status, fit, boxFromOrigin, idle, at } = u;
    await boxFromOrigin(4, 4, 4);
    await key('Space'); await click(ft(2, 0, 2), { count: 3 });
    await key('m'); await page.keyboard.down('Alt'); await click([0, 0, 0]); await page.keyboard.up('Alt');
    await key('ArrowRight'); await hover(ft(3, 0, 0)); await type(`10'`); await fit();
    const ids = await page.evaluate(() => { const a = plumbline.doc.root.q.faceIds(), b = plumbline.defOf(plumbline.doc.insts[0]).part.q.faceIds(); return { root: a, copy: b, same: JSON.stringify([...a].sort()) === JSON.stringify([...b].sort()) }; });
    await key('Space'); await key('Escape');
    await click(ft(12, 0, 2), { count: 2 });                                  // enter the copy
    const entered = await page.evaluate(() => !!plumbline.state.editInst);
    await key('p'); await click(ft(12, 2, 4));
    { const s = await at(ft(12, 2, 4)); await page.mouse.move(s.x, s.y - 60, { steps: 4 }); }
    await type(`1'`);
    const afterPush = { rootVol: (await stats()).volumeFt3, copyVol: (await stats(0)).volumeFt3, ...(await labels()) };
    await key('Escape');                                                      // leave the group (nothing is selected)
    const left = await page.evaluate(() => ({ editing: !!plumbline.state.editInst, tool: plumbline.state.tool }));
    await type(`2'`);                                                         // "correct" the push to 2'
    const afterType = { rootVol: (await stats()).volumeFt3, copyVol: (await stats(0)).volumeFt3, ...(await labels()), status: await status() };
    console.log('(c) UI push-in-copy:', JSON.stringify({ ids, entered, afterPush, left, afterType }));
    await u.close();
}
