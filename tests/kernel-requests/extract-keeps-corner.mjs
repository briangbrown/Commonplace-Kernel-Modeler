// `extract` leaves a corner on a straight edge, where a line ended that was not extracted.
// Workaround register row 6: isolate clones the model and erases the rest, which leaves no such corner.
//
// Bug report: extract keeps a corner that belongs to a line outside the selection
//
// What you expected:
//   A line ends in the middle of a side of a rectangle, and the face of the rectangle is extracted without the line.
//   The copy has four corners, as the rectangle has when the line is erased. Pushed, it is a box with six faces.
// What happened:
//   The copy has five corners, and the fifth lies on a straight side. Pushed, it has seven faces: two in one plane
//   where the side was.
// Anything else:
//   Erasing the corner from the copy is no general way out. On the outline of a hole, `erase` also fills the hole.
import { draw, erase, extract, loadKernel, Model, offset, query } from '@commonplace-technologies/kernel';

await loadKernel();
const model = new Model();
const { created } = await draw.rectangle(model, {
    corners: [
        [0, 0, 0],
        [4, 0, 0],
        [4, 3, 0],
        [0, 3, 0],
    ],
});
const line = await draw.line(model, {
    points: [
        [1, 0, 0],
        [1, -2, 0],
    ],
});
/** The corners of the one face in a model, and the faces after it is pushed. */
async function look(one) {
    const q = query(one),
        [face] = q.faceIds(),
        corners = q.face(face).outline.length;
    await offset(one, { mode: 'push', faceIds: [face], distance: 1 });
    return `${corners} corners, and ${q.counts().faceCount} faces when pushed`;
}
const { model: extracted } = /** @type {any} */ (extract(model, { entityIds: created.faces }));
const copy = await look(extracted);
await erase(model, { entityIds: line.value.halfEdgeIds });
const healed = await look(model);

console.log(`Now:    the extracted face has ${copy}`);
console.log(`Wanted: ${healed}, as when the line is erased`);
const closed = copy === healed;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
