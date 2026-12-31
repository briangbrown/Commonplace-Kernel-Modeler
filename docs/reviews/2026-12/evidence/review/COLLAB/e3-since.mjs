// E3: what the kernel itself records about edits in a save (`since.edits`), in the flow the app uses:
// a model loaded from a save, edited, saved again. Also: undo, a Boolean (operand is a Model), a clone, reload.
import { K, load, newModel, must, summary } from './lib.mjs';
await load(process.argv[2] || null);

const m0 = newModel();
let r = must(await K.draw.rectangle(m0, { corners: [[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0]] }), 'rect');
must(await K.offset(m0, { mode: 'push', faceIds: [r.created.faces[0]], distance: 2.5 }), 'push');
const v0 = K.saveModel(m0);
console.log('never-loaded model: has since?', 'since' in v0, '| version', v0.version);

// The app's reload path: deserializeDoc -> K.loadModel(p.mesh, { tolerances: 'keep' }) (app.js:116)
const m = K.loadModel(JSON.parse(JSON.stringify(v0)), { tolerances: 'keep' }).model;
r = must(await K.draw.rectangle(m, { corners: [[1, 0, 1], [2, 0, 1], [2, 0, 2], [1, 0, 2]] }), 'rect');
must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: -0.2 }), 'push');
r = must(await K.draw.line(m, { points: [[0, 1.5, 2.5], [4, 1.5, 2.5]] }), 'line');
must(await K.transformEntities(m, { entityIds: r.value.halfEdgeIds, matrix: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 1] } }, { bend: 'fold' }), 'move');
const v1 = K.saveModel(m);
console.log('\nloaded + 4 verbs: since.version === v0.version?', v1.since?.version === v0.version);
console.log('since.edits:');
for (const e of v1.since?.edits || []) console.log('  ', JSON.stringify(e));
const size = (x) => JSON.stringify(x ?? null).length;
console.log('bytes: mesh', size(v1.mesh), '| since.became', size(v1.since?.became), '| since.edits', size(v1.since?.edits));

// a dry run and a refused verb are not recorded
await K.offset(m, { mode: 'push', faceIds: [K.query(m).faceIds()[0]], distance: 0.3 }, { dryRun: true });
const bad = await K.erase(m, { entityIds: ['no-such-id'] });
console.log('\nrefused erase:', bad.ok, bad.error?.code, bad.error?.kind, '| edits after dry run + refusal:', K.saveModel(m).since?.edits?.length);

// undo takes the edit out of the record; redo puts it back
K.undo(m);
console.log('after undo: edits', K.saveModel(m).since?.edits?.length);
K.redo(m);
console.log('after redo: edits', K.saveModel(m).since?.edits?.length);

// a clone: does it keep the base version and the record?
const c = m.clone();
const vc = K.saveModel(c);
console.log('\nclone: has since?', 'since' in vc, '| same ids as source?', JSON.stringify(K.query(c).faceIds()) === JSON.stringify(K.query(m).faceIds()), '| model.id differs?', c.id !== m.id);

// a Boolean: the operand is a live Model, so it cannot be written down
const tool = newModel();
must(await K.draw.cuboid(tool, { base: { kind: 'rectangle', corners: [[3, 1, 0], [5, 1, 0], [5, 2, 0], [3, 2, 0]] }, height: 1 }), 'cuboid');
must(await K.subtract(m, { other: tool }), 'subtract');
const v2 = K.saveModel(m);
console.log('\nafter subtract: has since?', 'since' in v2, '| has since.edits?', !!v2.since?.edits, '| became faces', v2.since?.became?.faces?.length, summary(m));

// reload v1 (as the app does on every page load) and keep editing: does the record keep growing across sessions?
const again = K.loadModel(JSON.parse(JSON.stringify(v1)), { tolerances: 'keep' }).model;
r = must(await K.draw.rectangle(again, { corners: [[2.5, 0, 1], [3.5, 0, 1], [3.5, 0, 2], [2.5, 0, 2]] }), 'rect');
const v3 = K.saveModel(again);
console.log('\nreloaded v1 + 1 verb: since.version is still v0?', v3.since?.version === v0.version, '| edits', v3.since?.edits?.length, '| bytes: mesh', size(v3.mesh), 'since', size(v3.since));
