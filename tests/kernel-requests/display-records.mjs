// Every frame of a changed model keeps the display records of all frames before it.
// No register row: no public call releases them.
// Upstream issue 1792 holds this request, filed on 1 January 2027.
import v8 from 'node:v8';
import vm from 'node:vm';
import { draw, loadKernel, Model, offset, query, redo, tessellate, undo } from '@commonplace-technologies/kernel';

v8.setFlagsFromString('--expose-gc');
const collect = vm.runInNewContext('gc');
async function heap() {
    for (let i = 0; i < 3; i++) {
        await new Promise((done) => setImmediate(done));
        collect();
    }
    return process.memoryUsage().heapUsed;
}
await loadKernel();
const model = new Model(),
    q = query(model);
await draw.cuboid(model, {
    base: {
        kind: 'rectangle',
        corners: [
            [0, 0, 0],
            [1, 0, 0],
            [1, 1, 0],
            [0, 1, 0],
        ],
    },
    height: 1,
});
await offset(model, { mode: 'push', faceIds: [q.faceIds().find((id) => q.face(id).normal[2] > 0.9)], distance: 1 });
const display = tessellate(model);
const frame = () => display.frame({ curvature: false, faceDebug: false });
const steps = (count) => {
    for (let i = 0; i < count; i += 2) {
        undo(model);
        frame();
        redo(model);
        frame();
    }
};

steps(200); // past the first growth of the kernel's caches
const before = await heap();
steps(400);
const kilobytes = ((await heap()) - before) / 400 / 1024;

console.log(`Now:    each undo or redo with a frame after it keeps ${kilobytes.toFixed(1)} KB`);
console.log('Wanted: less than 4 KB; without the frames it is less than 2 KB');
const closed = kilobytes < 4;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
