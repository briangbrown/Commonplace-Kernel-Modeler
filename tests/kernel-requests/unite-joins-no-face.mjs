// `unite` joins no flat face of the model to the solid that comes to lie at its edge.
// Plumbline moves such a face a thousandth of a meter away and back, which joins it (kernel-workarounds.md, row 20).
//
// Bug report: after unite, an open face that ends at the new solid is not joined to it
//
// What you expected:
//   A model holds a box and, a little way off, a flat face in the plane of its bottom. `unite` adds a box that fills the space between
//   them. The flat face ends at the bottom edge of that box, and both share the edge, as they do when the face is drawn there
//   afterwards.
// What happened:
//   `unite` says `ok` without a notice. It makes one solid of the two boxes, and two edges lie in one place: one of the solid and one of
//   the flat face. The face stays behind when the solid moves. Where the flat face goes around the solid, a line that is
//   drawn from a corner of the solid across the face is refused, or divides nothing.
// Anything else:
//   `transformEntities` joins the face when it is moved away and back, apart from one around a hole with corners. That is joined
//   only when lines divide it from the hole to its border.
//   `insert` of the flat face after the union joins nothing either.
import { draw, loadKernel, Model, offset, query, unite } from '@commonplace-technologies/kernel';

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
async function box(model, x0, y0, x1, y1) {
    const q = query(model);
    await rectangle(model, x0, y0, x1, y1);
    const [face] = q.faceIds();
    await offset(model, { mode: 'push', faceIds: [face], distance: q.face(face).normal[2] });
}
const model = new Model(),
    between = new Model(),
    q = query(model);
await box(model, 0, 0, 2, 2);
await rectangle(model, 4, 0, 6, 2);
await box(between, 2, 0, 4, 2);
const r = await unite(model, { other: between }),
    there = q.edgeIds().filter((id) =>
        [q.edge(id).start, q.edge(id).end].every((v) => {
            const [x, , z] = q.position(v);
            return Math.abs(x - 4) < 1e-9 && Math.abs(z) < 1e-9;
        }),
    );

console.log(`Now:    ${r.ok ? 'ok' : r.error.code}, and ${there.length} edges lie where the flat face meets the solid`);
console.log('Wanted: ok, and 1 edge lies where the flat face meets the solid');
const closed = r.ok && there.length === 1;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
