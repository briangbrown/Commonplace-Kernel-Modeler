// A push that cuts an opening through a wall leaves the end of its cutter as lines on the floor behind the wall.
// Workaround register row 15: Plumbline erases such lines after every push.
//
// Bug report: a push through a wall leaves three lines on the flat face that the wall stands on
//
// What you expected:
//   A wall stands in the middle of a floor, joined to it all around. An opening is drawn on the wall, down to the floor, and
//   pushed through it. The floor stays one face: nothing was drawn or cut there.
// What happened:
//   `offset` answers `ok`, and a strip of the floor behind the wall is a face of its own, as wide as the opening. Its depth is
//   5 % of the diagonal of the opening when the distance is the thickness of the wall, and the rest of the distance when it is
//   more. So it looks like the part of the cutter that reaches beyond the wall.
// Anything else:
//   It matters for more than looks: with these lines a later push of the floor inside a ring of walls with a door is refused
//   with `cannot-build`. Once they are erased the same push works.
//   An opening that ends above the floor leaves nothing, and a niche that ends inside the wall leaves nothing.
import { draw, loadKernel, Model, offset, query } from '@commonplace-technologies/kernel';

await loadKernel();
const model = new Model(),
    q = query(model);
/** Draws a closed outline. */
const outline = (...points) => draw.line(model, { points, closed: true });
/** Pushes the face that a ray meets by a distance along the ray, or against it. */
const pushAt = (origin, direction, mode, distance) => {
    const { faceId } = q.pickFace(origin, direction);
    const along = q.face(faceId).normal.reduce((sum, n, i) => sum + n * direction[i], 0);
    return offset(model, { mode, faceIds: [faceId], distance: distance * Math.sign(along) });
};
await outline([0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]);
await outline([2, 4, 0], [8, 4, 0], [8, 5, 0], [2, 5, 0]);
await pushAt([5, 4.5, 9], [0, 0, -1], 'wall', -5); // the wall: 6 long, 1 thick and 5 high
await outline([3, 4, 0], [6, 4, 0], [6, 4, 4], [3, 4, 4]);
const { ok } = await pushAt([4, -9, 2], [0, 1, 0], 'push', 1); // the opening: 3 wide and 4 high
const onFloor = q
    .faceIds()
    .map((id) => q.face(id))
    .filter((face) => face.outline.every((vertex) => q.position(vertex)[2] === 0) && face.normal[2] > 0);

console.log(
    `Now:    offset answers ${ok}, and the floor is ${onFloor.map((face) => face.area.toFixed(2)).join(' + ')} m²`,
);
console.log('Wanted: offset answers true, and the floor is 94.00 m²');
const closed = ok && onFloor.length === 1;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
