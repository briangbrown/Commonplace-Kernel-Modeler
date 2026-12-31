// A clone and a loaded model cannot be given a history, so they undo 50 steps at most.
// Workaround register row 8. Upstream issue 1556 holds this request, so there is nothing to file.
import { draw, loadKernel, loadModel, MeshHistory, Model, saveModel, undo } from '@commonplace-technologies/kernel';

await loadKernel();
// The option `history` is only asked for, so the types do not know it.
const model = new Model();
await draw.rectangle(model, {
    corners: [
        [0, 9, 0],
        [1, 9, 0],
        [1, 10, 0],
        [0, 10, 0],
    ],
});
async function undoable(make) {
    const copy = make(new MeshHistory({ maxStackSize: 400 }));
    for (let i = 0; i < 60; i++)
        await draw.line(copy, {
            points: [
                [i, 0, 0],
                [i + 0.5, 0, 0],
            ],
        });
    let steps = 0;
    while (undo(copy)) steps++;
    return steps;
}
const cloned = await undoable((history) => /** @type {any} */ (model).clone({ history }));
const loaded = await undoable((history) => /** @type {any} */ (loadModel)(saveModel(model), { history }).model);

console.log(
    `Now:    given a history of 400 steps, a clone takes back ${cloned} of 60 steps, and a loaded model ${loaded}`,
);
console.log('Wanted: 60 and 60');
const closed = cloned === 60 && loaded === 60;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
