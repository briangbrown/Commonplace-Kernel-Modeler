// `unite` takes away the straight lines between two faces that come to lie in one plane, and keeps a circle or an arc.
// Workaround register row 14: Plumbline erases such a curved line after a push.
//
// Bug report: unite keeps a circle between two faces in one plane, where it takes straight lines away
//
// What you expected:
//   A box has a hole through it, and the same shape is put back into the hole with `unite`. The result is the box: 6 faces.
// What happened:
//   With a square hole it is. With a round hole `unite` answers `ok` and the result has 8 faces: a disc at the top and one at
//   the bottom, each with its circle, in the plane of the face around it.
// Anything else:
//   `erase` of the two circles gives the box. An arc between two faces stays in the same way.
import { draw, erase, loadKernel, Model, offset, query, subtract, unite } from '@commonplace-technologies/kernel';

await loadKernel();
/** Makes a solid of 1 m height of what is drawn on the ground. */
async function raised(drawOn) {
    const model = new Model(),
        q = query(model);
    await drawOn(model);
    const [face] = q.faceIds();
    await offset(model, { mode: 'push', faceIds: [face], distance: q.face(face).normal[2] });
    return model;
}
const square = (half) => (model) =>
    draw.rectangle(model, {
        corners: [
            [-half, -half, 0],
            [half, -half, 0],
            [half, half, 0],
            [-half, half, 0],
        ],
    });
const circle = (model) => draw.circle(model, { center: [0, 0, 0], radius: 1, normal: [0, 0, 1] });
/** How many faces a box has after this shape was cut out of it and put back. */
async function facesAfter(shape) {
    const model = await raised(square(2)),
        plug = await raised(shape);
    await subtract(model, { other: plug });
    await unite(model, { other: plug });
    const round = query(model)
        .edgeIds()
        .filter((id) => query(model).edge(id).curve !== 'line');
    const faces = query(model).counts().faceCount;
    if (round.length) await erase(model, { entityIds: round });
    return { faces, erased: query(model).counts().faceCount };
}
const straight = await facesAfter(square(1)),
    curved = await facesAfter(circle);

console.log(`Now:    ${straight.faces} faces with a square hole filled, and ${curved.faces} with a round one`);
console.log(`        Once the circles are erased, there are ${curved.erased} faces`);
console.log('Wanted: 6 faces with a square hole filled, and 6 with a round one');
const closed = straight.faces === 6 && curved.faces === 6;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
