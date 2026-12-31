// E2: two independent edits applied in either order on two "replicas" (separate processes, same writer,
// same starting snapshot). Do they agree on geometry? on ids? on record order?
// node e2-order.mjs base            -> writes e2-base.json
// node e2-order.mjs AB|BA <writer>  -> prints signatures
import { readFileSync, writeFileSync } from 'node:fs';
import { K, load, newModel, must, canon, sha, summary, idsOf } from './lib.mjs';
const mode = process.argv[2], writer = process.argv[3] || null;
const FILE = new URL('./e2-base.json', import.meta.url);

if (mode === 'base') {
    await load('base');
    const m = newModel();
    const r = must(await K.draw.rectangle(m, { corners: [[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0]] }), 'rect');
    must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: 2.5 }), 'push');
    writeFileSync(FILE, JSON.stringify(K.saveModel(m)));
    console.log('base written', summary(m));
    process.exit(0);
}

await load(writer);
const loaded = K.loadModel(JSON.parse(readFileSync(FILE, 'utf8')), { tolerances: 'keep' });
const m = loaded.model, q = K.query(m);
const made = {};
const A = async () => { // a window in the front wall
    const r = must(await K.draw.rectangle(m, { corners: [[1, 0, 1], [2, 0, 1], [2, 0, 2], [1, 0, 2]] }), 'A.rect');
    const p = must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: -0.2 }), 'A.push');
    made.A = { drawn: r.created.faces, pushed: p.created.faces };
};
const B = async () => { // a round recess in the right wall
    const host = q.pickFace([10, 1.5, 1], [-1, 0, 0]).faceId;
    const r = must(await K.draw.circle(m, { center: [4, 1.5, 1], radius: 0.4, normal: [1, 0, 0], hostFaceId: host }), 'B.circle');
    const p = must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: -0.1 }), 'B.push');
    made.B = { drawn: r.created.faces, pushed: p.created.faces };
};
for (const step of mode) await (step === 'A' ? A : B)();

const doc = K.saveModel(m);
// Geometry without ids or order: every vertex position, and every face as (area, sorted corner positions), sorted.
const positions = doc.mesh.vertices.map((v) => JSON.stringify(v.position)).sort();
const faces = q.faceIds().map((f) => { const r = q.face(f); return JSON.stringify([r.area, r.outline.map((v) => JSON.stringify(q.position(v))).sort()]); }).sort();
console.log(JSON.stringify({
    mode, writer, summary: summary(m),
    geometry_positions_bits: sha(positions.join('|')),
    geometry_faces_bits: sha(faces.join('|')),
    save_idsAsDrawn: sha(canon(doc)),
    save_idsRenamedByFirstAppearance: sha(canon(doc, { renameIds: true })),
    faceIdOrder: sha(q.faceIds().join(',')),
    firstNewId: idsOf(doc).find((id) => !id.startsWith('base_')),
    made,
}, null, 1));
