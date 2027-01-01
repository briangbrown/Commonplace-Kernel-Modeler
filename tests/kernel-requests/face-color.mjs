// Before kernel 0.2.1 no verb set a face's color, which the kernel stores and carries.
// Workaround register row 7. Upstream issue 1559 held this request.
import { annotate, draw, loadKernel, Model, query, undo } from '@commonplace-technologies/kernel';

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
await annotate(model, { faceIds: [face], color: '#c96f4a' });
const color = q.face(face).color;
undo(model);

console.log(`Now:    after annotate, the face's color is ${color}`);
console.log('Wanted: the color #c96f4a, set as one step that undo takes back');
const closed = color === '#c96f4a' && !q.face(face)?.color;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
