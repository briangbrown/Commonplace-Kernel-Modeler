// A refused inset states the largest distance only in its sentence.
// No register row: the application shows the sentence as it is.
//
// Feature request: the largest inset as a number on the refusal, as `stops` has it for a push
//
// What you are trying to do:
//   Show a refusal in feet and inches, or in another language, and offer the largest distance that works.
//   A push that is too far has `stops: [-2]`. An inset that is too far has the number only in the sentence:
//   "The most this face allows is about 1.5." The sentence is rounded, and it is in the model's units.
// What you would like:
//   `stops` on the refusal of an inset too, unrounded, and the same for every refusal whose sentence states a number.
// What you have tried instead:
//   Reading the number out of the sentence. That breaks when the sentence changes.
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
