// `erase` of a face with its edges takes a face and lines along that nobody named.
// Workaround register row 12: Plumbline names no face that becomes one with a face that stays, and erases edges in an
// order in which none is joined to one that stays.
//
// Bug report: erase of a face with its edges also takes the face around it, when the merged face keeps the named id
//
// What you expected:
//   A small square is drawn in a large one. `erase` with the small face and its four edges leaves the large face whole.
//   The page "Erase" says that an edge between two flat faces in one plane makes one face of them, and that a face that
//   an erased edge already took is skipped.
// What happened:
//   Nothing but the four outer lines is left. The edges go first, the one face keeps the id of the small one, and then it
//   is erased as the small one. With a small square that touches a side of the large one, the one face keeps the other id,
//   and the large face stays.
// Anything else:
//   Lines do the same. Of two rectangles side by side, erase one with its four edges. The page says that the other edges of
//   the face beside it stay as lines. But the bottom line of the other goes along, and the top line stays at its whole
//   length. When the edge between them goes, each two lines in a row become one, under the id of either. On the plane z = 0
//   the lines are right, and only the face goes. The order of the ids in `entityIds` changes nothing.
import { draw, erase, loadKernel, Model, query } from '@commonplace-technologies/kernel';

await loadKernel();
/** Draws upright rectangles, erases the last of them with its edges, and tells what is left. */
async function left(...rectangles) {
    const model = new Model(),
        q = query(model);
    for (const [x0, z0, x1, z1] of rectangles)
        await draw.rectangle(model, {
            corners: [
                [x0, 0, z0],
                [x1, 0, z0],
                [x1, 0, z1],
                [x0, 0, z1],
            ],
        });
    const [x0, z0, x1, z1] = rectangles.at(-1),
        { faceId } = q.pickFace([(x0 + x1) / 2, 5, (z0 + z1) / 2], [0, -1, 0]);
    await erase(model, { entityIds: [faceId, ...q.face(faceId).edgeIds] });
    const at = (id) => q.position(id).join(),
        lines = q.edgeIds().map((id) => [at(q.edge(id).start), at(q.edge(id).end)].sort().join(' to '));
    return { faces: q.faceIds().length, lines: lines.sort() };
}
const wall = [0, 0, 4, 4],
    window = await left(wall, [1, 1, 3, 3]),
    door = await left(wall, [1, 0, 3, 3]),
    beside = await left([2, 0, 4, 2], [0, 0, 2, 2]),
    wanted = ['2,0,0 to 4,0,0', '2,0,2 to 4,0,2', '4,0,0 to 4,0,2'];

console.log(
    `Now:    ${window.faces} face after a window goes, ${door.faces} after a door. Beside: ${beside.lines.join('; ')}`,
);
console.log(`Wanted: 1 face after a window goes, 1 after a door. Beside: ${wanted.join('; ')}`);
const closed = window.faces === 1 && door.faces === 1 && beside.lines.join() === wanted.join();
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
