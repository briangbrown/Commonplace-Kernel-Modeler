// A result does not say which edges a healed edge came from, nor what became of a corner.
// No register row: nothing in the application refers to an edge or a corner after an edit yet.
// Upstream issue 1800 holds this request, filed on 1 January 2027.
import { draw, erase, loadKernel, Model, query } from '@commonplace-technologies/kernel';

await loadKernel();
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
const divider = q.edgeIds().find((id) => [q.edge(id).start, q.edge(id).end].every((v) => q.position(v)[0] === 2));
const { became } = /** @type {any} */ (await erase(model, { entityIds: [divider] })); // `vertices` is only asked for
const healed = became.halfEdges.filter((line) => line.kind !== 'removed' && line.kind !== 'kept');
const sourced = healed.filter((line) => line.from.length > 0).length;

console.log(
    `Now:    ${sourced} of ${healed.length} healed half-edges name their sources, and became.vertices is ${typeof became.vertices}`,
);
console.log('Wanted: all of them, and lines for the two corners that went');
const closed = healed.length > 0 && sourced === healed.length && became.vertices?.length > 0;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
