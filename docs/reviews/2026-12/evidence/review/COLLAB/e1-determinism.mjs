// E1: the same verbs twice in fresh models, in one process; print hashes to compare across processes.
// node e1-determinism.mjs [writer]
import { K, load, seq, newModel, canon, idsOf, sha, summary } from './lib.mjs';
const writer = process.argv[2] || null;
await load(writer);

const run = async () => { const m = newModel(); const log = await seq(m); return { m, log, doc: K.saveModel(m) }; };
const a = await run();
const b = await run();

const raw = (d) => JSON.stringify(d);
const out = {
    writer,
    firstIdA: idsOf(a.doc)[0], firstIdB: idsOf(b.doc)[0], idCount: idsOf(a.doc).length,
    rawBytesEqual_sameProcess: raw(a.doc) === raw(b.doc),
    equalWithoutVersion_sameProcess: raw({ ...a.doc, version: 0 }) === raw({ ...b.doc, version: 0 }),
    equalWithoutVolatile_idsAsDrawn_sameProcess: canon(a.doc) === canon(b.doc),
    equalWithoutVolatile_idsRenamed_sameProcess: canon(a.doc, { renameIds: true }) === canon(b.doc, { renameIds: true }),
    hash_raw: sha(raw(a.doc)),
    hash_noVersion: sha(raw({ ...a.doc, version: 0 })),
    hash_noVolatile_idsAsDrawn: sha(canon(a.doc)),
    hash_noVolatile_idsAsDrawn_withLineageCamera: sha(canon(a.doc, { dropLineage: false })),
    hash_noVolatile_idsRenamed: sha(canon(a.doc, { renameIds: true })),
    hash_log_idsAsDrawn: sha(a.log),
    summary: summary(a.m),
};
console.log(JSON.stringify(out, null, 1));
