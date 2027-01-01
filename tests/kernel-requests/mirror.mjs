// No verb mirrors geometry.
// Workaround register row 10. The kernel's `main` branch has such a verb, so there is nothing to file.
//
// Feature request: a verb that mirrors faces, edges and solids
//
// What you are trying to do:
//   Make the left-hand copy of a right-hand door, or the second half of a symmetrical plan, in a modeler for buildings.
//   `move` refuses a mirror matrix with `not-rigid`, and `transformEntities` refuses it with `reflects`.
// What you would like:
//   A verb of its own, because a mirror turns faces over:
//   await mirror(model, { entityIds, point: [0, 0, 0], normal: [1, 0, 0] });
//   The result is a valid solid with its faces turned outward, in one undo step, and `became` says what each face became.
//   An option that keeps the original beside the copy would help.
// What you have tried instead:
//   Drawing the outline again, mirrored, and pushing it. That works for a simple shape only.
import * as kernel from '@commonplace-technologies/kernel';

const { draw, loadKernel, Model, move, query, transformEntities } = kernel;
await loadKernel();
const model = new Model();
await draw.cuboid(model, {
    base: {
        kind: 'rectangle',
        corners: [
            [1, 0, 0],
            [3, 0, 0],
            [3, 1, 0],
            [1, 1, 0],
        ],
    },
    height: 1,
});
const matrix = { elements: [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] };
const moved = await move(model, { matrix });
const transformed = await transformEntities(model, { entityIds: query(model).faceIds(), matrix });
const names = Object.keys(kernel).filter((name) => /mirror|reflect/i.test(name));

console.log(
    `Now:    move: ${moved.error?.code ?? 'ok'}; transformEntities: ${transformed.error?.code ?? 'ok'}; exports that mirror: ${names.length}`,
);
console.log('Wanted: one verb that mirrors a box');
const closed = moved.ok || transformed.ok || names.length > 0;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
