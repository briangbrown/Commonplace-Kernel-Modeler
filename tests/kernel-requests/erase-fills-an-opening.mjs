// Erasing one shape fills the opening of another one in its plane.
// Workaround register row 18: Plumbline erases each face that an erase made from no other.
//
// Bug report: erase makes a face in the empty opening of a shape that was not named
//
// What you expected:
//   A frame, 6 by 6 around an opening of 4 by 4, and a square of 1 by 1 beside it, which touches nothing. Erasing the square
//   with its lines leaves the frame as it was: one face with one hole.
// What happened:
//   `erase` answers `ok`, and a second face fills the opening of the frame. `created.faces` names it, and in `became` its kind is
//   `made`, with nothing in `from`. Erasing the face of the square alone makes none. Its lines do, when they are erased.
// Anything else:
//   It does not happen where the square lies in another plane.
//   It matters for every shape with an opening: deleting something else on the floor closes the hole for a stair.
import { draw, erase, loadKernel, Model, query } from '@commonplace-technologies/kernel';

await loadKernel();
const model = new Model(),
    q = query(model);
/** Draws a square on the ground. Answers its face. */
const square = async (x, y, size) => {
    /** @type {any} */
    const corners = [
        [x, y, 0],
        [x + size, y, 0],
        [x + size, y + size, 0],
        [x, y + size, 0],
    ];
    return (await draw.rectangle(model, { corners })).created.faces[0];
};
await square(0, 0, 6);
await erase(model, { entityIds: [await square(1, 1, 4)] });
const beside = await square(8, 0, 1);
await erase(model, { entityIds: [beside, ...q.face(beside).edgeIds] });

const { faceCount } = q.counts();
console.log(`Now:    ${faceCount} faces`);
console.log('Wanted: 1, the frame around its opening');
console.log(faceCount === 1 ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = faceCount === 1 ? 0 : 1;
