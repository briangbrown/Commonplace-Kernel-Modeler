// `unite` can lose a solid that fills a corner between two which touch along a line, and answers `ok`.
// Workaround register row 13: Plumbline compares the result of each union after a push, and joins the two with a pin first.
//
// Bug report: unite loses a box that fills the corner between two solids which touch along a line
//
// What you expected:
//   Five boxes on a grid of 1 m are united one after another: a low one in the corner, then four of 2 m around the square
//   beside it, the last one in that square. The result holds all of them, 9 m³.
// What happened:
//   Each `unite` answers `ok` without a notice, and `validate` finds no problem. After the last one the volume is 7 m³, as it
//   was before, and the last box is not there.
// Anything else:
//   The low box matters. Above it, its two neighbors touch only along an upright line, and below they are joined through it.
//   Without it, or when it is 2 m high too, the result is right. Without the fourth box the last one is not lost, but stays a
//   body of its own, with double walls inside the whole. So does a face in that square that is pushed up.
//   When a thin upright bar around that line is united with the model first, the last box joins as it should.
import { draw, loadKernel, Model, offset, query, unite, validate } from '@commonplace-technologies/kernel';

await loadKernel();
/** A box of 1 by 1 m that stands on the ground. */
async function box(x, y, height) {
    const model = new Model(),
        q = query(model);
    await draw.rectangle(model, {
        corners: [
            [x, y, 0],
            [x + 1, y, 0],
            [x + 1, y + 1, 0],
            [x, y + 1, 0],
        ],
    });
    const [face] = q.faceIds();
    await offset(model, { mode: 'push', faceIds: [face], distance: height * q.face(face).normal[2] });
    return model;
}
const model = await box(0, 0, 1); // the low one
await unite(model, { other: await box(1, 0, 2) }); // beside it
await unite(model, { other: await box(0, 1, 2) }); // behind it: this one and the last touch along a line above 1 m
await unite(model, { other: await box(2, 1, 2) });
const { ok } = await unite(model, { other: await box(1, 1, 2) }); // between the last three
const volume = query(model).massProperties().volume,
    { problems } = validate(model);

console.log(`Now:    unite answers ${ok}, with ${problems.length} problems, and the volume is ${volume.toFixed(2)} m³`);
console.log('Wanted: unite answers true, with 0 problems, and the volume is 9.00 m³');
const closed = ok && Math.abs(volume - 9) < 1e-6;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
