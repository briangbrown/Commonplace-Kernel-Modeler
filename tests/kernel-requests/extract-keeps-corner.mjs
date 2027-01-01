// `extract` leaves a corner on a straight edge, where a line ended that was not extracted.
// Workaround register row 6: isolate clones the model and erases the rest, which leaves no such corner.
// Upstream issue 1797 holds this request, filed on 1 January 2027.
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
