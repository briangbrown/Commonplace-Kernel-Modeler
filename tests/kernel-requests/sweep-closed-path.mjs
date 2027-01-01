// Before kernel 0.2.1 `sweep` refused a path that closes in a loop.
// Workaround register row 3, which that release retired. Upstream issue 1557 held this request.
import { draw, erase, loadKernel, Model, query, sweep } from '@commonplace-technologies/kernel';

await loadKernel();
const model = new Model();
const profile = await draw.rectangle(model, {
    corners: [
        [-0.5, 0, 0],
        [0.5, 0, 0],
        [0.5, 0, 1],
        [-0.5, 0, 1],
    ],
});
const path = await draw.line(model, {
    points: [
        [0, 0, 5],
        [0, 10, 5],
        [10, 10, 5],
        [10, 0, 5],
    ],
    closed: true,
});
await erase(model, { entityIds: path.created.faces }); // leaves the four edges
const swept = await sweep(model, { profileFaceId: profile.created.faces[0], pathEdgeIds: path.value.halfEdgeIds });
const { volume } = query(model).massProperties();

console.log(
    `Now:    a 1 by 1 profile around a 10 by 10 square: ${swept.ok ? `ok, volume ${volume}` : `refused, ${swept.error.code}`}`,
);
console.log('Wanted: one closed ring of volume 40');
const closed = swept.ok && Math.abs(volume - 40) < 1e-6;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
