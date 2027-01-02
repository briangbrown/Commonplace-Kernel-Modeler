// `unite` refuses a solid that stands at a wall on the floor inside it, when the bottom of the solid lies in the plane of the floor.
// Plumbline keeps a floor joined to the walls around it (ADR-0051), so Union and Explode meet this.
//
// Bug report: unite is refused where a face of the other solid covers a part of an open face of the model
//
// What you expected:
//   Four walls stand around a floor, which is joined to their inner bottom edges. A box goes through one of the walls, and its
//   bottom is level with the floor. `unite` makes one solid of the box and the walls.
// What happened:
//   `unite` is refused with `postcondition-refused`, because two faces would lie on each other: the bottom of the box and the piece of the
//   floor that it covers.
// Anything else:
//   It works when the box stands in the middle of the floor, and touches no wall.
//   It works when the floor is erased first, and when the bottom of the box is lower than the floor.
import { draw, erase, loadKernel, Model, offset, query, unite } from '@commonplace-technologies/kernel';

await loadKernel();
const rectangle = (model, x0, y0, x1, y1) =>
    draw.rectangle(model, {
        corners: [
            [x0, y0, 0],
            [x1, y0, 0],
            [x1, y1, 0],
            [x0, y1, 0],
        ],
    });
const raise = (model, face, height, mode) =>
    offset(model, { mode, faceIds: [face], distance: height * query(model).face(face).normal[2] });
/** Walls of 1 m around a floor of 8 m by 8 m, united with a box that goes through one of them. */
async function united(withFloor) {
    const walls = new Model(),
        box = new Model(),
        q = query(walls);
    await rectangle(walls, 0, 0, 10, 10);
    await rectangle(walls, 1, 1, 9, 9);
    const ring = q.faceIds().find((id) => q.face(id).holes.length),
        floor = q.faceIds().find((id) => id !== ring);
    await raise(walls, ring, 3, 'wall');
    if (!withFloor) await erase(walls, { entityIds: [floor] });
    await rectangle(box, -2, 4, 3, 6);
    await raise(box, query(box).faceIds()[0], 2, 'push');
    const r = await unite(walls, { other: box });
    return r.ok ? 'one solid' : `refused, ${r.error.code}`;
}
const without = await united(false),
    beside = await united(true);

console.log(`Now:    ${without} without the floor, and with it: ${beside}`);
console.log('Wanted: one solid without the floor, and with it: one solid');
const closed = without === 'one solid' && beside === 'one solid';
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
