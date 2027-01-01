// `sweep` along an upright arc succeeds with a solid of nearly no volume.
// No register row: the application refuses curved paths.
// Upstream issue 1789 holds this request, filed on 1 January 2027.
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
