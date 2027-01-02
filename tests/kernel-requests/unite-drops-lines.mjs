// Uniting two solids removes each loose line in the model, unless an open face is there.
// Workaround register row 22: Plumbline keeps a small face far away in the model while it unites or subtracts.
//
// Bug report: unite and subtract remove the loose lines of the model, wherever they are
//
// What you expected:
//   Two boxes overlap, and a line lies far from both. Uniting the boxes leaves the line alone.
// What happened:
//   `unite` answers `ok` without a notice, and the line is gone. `subtract` does the same, also to a line that hangs on a box.
// Anything else:
//   With any open face in the model, such as a small square far away, every line stays.
//   It matters for every line that was drawn for later: cutting a window takes it away without a word.
import { draw, loadKernel, Model, offset, query, unite } from '@commonplace-technologies/kernel';

await loadKernel();
/** Makes a box of 2 by 2 by 2 that begins at some x. */
async function box(x) {
    const model = new Model(),
        q = query(model);
    await draw.rectangle(model, {
        corners: [
            [x, 0, 0],
            [x + 2, 0, 0],
            [x + 2, 2, 0],
            [x, 2, 0],
        ],
    });
    const [face] = q.faceIds();
    await offset(model, { mode: 'push', faceIds: [face], distance: 2 * q.face(face).normal[2] });
    return model;
}
const model = await box(0);
await draw.line(model, {
    points: [
        [0, 20, 0],
        [1, 20, 1],
    ],
});
await unite(model, { other: await box(1) });

const q = query(model),
    lines = q.edgeIds().filter((id) => q.edge(id).wire).length;
console.log(`Now:    ${lines} loose lines`);
console.log('Wanted: 1, the line that was drawn');
console.log(lines === 1 ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = lines === 1 ? 0 : 1;
