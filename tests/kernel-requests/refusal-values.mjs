// A refused inset states the largest distance only in its sentence.
// No register row: the application shows the sentence as it is.
// Upstream issue 1799 holds this request, filed on 1 January 2027.
import { draw, loadKernel, Model, offset } from '@commonplace-technologies/kernel';

await loadKernel();
console.warn = () => {}; // a refused offset also writes to the console: a request of its own
const model = new Model();
const sheet = await draw.rectangle(model, {
    corners: [
        [0, 0, 0],
        [4, 0, 0],
        [4, 3, 0],
        [0, 3, 0],
    ],
});
const { error } = await offset(model, { mode: 'inset', faceIds: sheet.created.faces, distance: 5 });

console.log(`Now:    stops ${error.stops}, and the sentence "${error.message}"`);
console.log('Wanted: 1.5 as a number on the refusal');
const closed = Object.values(error)
    .flat()
    .some((value) => typeof value === 'number' && Math.abs(value - 1.5) < 1e-6);
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
