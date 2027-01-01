// `sweep` does not turn a profile at a corner of less than about 0.08 degrees.
// Workaround register row 2: squareEnd makes the last end square, and sweptAlong refuses a closed path in words of its own.
// Upstream issue 1791 holds this request, filed on 1 January 2027.
import { draw, erase, loadKernel, Model, query, sweep } from '@commonplace-technologies/kernel';

await loadKernel();
/** Sweeps a profile, one wide and one high, from x = 3 along `points`. */
async function sweptAlong(points, closed) {
    const model = new Model();
    const profile = await draw.rectangle(model, {
        corners: [
            [3, 0, 0],
            [3, 1, 0],
            [3, 1, 1],
            [3, 0, 1],
        ],
    });
    const path = await draw.line(model, { points, closed });
    if (closed) await erase(model, { entityIds: path.created.faces }); // leaves the edges
    const operands = { profileFaceId: profile.created.faces[0], pathEdgeIds: path.value.halfEdgeIds };
    return { q: query(model), result: await sweep(model, operands, { position: 'keep' }) };
}

const bend = 0.01;
const { q } = await sweptAlong(
    [
        [3, 0, 5],
        [13, 0, 5],
        [23, bend, 5],
    ],
    false,
);
const ends = q
    .vertexIds()
    .map((id) => q.position(id)[0])
    .filter((x) => x > 18);
const lean = Math.max(...ends) - Math.min(...ends),
    right = bend / Math.hypot(10, bend);
const { result } = await sweptAlong(
    [
        [0, 0, 5],
        [10, -bend / 2, 5],
        [20, 0, 5],
        [20, 15, 5],
        [0, 15, 5],
    ],
    true,
);

console.log(`Now:    the last end leans by ${lean.toFixed(6)}; closed path: ${result.ok ? 'ok' : result.error.code}`);
console.log(`Wanted: the last end leans by ${right.toFixed(6)}, which is square to its run; closed path: ok`);
const closed = Math.abs(lean - right) < 1e-6 && result.ok;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
