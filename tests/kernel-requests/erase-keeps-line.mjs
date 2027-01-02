// One `erase` of everything leaves a line where three faces met.
// Workaround register row 12: Plumbline looks for such a line after each erase, and erases it again.
//
// Bug report: erase leaves the edge that three faces share, under another id
//
// What you expected:
//   An upright rectangle stands across a floor, and `erase` takes every face and every edge in one call. The model is empty.
// What happened:
//   `erase` answers `ok` with `edgesErased: 9`, although 10 edges were named. The edge that the three faces shared stays
//   as a line without a face. Its id is in `removed`, and the line is found under another id, which is not in `created`.
// Anything else:
//   The same line stays when only the edges are named. Nothing stays when the vertices are named too, or after a second
//   `erase` with the new id. An application that keeps the ids it named cannot see that something is left.
import { draw, erase, loadKernel, Model, query } from '@commonplace-technologies/kernel';

await loadKernel();
const model = new Model(),
    q = query(model);
await draw.rectangle(model, {
    corners: [
        [0, 0, 0],
        [4, 0, 0],
        [4, 4, 0],
        [0, 4, 0],
    ],
});
await draw.rectangle(model, {
    corners: [
        [2, 0, 0],
        [2, 4, 0],
        [2, 4, 3],
        [2, 0, 3],
    ],
});
const { ok } = await erase(model, { entityIds: [...q.faceIds(), ...q.edgeIds()] });
const { faceCount, edgeCount, vertexCount } = q.counts();

console.log(`Now:    erase answers ${ok}, and leaves ${faceCount} faces, ${edgeCount} edges, ${vertexCount} vertices`);
console.log('Wanted: erase answers true, and leaves 0 faces, 0 edges, 0 vertices');
const closed = ok && !faceCount && !edgeCount && !vertexCount;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
