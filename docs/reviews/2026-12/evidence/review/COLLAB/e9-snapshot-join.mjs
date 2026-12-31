// E9: can a replica that joins from a snapshot replay the same later operations as the replica that was there
// from the start? Two processes, same writer name (so the tag is the same); the joiner replays the exact
// {verb, params} the origin sent. Variant "clean": nothing was undone or erased before the snapshot.
// Variant "undone": one edit was made and undone before the snapshot (its ids are used up but not in the save).
// node e9-snapshot-join.mjs origin <clean|undone>   then   node e9-snapshot-join.mjs join <clean|undone>
import { readFileSync, writeFileSync } from 'node:fs';
import { K, KROOT, load, newModel, must, canon, sha, summary } from './lib.mjs';
const EID = await import(`${KROOT}/core/half-edge/EntityId.js`);
const [mode, variant] = process.argv.slice(2);
const file = (n) => new URL(`./e9-${variant}-${n}.json`, import.meta.url);
await load('ana');
const call = (m, { verb, params }) => (verb.startsWith('draw.') ? K.draw[verb.slice(5)] : K[verb])(m, params);

if (mode === 'origin') {
    const m = newModel(), q = K.query(m);
    let r = must(await K.draw.rectangle(m, { corners: [[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0]] }), 'rect');
    must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: 2.5 }), 'push');
    if (variant === 'undone') { must(await K.draw.line(m, { points: [[0, 1.5, 2.5], [4, 1.5, 2.5]] }), 'line'); K.undo(m); }
    writeFileSync(file('snapshot'), JSON.stringify(K.saveModel(m)));
    const counterAtSnapshot = EID.entityIdMark();
    // two later operations; the second names an id the first one made
    const log = [];
    const send = async (op) => { const first = EID.entityIdMark(); const res = must(await call(m, op), op.verb); log.push({ ...op, firstId: EID.entityIdOf(EID.entityIdTag(), first) }); return res; };
    r = await send({ verb: 'draw.rectangle', params: { corners: [[1, 0, 1], [2, 0, 1], [2, 0, 2], [1, 0, 2]] } });
    await send({ verb: 'offset', params: { mode: 'push', faceIds: [r.created.faces[0]], distance: -0.2 } });
    writeFileSync(file('log'), JSON.stringify(log));
    writeFileSync(file('final-origin'), JSON.stringify(K.saveModel(m)));
    console.log(JSON.stringify({ mode, variant, counterAtSnapshot, final: sha(canon(K.saveModel(m))), summary: summary(m), secondOpNames: log[1].params.faceIds }));
} else {
    const m = K.loadModel(JSON.parse(readFileSync(file('snapshot'), 'utf8')), { tolerances: 'keep' }).model;
    const counterAfterLoad = EID.entityIdMark();
    const results = [];
    for (const op of JSON.parse(readFileSync(file('log'), 'utf8'))) {
        // 'join-as': draw ids where the origin drew them (the kernel's internal drawEntityIdsAs, as its own rerun does)
        if (mode === 'join-as') { const p = EID.entityIdParts(op.firstId); EID.drawEntityIdsAs(p.tag, p.counter); }
        const res = await call(m, op); results.push(res.ok ? `ok (made face ${res.created.faces[0] ?? '-'})` : `REFUSED ${res.error.code}: ${res.error.message}`);
    }
    // compare with the origin's final save: as written, and with the carrier tables put in id order
    const sortCarriers = (d) => { const o = JSON.parse(JSON.stringify(d)); for (const k of ['carriers', 'carrierOfFace', 'carrierOfHalfEdge']) o.mesh[k]?.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)); return o; };
    const origin = JSON.parse(readFileSync(file('final-origin'), 'utf8')), mine = K.saveModel(m);
    console.log('  same as origin, as written:', canon(origin) === canon(mine), '| with carriers in id order:', canon(sortCarriers(origin)) === canon(sortCarriers(mine)),
        '| record order of vertices/halfEdges/faces equal:', ['vertices', 'halfEdges', 'faces'].every((k) => JSON.stringify(origin.mesh[k].map((r) => r.id)) === JSON.stringify(mine.mesh[k].map((r) => r.id))));
    console.log(JSON.stringify({ mode, variant, counterAfterLoad, results, final: sha(canon(K.saveModel(m))), summary: summary(m) }));
}
