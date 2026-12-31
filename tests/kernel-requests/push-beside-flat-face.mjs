// A push beside a flat face in the same plane leaves the solid open.
// Workaround register row 1. Upstream issue 1549 holds this request, so there is nothing to file.
import { draw, loadKernel, Model, offset, query } from '@commonplace-technologies/kernel';

await loadKernel();
async function raiseHalf(mode) {
    const model = new Model(),
        q = query(model);
    await draw.rectangle(model, {
        corners: [
            [0, 0, 0],
            [4, 0, 0],
            [4, 3, 0],
            [0, 3, 0],
        ],
    });
    await draw.line(model, {
        points: [
            [2, 0, 0],
            [2, 3, 0],
        ],
    });
    const result = await offset(model, { mode, faceIds: [q.faceIds()[0]], distance: 3 });
    return { result, volume: q.massProperties().volume };
}
const { result, volume } = await raiseHalf('push');

console.log(
    `Now:    pushing half of a divided rectangle by 3: ok ${result.ok}, ${result.notices.length} notices, volume ${volume}`,
);
console.log('Wanted: a closed solid of volume 18');
console.log(`Upstream's answer so far is the mode 'wall': volume ${(await raiseHalf('wall')).volume}`);
const closed = Math.abs(volume - 18) < 1e-6;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
