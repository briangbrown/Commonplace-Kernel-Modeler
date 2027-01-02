// A push that takes in a corner of an open shape leaves a point there.
// Workaround register row 11: Plumbline erases each point that no line reaches after every push, as after every erase.
//
// Bug report: a push leaves an isolated vertex where it took in the corner of an open shape
//
// What you expected:
//   A floor reaches into the corner of a low box that has lost its top and its far side. Its part outside the box is
//   pushed up higher than the box. Every vertex of the result belongs to an edge.
// What happened:
//   `offset` answers `ok`, and the upper corner of the box that stood inside the new solid stays as a vertex without an
//   edge. `bodies()` counts it as a body with no faces that is not closed, and `validate` names no problem.
// Anything else:
//   Nothing stays when the box is closed. A later `erase` with the id of the vertex takes it.
import { draw, erase, loadKernel, Model, offset, query } from '@commonplace-technologies/kernel';

await loadKernel();
const model = new Model(),
    q = query(model);
/** Draws a rectangle on the ground. */
const floor = (x0, y0, x1, y1) =>
    draw.rectangle(model, {
        corners: [
            [x0, y0, 0],
            [x1, y0, 0],
            [x1, y1, 0],
            [x0, y1, 0],
        ],
    });
/** Pushes the face under a point of the ground up. */
const pushUp = (x, y, height) => {
    const { faceId } = q.pickFace([x, y, 9], [0, 0, -1]);
    return offset(model, { mode: 'push', faceIds: [faceId], distance: height * Math.sign(q.face(faceId).normal[2]) });
};
await floor(2, 2, 6, 6);
await pushUp(4, 4, 1);
const farTop = q.edgeIds().find((id) => q.edgePointAt(id, 0.5).join() === '4,6,1');
await erase(model, { entityIds: [farTop] }); // the top and the far side go with it
await floor(0, 0, 4, 4);
const { ok } = await pushUp(1, 1, 3);
const alone = q.vertexIds().filter((id) => !q.vertex(id).edgeIds.length);

console.log(`Now:    offset answers ${ok}, and ${alone.length} vertex has no edge`);
console.log('Wanted: offset answers true, and 0 vertices have no edge');
const closed = ok && !alone.length;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
