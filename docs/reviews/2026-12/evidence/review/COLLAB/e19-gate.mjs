// E19: is the kernel's time-budgeted "shed" path of the write-time gate reachable for an app model?
// (MeshPostconditionGate.js: a mesh that is not "scopable" stops being checked after a validation takes
// longer than 100 ms twice, or 300 ms once: a machine-speed-dependent decision.) Internals read for measurement only.
import { K, KROOT, load, newModel, must } from './lib.mjs';
const { meshOf } = await import(`${KROOT}/core/half-edge/ModelTable.js`);
const { JournalMap } = await import(`${KROOT}/core/half-edge/KernelJournal.js`);
const gate = await import(`${KROOT}/core/commands/MeshPostconditionGate.js`);
await load('ana');
const m = newModel();
must(await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]] }, height: 1 }), 'cuboid');
const mesh = meshOf(m);
console.log('new Model: halfEdges is a JournalMap (scopable)?', mesh.halfEdges instanceof JournalMap);
const l = K.loadModel(JSON.parse(JSON.stringify(K.saveModel(m))), { tolerances: 'keep' }).model;
console.log('loaded Model: scopable?', meshOf(l).halfEdges instanceof JournalMap, '| clone: scopable?', meshOf(m.clone()).halfEdges instanceof JournalMap);
console.log('gate exports:', Object.keys(gate).join(', '));
if (gate.getMeshPostconditionStatus) console.log('gate status for the model:', JSON.stringify(gate.getMeshPostconditionStatus(mesh)));
