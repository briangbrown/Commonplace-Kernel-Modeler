// Print sample records of a curved model's save. Run: node records.mjs
import { K, cylinders, boxWithHole } from './shapes.mjs';
const d = K.saveModel(await cylinders(1));
console.log('mesh keys', Object.keys(d.mesh));
console.log('half-edge with an arc:', JSON.stringify(d.mesh.halfEdges.find((h) => h.curve)));
console.log('curved face:', JSON.stringify(d.mesh.faces.find((f) => f.surface)));
console.log('carriers:', JSON.stringify(d.mesh.carriers).slice(0, 700));
console.log('carrierOfFace:', JSON.stringify(d.mesh.carrierOfFace), 'carrierOfHalfEdge:', JSON.stringify(d.mesh.carrierOfHalfEdge));
const h = K.saveModel(await boxWithHole());
console.log('box with hole: mesh keys', Object.keys(h.mesh), '| face with a hole:', JSON.stringify(h.mesh.faces.find((f) => f.innerLoops.length)));
console.log('curve kinds:', [...new Set(h.mesh.halfEdges.map((x) => x.curve?.type ?? 'line'))], '| surface kinds:', [...new Set(h.mesh.faces.map((x) => x.surface?.kind ?? 'planar'))]);
