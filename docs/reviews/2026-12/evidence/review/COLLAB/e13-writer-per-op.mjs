// E13: can ids be made a pure function of the operation's place in a shared order using only the PUBLIC API?
// Idea: name a fresh writer for every operation (`loadKernel({ writer: 's' + seq })`), so the op's ids are
// `s<seq>_a0, s<seq>_a1, …` on every replica, whatever that replica drew before. Same "undone" setup as E9,
// where naive replay diverged. This is outside the documented intent of `writer` (one name per session).
// node e13-writer-per-op.mjs origin   then   node e13-writer-per-op.mjs join
import { readFileSync, writeFileSync } from 'node:fs';
import { K, load, newModel, must, canon, sha, summary } from './lib.mjs';
const mode = process.argv[2];
const file = (n) => new URL(`./e13-${n}.json`, import.meta.url);
await load(mode === 'origin' ? 'ana' : 'bob');   // the two replicas have different session writers
const call = (m, { verb, params }) => (verb.startsWith('draw.') ? K.draw[verb.slice(5)] : K[verb])(m, params);
const sortCarriers = (d) => { const o = JSON.parse(JSON.stringify(d)); for (const k of ['carriers', 'carrierOfFace', 'carrierOfHalfEdge']) o.mesh[k]?.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)); return o; };
const apply = async (m, op) => { await K.loadKernel({ writer: `s${op.seq.toString(36)}` }); return call(m, op); };

if (mode === 'origin') {
    const m = newModel();
    let r = must(await K.draw.rectangle(m, { corners: [[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0]] }), 'rect');
    must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: 2.5 }), 'push');
    must(await K.draw.line(m, { points: [[0, 1.5, 2.5], [4, 1.5, 2.5]] }), 'line'); K.undo(m);   // ids used up, not in the save
    writeFileSync(file('snapshot'), JSON.stringify(K.saveModel(m)));
    const log = [];
    let op = { seq: 41, verb: 'draw.rectangle', params: { corners: [[1, 0, 1], [2, 0, 1], [2, 0, 2], [1, 0, 2]] } };
    r = must(await apply(m, op), 'op 41'); log.push(op);
    op = { seq: 42, verb: 'offset', params: { mode: 'push', faceIds: [r.created.faces[0]], distance: -0.2 } };
    must(await apply(m, op), 'op 42'); log.push(op);
    writeFileSync(file('log'), JSON.stringify(log));
    console.log(JSON.stringify({ mode, opBytes: log.map((o) => JSON.stringify(o).length), secondOpNames: log[1].params.faceIds, final: sha(canon(sortCarriers(K.saveModel(m)))), summary: summary(m) }));
} else {
    const m = K.loadModel(JSON.parse(readFileSync(file('snapshot'), 'utf8')), { tolerances: 'keep' }).model;
    // the joiner has done unrelated work first, in another model, under its own writer
    must(await K.draw.cuboid(newModel(), { base: { kind: 'rectangle', corners: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]] }, height: 1 }), 'cuboid');
    const results = [];
    for (const op of JSON.parse(readFileSync(file('log'), 'utf8'))) { const res = await apply(m, op); results.push(res.ok ? `ok (made face ${res.created.faces[0] ?? '-'})` : `REFUSED ${res.error.code}`); }
    console.log(JSON.stringify({ mode, results, final: sha(canon(sortCarriers(K.saveModel(m)))), summary: summary(m) }));
}
