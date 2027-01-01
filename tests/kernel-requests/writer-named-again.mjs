// Naming a writer a second time issues its ids again, over the entities that hold them.
// No register row: the application never names a writer twice.
// Upstream issue 1796 holds this request, filed on 1 January 2027.
import { draw, loadKernel, Model, query } from '@commonplace-technologies/kernel';

const model = new Model();
await loadKernel({ writer: 'ana' });
await draw.rectangle(model, {
    corners: [
        [0, 0, 0],
        [1, 0, 0],
        [1, 1, 0],
        [0, 1, 0],
    ],
});
await loadKernel({ writer: 'bob' });
const refused = await loadKernel({ writer: 'ana' }).then(
    () => false,
    () => true,
); // then 'bob' draws the second one
const second = await draw.rectangle(model, {
    corners: [
        [2, 0, 0],
        [3, 0, 0],
        [3, 1, 0],
        [2, 1, 0],
    ],
});
const { faceCount } = query(model).counts();

console.log(
    `Now:    the repeated writer: ${refused ? 'refused' : 'accepted'}; the second rectangle: ok ${second.ok}, ${second.created.faces.length} faces created, and the model has ${faceCount}`,
);
console.log('Wanted: 1 face created, and the model has 2, with the repeated writer accepted or refused');
const closed = faceCount === 2;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
