// Undo detaches a line that hangs into an opening from the outline of the opening.
// No register row: the shape stays the same, and tests/random/play.mjs leaves the difference out.
//
// Bug report: undo does not restore the outline of an opening that a line hangs into
//
// What you expected:
//   After an edit and `undo`, the model is as it was before the edit.
//   A box has an opening through it, and a rectangle is drawn on the box, partly over the opening.
//   Its lower side ends in the open air, on an edge that belongs to the outline of the opening and is no wire.
// What happened:
//   Any edit after that, here a rectangle far away, and `undo`: the edge has left the outline and is now a wire.
//   The counts and the positions are the same, and so is the volume up to its last digits.
//   `validate` finds nothing before or after.
import { draw, loadKernel, Model, offset, query, undo } from '@commonplace-technologies/kernel';

await loadKernel();
const model = new Model(),
    q = query(model);
/** A rectangle in the plane y = 0, which holds the front of the box. Answers its newest face. */
async function drawFront(x0, z0, x1, z1) {
    /** @type {any} */
    const corners = [
        [x0, 0, z0],
        [x1, 0, z0],
        [x1, 0, z1],
        [x0, 0, z1],
    ];
    const { created } = await draw.rectangle(model, { corners });
    return created.faces.at(-1);
}
const look = () => {
    const holes = q.faceIds().flatMap((id) => q.face(id).holes.map((ring) => ring.length));
    return `outlines of the openings with ${holes.join(' and ')} corners, ${q.edgeIds().filter((id) => q.edge(id).wire).length} wires`;
};

const front = await drawFront(0, 0, 8, 4);
await offset(model, { mode: 'push', faceIds: [front], distance: -q.face(front).normal[1] });
await offset(model, { mode: 'push', faceIds: [await drawFront(2, 1, 6, 3)], distance: -1 });
await drawFront(4, 2, 7, 3);
const before = look();
await drawFront(20, 0, 21, 1);
undo(model);
const after = look();

console.log(`Now:    before an edit: ${before}; after the edit and undo: ${after}`);
console.log('Wanted: the same before and after');
const closed = before === after;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
