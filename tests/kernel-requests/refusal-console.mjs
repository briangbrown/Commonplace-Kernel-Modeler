// A refused offset also writes to the console, so a preview at each pointer move fills it.
// No register row. Upstream issue 1553 holds this request, so there is nothing to file.
import { draw, loadKernel, Model, offset } from '@commonplace-technologies/kernel';

await loadKernel();
const model = new Model();
const sheet = await draw.rectangle(model, {
    corners: [
        [0, 0, 0],
        [4, 0, 0],
        [4, 3, 0],
        [0, 3, 0],
    ],
});
const { warn } = console;
let lines = 0;
console.warn = () => {
    lines++;
};
const { error } = await offset(model, { mode: 'inset', faceIds: sheet.created.faces, distance: 5 }, { dryRun: true });
console.warn = warn;

console.log(`Now:    a dry run refused with ${error.code} writes ${lines} line to the console`);
console.log('Wanted: 0 lines, because the result says it');
const closed = lines === 0;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
