// E0: what a saved model looks like (top-level keys, one record of each kind, volatile fields).
import { K, load, seq, newModel, summary } from './lib.mjs';
await load();
const m = newModel();
const log = await seq(m);
const doc = K.saveModel(m);
console.log('top-level keys:', Object.keys(doc));
console.log('mesh keys:', Object.keys(doc.mesh));
console.log('version:', doc.version, '| since:', doc.since ? Object.keys(doc.since) : null);
console.log('summary:', summary(m));
console.log('vertex[0]:', JSON.stringify(doc.mesh.vertices[0]));
console.log('halfEdge[0]:', JSON.stringify(doc.mesh.halfEdges[0]));
console.log('face[0]:', JSON.stringify(doc.mesh.faces[0]).slice(0, 900));
for (const k of Object.keys(doc.mesh)) if (!['vertices', 'halfEdges', 'faces'].includes(k)) console.log(`mesh.${k}:`, JSON.stringify(doc.mesh[k]).slice(0, 300));
console.log('log (what was sent):');
for (const e of log) console.log('  ', JSON.stringify(e).length, 'bytes', JSON.stringify(e).slice(0, 160));
