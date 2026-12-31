// A result does not say which edges a healed edge came from, nor what became of a corner.
// No register row: nothing in the application refers to an edge or a corner after an edit yet.
//
// Feature request: `became` names the sources of a healed edge, and has lines for vertices
//
// What you are trying to do:
//   Keep something attached to an edge or a corner through edits, such as a dimension or a note.
//   `became` does this for faces: a merged face lists the faces it came from.
//   When the line that divides a rectangle is erased, the two halves of each cut side heal into one edge.
//   That edge arrives as `made` with an empty `from`, so what was attached to a half is lost.
//   Vertices have no lines in `became` at all.
// What you would like:
//   The healed half-edge as `merged`, with the ids of both pieces in `from`,
//   and `became.vertices` with the same kinds as faces and half-edges.
// What you have tried instead:
//   Comparing positions before and after each edit. That is a guess where several edges are in line.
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
