// Does ordinary group work leak GPU geometries (not only New/Open)? 60 x: rectangle, push, make group, delete the group.
import { open, saveJSON } from './lib.mjs';
const s = await open({ query: '?empty', instrument: true }); const { page } = s;
const rows = await page.evaluate(async () => {
    const V = plumbline.THREE.Vector3, sel = plumbline.selection, rows = [];
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const rec = (c) => rows.push({ cycle: c, geometries: __perf.renderer.info.memory.geometries, groups: plumbline.doc.insts.length, undo: plumbline.history.undo.length });
    await frame(); rec(0);
    for (let c = 1; c <= 60; c++) {
        const r = await plumbline.ops.rectangle([new V(1, 1, 0), new V(2, 1, 0), new V(2, 2, 0), new V(1, 2, 0)]);
        await plumbline.ops.push(r.faces[0], 1); await frame();
        sel.faces.clear(); for (const f of plumbline.doc.root.q.faceIds()) sel.faces.add(f);
        await plumbline.ops.makeGroup(); await frame();
        await plumbline.ops.erase([], [plumbline.doc.insts[0]]); await frame();
        if (c % 20 === 0) rec(c);
    }
    return rows;
});
console.table(rows); saveJSON('leak-ops.json', rows); if (s.errors.length) console.log(s.errors);
await s.close();
