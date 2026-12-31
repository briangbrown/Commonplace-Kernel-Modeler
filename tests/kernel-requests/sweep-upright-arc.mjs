// `sweep` along an upright arc succeeds with a solid of nearly no volume.
// No register row: the application refuses curved paths.
//
// Bug report: sweep along an upright half circle returns ok with the wrong solid
//
// What you expected:
//   A 0.4 by 0.4 profile swept along a half circle of radius 2 that stands upright has the volume
//   area times length, 0.16 * 2 * pi = 1.0053. Or a refusal, if this path cannot be swept.
// What happened:
//   The result is ok with no notice, `validate` finds no problem, and the volume is 0.0157.
//   The same arc lying level gives the right volume.
// Anything else:
//   The profile's up axis is fixed, and the arc starts and ends parallel to it. The known limitation "A sweep whose
//   frame turns off a flat curve follows its chords" covers such a path, but this solid is 64 times too small.
//   On the main branch at b2b1c86, the option position: 'keep' gives 1.0053, and the default still gives 0.0157.
import { draw, loadKernel, Model, query, sweep, validate } from '@commonplace-technologies/kernel';

await loadKernel();
const model = new Model();
const profile = await draw.rectangle(model, {
    corners: [
        [1.8, -0.2, 0],
        [2.2, -0.2, 0],
        [2.2, 0.2, 0],
        [1.8, 0.2, 0],
    ],
});
const arch = await draw.arcTwoPoint(model, { start: [2, 0, 0], end: [-2, 0, 0], bulge: [0, 0, 2] });
const swept = await sweep(model, { profileFaceId: profile.created.faces[0], pathEdgeIds: arch.created.halfEdges });
const { volume } = query(model).massProperties(),
    right = 0.16 * 2 * Math.PI;

console.log(
    `Now:    ok ${swept.ok}, ${swept.notices.length} notices, ${validate(model).problems.length} problems, volume ${volume}`,
);
console.log(`Wanted: volume ${right.toFixed(4)}, or a refusal`);
const closed = !swept.ok || Math.abs(volume - right) < 1e-3;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
