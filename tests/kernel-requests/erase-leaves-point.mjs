// `erase` leaves a point where an erased line went through an erased face.
// Workaround register row 11: Plumbline erases each point that no line reaches after every other erase.
//
// Bug report: erase leaves an isolated vertex where a side of one face met the inside of another
//
// What you expected:
//   Two rectangles go through each other, and `erase` takes every face and every edge in one call. The model is empty.
// What happened:
//   One vertex stays, where a side of the upright rectangle met the inside of the flat one. It belongs to no edge, and
//   `bodies()` counts it as a body that is not closed.
// Anything else:
//   Nothing is left when the edges are erased one after another. A second `erase` with the id of the vertex takes it.
import { draw, erase, loadKernel, Model, query } from '@commonplace-technologies/kernel';

await loadKernel();
const model = new Model(),
    q = query(model);
await draw.rectangle(model, {
    corners: [
        [0, 0, 0],
        [6, 0, 0],
        [6, 6, 0],
        [0, 6, 0],
    ],
});
await draw.rectangle(model, {
    corners: [
        [2, -1, -1],
        [2, 3, -1],
        [2, 3, 3],
        [2, -1, 3],
    ],
});
const { ok } = await erase(model, { entityIds: [...q.faceIds(), ...q.edgeIds()] });
const { faceCount, edgeCount, vertexCount } = q.counts();

console.log(`Now:    erase answers ${ok}, and leaves ${faceCount} faces, ${edgeCount} edges, ${vertexCount} vertices`);
console.log('Wanted: erase answers true, and leaves 0 faces, 0 edges, 0 vertices');
const closed = ok && !faceCount && !edgeCount && !vertexCount;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
