// E4b: the id counter is one per process (not per model); what a load and a change of writer do to it.
import { K, KROOT, load, newModel, must } from './lib.mjs';
const EID = await import(`${KROOT}/core/half-edge/EntityId.js`);
const mark = () => `${EID.entityIdTag()}@${EID.entityIdMark()}`;
const rect = (m, x) => K.draw.rectangle(m, { corners: [[x, 0, 0], [x + 1, 0, 0], [x + 1, 1, 0], [x, 1, 0]] });

await load('ana');
const a = newModel(), b = newModel();
console.log('start', mark());
let r = must(await rect(a, 0), 'rect a'); console.log('rectangle in model A -> face', r.created.faces[0], '| counter', mark());
r = must(await rect(b, 0), 'rect b'); console.log('rectangle in model B -> face', r.created.faces[0], '| counter', mark(), '(B continues A\'s counter)');
const saved = K.saveModel(a);

// a second call with another writer, then back: the public way to change who is drawing
await K.loadKernel({ writer: 'bob' }); console.log('\nloadKernel({writer:"bob"}) -> counter', mark());
r = must(await rect(a, 2), 'rect'); console.log('rectangle in model A as bob -> face', r.created.faces[0]);
await K.loadKernel({ writer: 'ana' }); console.log('loadKernel({writer:"ana"}) again -> counter', mark(), '(reset to 0)');
r = must(await rect(b, 2), 'rect');
const dup = K.query(a).faceIds().includes(r.created.faces[0]);
console.log('rectangle in model B as ana -> face', r.created.faces[0], '| is that id already a face of model A?', dup);

// a load reserves the ids it reads that carry the current tag
K.loadModel(JSON.parse(JSON.stringify(saved)));
console.log('\nafter loading a save that holds ana_ ids up to', saved.mesh.faces.at(-1).id, '-> counter', mark());
const other = { ...saved, mesh: JSON.parse(JSON.stringify(saved.mesh).replaceAll('ana_', 'cy_')) };
const before = mark(); K.loadModel(other);
console.log('after loading a save with only cy_ ids -> counter', mark(), '(unchanged:', before === mark(), ')');
