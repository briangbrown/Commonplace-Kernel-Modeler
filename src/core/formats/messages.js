// The words for what the reader answers: one row for each code. The catalog of
// docs/designs/D009-errors-recovery.md takes them over. A sentence can hold a short text from the file, such as an id:
// show it as text, never as markup.

const count = (n, one, many) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const MOST = {
    bytes: (n) => `the most is ${n / 2 ** 20} MB`,
    depth: (n) => `its data may be nested ${n} deep`,
    definitions: (n) => `the most is ${count(n, 'different group', 'different groups')}`,
    instances: (n) => `the most is ${count(n, 'group', 'groups')}, counting every copy`,
    magnitude: (n) => `the most is ${count(n / 1000, 'km', 'km')} from the origin`,
};
const WORDS = {
    // Refusals: what is wrong, then what to do.
    'file.not-plumbline': () => 'This is not a Plumbline file.',
    'file.too-large': ({ limit, most }) =>
        `This file is too large for Plumbline: ${MOST[limit](most)}. Open a smaller model.`,
    'file.damaged': () => 'This file is damaged: it ends too early. Try another copy of it.',
    'file.newer': () => 'A newer Plumbline saved this file. Reload the page to get the newest one, then try again.',
    'file.invalid': ({ path }) => `This file is damaged${path && `, at ${path.slice(0, 80)}`}. Try another copy of it.`,
    'file.geometry': (_data, kernel) =>
        `The geometry in this file is damaged. Try another copy of it. ${kernel.message.slice(0, 200)}`,
    'runner.canceled': () => 'This file was not opened, because you canceled it.',
    'runner.silent': () => 'This file was not opened: checking it made no progress for too long.',
    'runner.failed': () => 'This file was not opened, because checking it failed. Try another copy of it.',
    'runner.unavailable': () => 'This file was not opened, because it could not be checked first.',
    // Notices.
    'file.geometry-problems': ({ problems }) =>
        `The kernel finds ${count(problems, 'problem', 'problems')} in the geometry of this model.`,
    'file.paint-dropped': ({ faces }) =>
        `The paint of ${count(faces, 'face that is', 'faces that are')} no longer there was left out.`,
    'file.name-cut': ({ limit }) => `A name longer than ${limit} characters was cut.`,
};

// Why the stored model does not open. There is no other copy of it to try, and no smaller one.
const STORED = {
    'file.too-large': ({ limit, most }) => `it is too large for Plumbline: ${MOST[limit](most)}`,
    'file.newer': () => 'a newer Plumbline saved it. Reload the page to get the newest one',
    'runner.canceled': () => 'you canceled it',
    'runner.silent': () => 'checking it made no progress for too long',
    'runner.failed': () => 'checking it failed',
    'runner.unavailable': () => 'it could not be checked first',
};

/** The sentence for a refusal or a notice of the reader. */
export const say = ({ code, data, kernel }) => WORDS[code](data, kernel);
/**
 * The sentence for a refusal of a model that the browser keeps, which `name` says. `again` tells how to try it once more,
 * when the model was given up before it was known to be damaged.
 */
export const sayStored = ({ code, data }, name = 'Your last model', again = ' Reload the page to try again.') =>
    `${name} was not opened: ${STORED[code]?.(data) ?? 'it is damaged'}.${code.startsWith('runner.') ? again : ''}`;
