// `unite` leaves a solid apart when a loose line goes through it, from the face that it stands on to its other end.
// Workaround register row 16: Follow Me takes the loose lines of its path away first, and draws them again afterwards.
//
// Bug report: unite leaves a solid a body of its own when a loose line runs through it
//
// What you expected:
//   A post stands on a slab, and `unite` makes one body of the two: 11 faces.
// What happened:
//   Without a loose line it does. With a line from the slab to the top of the post, in its middle, `unite` answers `ok`, without
//   a notice, and the slab and the post stay two closed bodies that share a face.
// Anything else:
//   A line that ends inside the post does no harm. One that goes on beyond the post does the same as one that ends at its top.
import { draw, loadKernel, Model, offset, query, unite } from '@commonplace-technologies/kernel';

await loadKernel();
/** Makes a box on the plane of `z`, of some height. */
async function box(from, to, z, height) {
    const model = new Model(),
        q = query(model);
    await draw.rectangle(model, {
        corners: [
            [from, from, z],
            [to, from, z],
            [to, to, z],
            [from, to, z],
        ],
    });
    const [face] = q.faceIds();
    await offset(model, { mode: 'push', faceIds: [face], distance: height * q.face(face).normal[2] });
    return model;
}
/** How many bodies with faces there are, once the post is united with the slab, with a loose line of this length. */
async function bodiesWith(length) {
    const model = await box(0, 4, 0, 1);
    if (length)
        await draw.line(model, {
            points: [
                [2, 2, 1],
                [2, 2, 1 + length],
            ],
        });
    await unite(model, { other: await box(1, 3, 1, 5) });
    return query(model)
        .bodies()
        .filter((body) => body.faceIds.length).length;
}
const without = await bodiesWith(0),
    through = await bodiesWith(5);

console.log(`Now:    ${without} body without a line, and ${through} with a line through the post`);
console.log('Wanted: 1 body without a line, and 1 with a line through the post');
const closed = without === 1 && through === 1;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
