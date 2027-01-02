// A model is saved and loaded as one plain object per corner, half-edge and face.
// No register row: Plumbline packs the objects into tables for its file (D011), which costs time on top.
//
// Feature request: save and load a model as typed arrays
//
// What you are trying to do:
//   Open and save a whole building. Ours has 1,000 different parts with 103,394 faces. In Node 22 with 0.2.2 it takes 2.7 s
//   to parse the JSON and load every part, and 1.2 s to save them and write the JSON, in time of the thread.
//   Over a third of the load fills the spatial index, which `validate` and `tessellate().frame()` never read.
//   About a third of the save copies curve and surface records through JSON text.
// What you would like:
//   A second form beside the JSON one, which stays as it is: saveModel(model, { form: 'arrays' }), and `loadModel` takes
//   either form. It holds typed arrays for positions, links and outlines, a table of ids, and the curves and surfaces.
//   Both forms give the same model, with the same ids in the same order, and the same refusals.
//   Three smaller steps would each help alone: fill the spatial index when something first reads it, copy the records in
//   `saveModel` member by member, and let `validate` sum the flux of each face where it only needs the volume of a shell.
// What you have tried instead:
//   Packing the JSON form into typed arrays ourselves. The file gets smaller, but the objects are still made on both sides.
//   A trial patch of about 300 lines on 0.2.2, with arrays and a late index, loaded the same building in 0.84 s and saved it
//   in 0.30 s. For 100 parts the records, the problems, the drawing and the result of a push were equal to today's.
import { draw, loadKernel, loadModel, Model, offset, saveModel } from '@commonplace-technologies/kernel';

await loadKernel();
const model = new Model();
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
const options = /** @type {any} */ ({ form: 'arrays' }),
    saved = /** @type {any} */ (saveModel)(model, options);
/** Whether typed arrays are anywhere in a saved model. */
const holdsArrays = (value) =>
    ArrayBuffer.isView(value) || (!!value && typeof value === 'object' && Object.values(value).some(holdsArrays));
const plain = saveModel(model),
    start = performance.now(),
    { ok } = loadModel(plain),
    time = (performance.now() - start).toFixed(0);

console.log(
    `Now:    ${Object.values(plain.mesh).flat().length} objects for 600 faces, loaded (${ok}) in ${time} ms; typed arrays: ${holdsArrays(saved)}`,
);
console.log('Wanted: a form of typed arrays that loadModel takes');
const closed = holdsArrays(saved) && loadModel(saved).ok;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
