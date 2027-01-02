// A face that is put into a model on a face in its plane, or moved there, lies there twice.
// Workaround register row 17: Plumbline draws the outline again at that place.
//
// Bug report: insert and transformEntities leave two faces on each other where a face lands on one in its plane
//
// What you expected:
//   A rectangle of 3 by 4 lands on the front of a wall. As when it is drawn there, it divides the front: 7 faces, and the wall
//   stays one closed body.
// What happened:
//   `insert` answers `ok`, without a notice. The front stays whole, and the face lies on it as a body of its own. When
//   `transformEntities` moves the face there, the front is divided, and the face lies on that part as a second one: 8 faces and
//   two bodies, one of them open. A push of the second face cuts no opening in either case.
// Anything else:
//   Two sheets do the same, beside no solid. Lines that are put in, or moved, divide the face as they should.
//   It matters for every copy, paste and move of a flat shape: a window along a wall, or a door to its foot.
import { draw, insert, loadKernel, Model, query, transformEntities } from '@commonplace-technologies/kernel';

await loadKernel();
/** Draws an upright rectangle of 3 by 4 at this depth. */
const window = (model, y) =>
    draw.rectangle(model, {
        corners: [
            [3, y, 3],
            [6, y, 3],
            [6, y, 7],
            [3, y, 7],
        ],
    });
/** The faces and the bodies of a wall of 20 by 1 by 9, once `add` has brought a window to its front. */
async function wallWith(add) {
    const model = new Model();
    await draw.cuboid(model, {
        base: {
            kind: 'rectangle',
            corners: [
                [0, 0, 0],
                [20, 0, 0],
                [20, 1, 0],
                [0, 1, 0],
            ],
        },
        height: 9,
    });
    await add(model);
    const q = query(model);
    return `${q.counts().faceCount} faces and ${q.bodies().length} ${q.bodies().length === 1 ? 'body' : 'bodies'}`;
}
const drawn = await wallWith((model) => window(model, 0));
const put = await wallWith(async (model) => {
    const other = new Model();
    await window(other, 0);
    await insert(model, { other });
});
const moved = await wallWith(async (model) => {
    const { created } = /** @type {any} */ (await window(model, -2)),
        elements = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 2, 0, 1];
    await transformEntities(model, { entityIds: created.faces, matrix: { elements } });
});

console.log(`Now:    ${drawn} when it is drawn, ${put} when it is put in, ${moved} when it is moved there`);
console.log('Wanted: 7 faces and 1 body in each case');
const closed = [drawn, put, moved].every((one) => one === '7 faces and 1 body');
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
