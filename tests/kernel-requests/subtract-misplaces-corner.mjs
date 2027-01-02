// `subtract` puts a corner of a flat face in the wrong place when two solids are cut out at one edge that the face shares with a solid.
// Plumbline compares every line of the flat faces after such a cut, and cuts again in other steps (kernel-workarounds.md, row 21).
//
// Bug report: subtract puts a corner of an open face beside the corner of the cutter, without a notice
//
// What you expected:
//   A flat face lies beside a box, joined to its bottom edge from x = 0 to x = 21. Two boxes stand on that face at that edge, from
//   4 to 5 and from 15 to 16. `subtract` of both divides the edge at 4, 5, 15 and 16.
// What happened:
//   `subtract` says `ok` without a notice, and divides the edge at 4, 5, 15.3529 and 16. That corner belongs at 15. The other corner of
//   the same side is right, so the side of the cut is slanted.
// Anything else:
//   15.3529 is 21 - 16 * 6/17. After the cuts at 4 and 5, what is left of the edge is 16 long, and 15 is 6/17 of its length before the
//   cut at 5 away from its end. So the last cut seems to use its place on the edge as it was one cut earlier.
//   It works with either of the two boxes alone, and when the flat face is not joined to the box.
//   It works when the cutter reaches a little below the flat face.
import { draw, loadKernel, Model, offset, query, subtract } from '@commonplace-technologies/kernel';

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
async function box(model, x0, y0, x1, y1, height) {
    const q = query(model),
        there = new Set(q.faceIds());
    await rectangle(model, x0, y0, x1, y1);
    const face = q.faceIds().find((id) => !there.has(id));
    await offset(model, { mode: 'push', faceIds: [face], distance: height * q.face(face).normal[2] });
}
const model = new Model(),
    cutter = new Model(),
    q = query(model);
await box(model, 0, -1, 21, 0, 1);
await rectangle(model, 0, 0, 21, 5);
await box(cutter, 4, 0, 5, 1, 2);
await box(cutter, 15, 0, 16, 1, 2);
const r = await subtract(model, { other: cutter }),
    onEdge = q
        .vertexIds()
        .map((id) => q.position(id))
        .filter(([x, y, z]) => Math.abs(y) < 1e-9 && Math.abs(z) < 1e-9 && x > 0.1 && x < 20.9)
        .map(([x]) => Number(x.toFixed(4)))
        .sort((a, b) => a - b)
        .join(', ');

console.log(`Now:    ${r.ok ? 'ok' : r.error.code}, and the edge is divided at ${onEdge}`);
console.log('Wanted: ok, and the edge is divided at 4, 5, 15, 16');
const closed = r.ok && onEdge === '4, 5, 15, 16';
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
