// A saved state can only be opened as a new model. It cannot be put into the model that is open.
// No register row: undo by stored records is designed (D034) and not built yet.
//
// Feature request: the records that an edit changed, and a call that puts them into an open model
//
// What you are trying to do:
//   Undo that goes back past the opening of a file, and edits that arrive from another person or a program.
//   Both know which records an edit changed, usually a few in a large model. Today they have to call `loadModel` with the
//   whole document. That gives a new `Model`, whose faces are all filled with triangles again.
//   With 2,400 faces, one step back took about 250 ms in Chromium this way, 185 of them for triangles of faces that had not
//   changed. The kernel's own `undo` of the same edit took 59 ms, triangles included.
// What you would like:
//   The two halves of what `undo` and `redo` do inside, as public calls. For example:
//   const changes = changesOf(before, after); // two saved models; plain data: what was added, changed and removed
//   await applyChanges(model, changes); // refused when a record of the model is not as `before` has it
//   It counts as one edit with its own `became`, and keeps the ids, and the triangles of every face that did not change.
//   A result that carries its own changes would also save the comparison of two whole documents.
// What you have tried instead:
//   Comparing two results of `saveModel`, and loading the one to go back to. It gives the right model, so this is what we
//   plan to ship. As a trial only, we fed the internal `replayIntoMesh` with such a comparison: in 120 trials the records
//   were equal, `validate` found no problem, and with 2,400 faces a step took 41 ms with triangles.
import * as kernel from '@commonplace-technologies/kernel';

const { draw, loadKernel, loadModel, Model, offset, query, saveModel, tessellate, undo } = kernel;
await loadKernel();
/** Draws what has changed since the last call, as an application does after each edit. */
const show = (model) => tessellate(model).frame({ curvature: false, faceDebug: false });
/** What a piece of work takes, in milliseconds. */
async function time(work) {
    const start = performance.now();
    await work();
    return (performance.now() - start).toFixed(0);
}

// a floor with 100 blocks on it, one of which is raised
const model = new Model(),
    q = query(model);
for (let i = 0; i < 100; i++) {
    const [x, y] = [3 * (i % 10), 3 * Math.floor(i / 10)];
    const drawn = await draw.rectangle(model, {
        corners: [
            [x, y, 0],
            [x + 2, y, 0],
            [x + 2, y + 2, 0],
            [x, y + 2, 0],
        ],
    });
    await offset(model, { mode: 'push', faceIds: drawn.created.faces, distance: 1 });
}
show(model);
const before = saveModel(model),
    top = q.faceIds().find((id) => q.face(id).normal[2] > 0.9);
await offset(model, { mode: 'push', faceIds: [top], distance: 1 });
show(model);
const byUndo = await time(() => {
        undo(model);
        show(model);
    }),
    byLoad = await time(() => {
        const { model: loaded } = /** @type {any} */ (loadModel(before));
        show(loaded);
    });
const names = Object.keys(kernel).filter((name) => /changes|delta|replay/i.test(name));

console.log(
    `Now:    one step back in ${q.faceIds().length} faces takes ${byUndo} ms by undo, and ${byLoad} ms from the saved model`,
);
console.log(`        calls that take changed records: ${names.length}`);
console.log('Wanted: one that puts them into the open model, about as fast as undo');
const closed = names.length > 0;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
