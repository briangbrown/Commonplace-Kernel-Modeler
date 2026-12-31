// Every frame of a changed model keeps the display records of all frames before it.
// No register row: no public call releases them.
//
// Bug report: memory grows with every frame, because each display fill keeps the one before it
//
// What you expected:
//   After an undo and a redo the model is as it was, so taking a frame after each step keeps no more memory.
// What happened:
//   The heap in use after a collection grows by about 6 KB a step for a single box, and it does not level off.
//   Without the calls of `frame` it grows by less than 2 KB. With 100 boxes, an edit and its frame keep about 35 KB.
//   A new `tessellate(model)` does not release the memory.
// Anything else:
//   In core/half-edge/HostPatch, a fill stores the fill before it in `changed.from`, and that link is never cleared,
//   so the newest fill holds all earlier ones. Clearing it in a scratch copy cut the growth from 72 to 10 KB an edit.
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
