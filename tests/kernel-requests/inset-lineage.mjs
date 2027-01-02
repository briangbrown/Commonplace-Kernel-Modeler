// An inset does not say which face its new faces came from.
// No register row: Plumbline gives the new faces the color of the face that was named, by its own rule.
//
// Feature request: `became` and `diff` name the face that an inset divided
//
// What you are trying to do:
//   Keep what belongs to a face through an edit, such as a note, a dimension or a comment of another person.
//   For a line drawn across a face, `became.faces` says "split" and names the face that the new one came from.
//   For an inset the face is "removed", and the five faces in its place, or two with `miters: false`, are "made" with an
//   empty `from`.
//   `diff` with a later save says the same, so whatever was tied to the face is lost.
// What you would like:
//   `from` names the face that was inset, for the inner face and for each face of the border, as it does after a line.
//   It would help most if the inner face kept the id, because that is the one that a user goes on with.
// What you have tried instead:
//   Taking the origin from the operands of the call. That works for the program that makes the edit. It does not for one
//   that gets two saved models, and compares them with `diff` or merges them with `reconcile`.
import { diff, draw, loadKernel, loadModel, Model, offset, query, saveModel } from '@commonplace-technologies/kernel';

await loadKernel();
const plate = new Model();
await draw.rectangle(plate, {
    corners: [
        [0, 0, 0],
        [4, 0, 0],
        [4, 3, 0],
        [0, 3, 0],
    ],
});
const before = saveModel(plate);
/** How many of the faces that one edit of the plate adds name the face they came from, in the difference of two saves. */
async function sourced(edit) {
    const { model } = /** @type {any} */ (loadModel(before)),
        known = new Set(query(model).faceIds());
    await edit(model, [...known]);
    const fresh = diff(before, saveModel(model)).faces.filter(
        (line) => line.kind !== 'removed' && !known.has(line.face),
    );
    return `${fresh.filter((line) => line.from.length > 0).length} of ${fresh.length}`;
}
const line = await sourced((model) =>
        draw.line(model, {
            points: [
                [2, 0, 0],
                [2, 3, 0],
            ],
        }),
    ),
    inset = await sourced((model, faceIds) => offset(model, { mode: 'inset', faceIds, distance: 0.5 }));

console.log(`Now:    new faces that name their source: ${line} after a line, and ${inset} after an inset`);
console.log('Wanted: all of them, after both');
const closed = /^([1-9]\d*) of \1$/.test(inset);
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
