// `sweep` moves the profile onto the path instead of sweeping it where it is drawn.
// Workaround register row 2. Upstream issue 1550 holds this request, so there is nothing to file.
import { draw, loadKernel, Model, query, sweep } from '@commonplace-technologies/kernel';

await loadKernel();
const model = new Model();
const profile = await draw.line(model, {
    points: [
        [1, 0, 0],
        [2, 0, 0],
        [2, 0, 1],
        [1, 0, 1],
    ],
    closed: true,
});
const path = await draw.line(model, {
    points: [
        [0, 0, 0],
        [0, 5, 0],
    ],
});
const options = /** @type {any} */ ({ position: 'keep' }); // only asked for
const swept = await sweep(
    model,
    { profileFaceId: profile.created.faces[0], pathEdgeIds: path.value.halfEdgeIds },
    options,
);
const { min, max } = query(model).bounds();

console.log(
    `Now:    a profile drawn from x 1 to 2 and swept with position 'keep': ok ${swept.ok}, x ${min[0]} to ${max[0]}`,
);
console.log('Wanted: x 1 to 2, where the profile is drawn');
const closed = swept.ok && Math.abs(min[0] - 1) < 1e-6 && Math.abs(max[0] - 2) < 1e-6;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
