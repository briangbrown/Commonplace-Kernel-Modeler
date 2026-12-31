// The sample building's file in a fresh session: where its bytes go. Run: node sampledoc.mjs
import zlib from 'node:zlib';
import { K, sampleBuilding, serializeLikeApp, time } from './shapes.mjs';
const B = (o) => Buffer.byteLength(typeof o === 'string' ? o : JSON.stringify(o), 'utf8');
const sample = await sampleBuilding();
const file = serializeLikeApp(sample), text = JSON.stringify(file);
const parts = [{ name: 'root (walls)', p: file.root, model: sample.root.model }, ...file.defs.map((d, i) => ({ name: d.name, p: d, model: sample.defs[i].model }))];
console.log('| part | faces | edges | vertices | mesh JSON B | carriers (ghosts) | carriers B | colors | colors B | placed |');
console.log('|---|---|---|---|---|---|---|---|---|---|');
for (const { name, p, model } of parts) {
    const n = K.query(model).counts(), c = p.mesh.mesh.carriers || [];
    console.log(`| ${name} | ${n.faceCount} | ${n.edgeCount} | ${n.vertexCount} | ${B(p.mesh)} | ${c.length} (${c.filter((x) => x.ghost).length}) | ${B(c)} | ${p.colors.length} | ${B(p.colors)} | ${p.id ? file.insts.filter((i) => i.defId === p.id).length : 1} |`);
}
const meshB = parts.reduce((s, x) => s + B(x.p.mesh), 0), colorB = parts.reduce((s, x) => s + B(x.p.colors), 0), instB = B(file.insts);
const stored = parts.reduce((s, x) => s + K.query(x.model).counts().faceCount, 0);
const placed = K.query(sample.root.model).counts().faceCount + file.insts.reduce((s, i) => s + K.query(sample.defs.find((d) => d.id === i.defId).model).counts().faceCount, 0);
const ghostB = parts.reduce((s, x) => s + B((x.p.mesh.mesh.carriers || []).filter((c) => c.ghost)), 0);
console.log(JSON.stringify({ fileBytes: B(text), meshBytes: meshB, colorBytes: colorB, instanceBytes: instB, wrapperBytes: B(text) - meshB - colorB - instB, ghostCarrierBytes: ghostB,
    facesStored: stored, facesPlaced: placed, bytesPerStoredFace: Math.round(B(text) / stored), gzip: zlib.gzipSync(text).length, brotli5: zlib.brotliCompressSync(text, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }).length, brotli11: zlib.brotliCompressSync(text).length,
    prettyBytes: B(JSON.stringify(file, null, 1)), prettyLines: JSON.stringify(file, null, 1).split('\n').length }, null, 1));
const post = parts.find((x) => x.name === 'Post');
console.log('if the four posts were four separate definitions: +', 3 * (B(post.p.mesh) + B(post.p.colors) + 40), 'bytes');
const t = time(() => JSON.stringify(serializeLikeApp(sample)), 9), p = time(() => JSON.parse(text), 9);
const l = time(() => { const d = JSON.parse(text); for (const x of [d.root, ...d.defs]) K.loadModel(x.mesh, { tolerances: 'keep' }); }, 5);
console.log('serialize+stringify ms', t.ms.toFixed(2), '| parse ms', p.ms.toFixed(2), '| parse + six loadModel ms', l.ms.toFixed(2));
// the same document written again in a session that has drawn many ids: ids get longer
console.log('an id in this fresh session:', file.root.mesh.mesh.faces[0].id, '(', file.root.mesh.mesh.faces[0].id.length, 'chars )');
