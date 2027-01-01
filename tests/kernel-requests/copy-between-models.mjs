// Before kernel 0.2.1 no function copied chosen faces and edges into another model.
// Workaround register row 6. Upstream issue 1555 held this request.
import { draw, extract, insert, loadKernel, Model, query } from '@commonplace-technologies/kernel';

await loadKernel();
const from = new Model(),
    to = new Model();
const sheet = await draw.rectangle(from, {
    corners: [
        [0, 0, 0],
        [4, 0, 0],
        [4, 3, 0],
        [0, 3, 0],
    ],
});
await draw.rectangle(from, {
    corners: [
        [9, 0, 0],
        [10, 0, 0],
        [10, 1, 0],
        [9, 1, 0],
    ],
}); // stays behind
const part = extract(from, { entityIds: sheet.created.faces });
const copy = part.ok ? await insert(to, { other: part.model }) : undefined;
const { faceCount } = query(to).counts();

console.log(`Now:    after extract and insert, the other model has ${faceCount} faces`);
console.log('Wanted: the other model has 1 face, a copy of one of two sheets');
const closed = copy?.ok === true && faceCount === 1;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
