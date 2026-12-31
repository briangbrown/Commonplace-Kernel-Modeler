// The kernel stores and carries a face's color, but no verb sets it.
// Workaround register row 7. Upstream issue 1559 holds this request, so there is nothing to file.
import * as kernel from '@commonplace-technologies/kernel';

const { annotate, draw, loadKernel, Model, query, undo } = /** @type {any} */ (kernel); // the first is only asked for
await loadKernel();
const model = new Model(),
    q = query(model);
const sheet = await draw.rectangle(model, {
    corners: [
        [0, 0, 0],
        [4, 0, 0],
        [4, 3, 0],
        [0, 3, 0],
    ],
});
const face = sheet.created.faces[0];
await annotate?.(model, { faceIds: [face], color: '#c96f4a' });
const color = q.face(face).color;
if (annotate) undo(model);

console.log(`Now:    annotate is ${typeof annotate}, and the face's color is ${color}`);
console.log('Wanted: the color #c96f4a, set as one step that undo takes back');
const closed = color === '#c96f4a' && !q.face(face)?.color;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
