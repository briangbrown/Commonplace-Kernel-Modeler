// No function gives the outline where a plane cuts a model.
// No register row: the application has no sections yet.
//
// Feature request: the section of a model by a plane, as closed outlines
//
// What you are trying to do:
//   Draw a floor plan or a section of a building: the outline of everything a plane cuts, filled, with exact areas.
//   No public function takes a model and a plane. The query reads give edges against faces, not faces against a plane.
// What you would like:
//   A read that changes nothing:
//   const cut = query(model).section({ point: [0, 0, 1], normal: [0, 0, 1] });
//   It returns closed outlines with their holes, as exact curves where the faces are curved,
//   and the id of the face that each piece lies on.
// What you have tried instead:
//   Subtracting a large box from a copy, and reading the faces that lie in the plane. It gives the right area,
//   but it builds a solid for each cut, needs a copy for each model, and took about half a second for nine small solids.
import * as kernel from '@commonplace-technologies/kernel';

const { draw, loadKernel, Model, query, subtract } = kernel;
const box = async (corners, height) => {
    const model = new Model();
    await draw.cuboid(model, { base: { kind: 'rectangle', corners }, height });
    return model;
};
await loadKernel();
const model = await box(
    [
        [0, 0, 0],
        [4, 0, 0],
        [4, 3, 0],
        [0, 3, 0],
    ],
    2,
);
const names = [...Object.keys(kernel), ...Object.getOwnPropertyNames(Object.getPrototypeOf(query(model)))].filter(
    (name) => /section|slice/i.test(name),
);
const copy = model.clone(),
    q = query(copy);
await subtract(copy, {
    other: await box(
        [
            [-1, -1, 1],
            [5, -1, 1],
            [5, 4, 1],
            [-1, 4, 1],
        ],
        9,
    ),
});
const area = q
    .faceIds()
    .map((id) => q.face(id))
    .find((face) => face.normal[2] > 0.9).area;

console.log(
    `Now:    functions that cut by a plane: ${names.length}. Subtracting a box from a copy gives the area ${area}`,
);
console.log('Wanted: one read that gives the outline, of area 12, without building a solid');
const closed = names.length > 0;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
