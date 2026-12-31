// E5b: the realistic case for `reconcile`: three separate processes, two writers, files in between.
// node e5b-two-writers.mjs base | edit <writer> <A|B|INSET> <outfile> | merge <writer> <mineFile> <yoursFile>
import { readFileSync, writeFileSync } from 'node:fs';
import { K, load, newModel, must, summary, canon, sha } from './lib.mjs';
const [mode, writer, a, b] = process.argv.slice(2);
const dir = new URL('./', import.meta.url);
const read = (f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
const write = (f, d) => writeFileSync(new URL(f, dir), JSON.stringify(d));

if (mode === 'base') {
    await load('host');
    const m = newModel();
    const r = must(await K.draw.rectangle(m, { corners: [[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0]] }), 'rect');
    must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: 2.5 }), 'push');
    write('e5b-base.json', K.saveModel(m));
    console.log('base', summary(m));
} else if (mode === 'edit') {
    await load(writer);
    const m = K.loadModel(read('e5b-base.json'), { tolerances: 'keep' }).model, q = K.query(m);
    if (a === 'A') { // a window in the front wall
        const d = must(await K.draw.rectangle(m, { corners: [[1, 0, 1], [2, 0, 1], [2, 0, 2], [1, 0, 2]] }), 'rect');
        must(await K.offset(m, { mode: 'push', faceIds: [d.created.faces[0]], distance: -0.2 }), 'push');
    } else if (a === 'B') { // a round recess in the right wall
        const host = q.pickFace([10, 1.5, 1], [-1, 0, 0]).faceId;
        const d = must(await K.draw.circle(m, { center: [4, 1.5, 1], radius: 0.4, normal: [1, 0, 0], hostFaceId: host }), 'circle');
        must(await K.offset(m, { mode: 'push', faceIds: [d.created.faces[0]], distance: -0.1 }), 'push');
    } else if (a === 'INSET') { // the app's Offset tool on the top (app.js:437-450): inset, then erase the corner edges, then push the ring up
        const top = q.pickFace([2, 1.5, 10], [0, 0, -1]).faceId;
        const r = must(await K.offset(m, { mode: 'inset', faceIds: [top], distance: 0.3 }), 'inset');
        const fresh = new Set(r.created.vertices), corner = new Set();
        for (const h of r.created.halfEdges) { const id = q.edgeIdOf(h), e = id && q.edge(id); if (e && fresh.has(e.start) !== fresh.has(e.end)) corner.add(id); }
        if (corner.size) must(await K.erase(m, { entityIds: [...corner] }), 'erase corners');
        const ring = q.pickFace([0.1, 0.1, 10], [0, 0, -1]).faceId; // the ring is a new face: the top's old id is gone after the erase
        must(await K.offset(m, { mode: 'push', faceIds: [ring], distance: 0.5 }), 'push ring');
    }
    const doc = K.saveModel(m);
    write(b, doc);
    console.log(`edit ${a} by ${writer}:`, summary(m), '| recorded edits', doc.since?.edits?.map((e) => `${e.verb}@${e.firstId ?? '-'}`));
} else if (mode === 'merge') {
    await load(writer);
    const base = read('e5b-base.json'), mine = read(a), yours = read(b);
    const t0 = performance.now();
    const res = await K.reconcile(base, mine, yours);
    console.log(`merge by ${writer}: ok`, res.ok, '| ran', res.ran.map((e) => `${e.verb}@${e.firstId ?? '-'}`), '| conflicts', res.conflicts.length, '| ms', +(performance.now() - t0).toFixed(1));
    if (res.ok) {
        const doc = K.saveModel(res.model);
        console.log('  result', summary(res.model), '| merged record:', JSON.stringify({ ...doc.merged, ran: doc.merged?.ran?.length, picked: doc.merged?.picked?.length }));
        console.log('  geometry hash (ids renamed)', sha(canon(doc, { renameIds: true })), '| id tags in result:', [...new Set(doc.mesh.faces.map((f) => f.id.split('_')[0]))]);
    } else for (const c of res.conflicts.slice(0, 8)) console.log('  conflict', c.kind, c.id ?? '', c.field ?? '');
}
