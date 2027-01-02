// A closed outline around the bottom of a solid makes no face.
// Workaround register row 5: Plumbline ties the outline to the solid with two lines, and erases them again.
//
// Bug report: a closed outline around a solid in its plane makes no face
//
// What you expected:
//   A box stands on a plane, and a larger rectangle is drawn around it in that plane. It becomes a face with a hole for the
//   box, as it does when the rectangle is drawn first and the box is raised from it.
// What happened:
//   `draw.rectangle` answers `ok` and makes no face. Its four lines stay loose.
// Anything else:
//   The same goes for `draw.line` with `closed`. With two lines from corners of the outline to corners of the box both parts
//   become faces, and when those lines are erased the face with its hole is left.
import { draw, loadKernel, Model, offset, query } from '@commonplace-technologies/kernel';

await loadKernel();
const model = new Model(),
    q = query(model);
/** Draws a level square from one corner to another. */
const square = (from, to) =>
    draw.rectangle(model, {
        corners: [
            [from, from, 0],
            [to, from, 0],
            [to, to, 0],
            [from, to, 0],
        ],
    });
await square(4, 8);
const [face] = q.faceIds();
await offset(model, { mode: 'push', faceIds: [face], distance: 3 * q.face(face).normal[2] });
const { ok, created } = await square(0, 12);
const holes = created.faces.map((id) => q.face(id).holes.length);

console.log(`Now:    draw.rectangle answers ${ok}, with ${holes.length} faces`);
console.log('Wanted: draw.rectangle answers true, with 1 face that has 1 hole');
const closed = ok && holes.length === 1 && holes[0] === 1;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
