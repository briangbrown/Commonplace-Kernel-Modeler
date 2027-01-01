// The kernel floor in the upgrade gate (docs/designs/D011-file-format.md): each file asks for the kernel release
// KERNEL_FLOOR, so that release must read all that the installed one saves. A kernel drops what it does not know
// without a word, and the date of its format does not change for it (KC-3): only loading and saving again shows it.
// Like the rest of the gate, the checks answer with sentences.
import fs from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

/** The members that a save of the kernel may have. `recordsOf` in app.js puts the first three into a file, and leaves out the rest. */
export const SAVED = ['format', 'formatVersion', 'mesh', 'tolerances', 'version', 'since', 'merged'];

/** A sentence for each member of these saves that is not among them. */
export const unlistedMembers = (saves) =>
    [...new Set(saves.flatMap((save) => Object.keys(save)))]
        .filter((member) => !SAVED.includes(member))
        .map((member) => `The kernel's save has the member ${member}, which Plumbline would leave out of a file.`);

/** How a kernel loads records and saves them again. Before 0.2.0 the two functions were called loadMesh and saveMesh. */
export function resaves(K) {
    const load = K.loadModel ?? K.loadMesh,
        save = K.saveModel ?? K.saveMesh;
    return (records) => {
        const r = load(records, { tolerances: 'keep' });
        return r.ok ? { saved: save(r.model ?? r.mesh) } : { refused: r.error.message };
    };
}

/**
 * What happened to one model, in words: nothing when it came back as it was.
 * @param {any} records
 * @param {{ saved?: any, refused?: string }} result
 */
function differences(records, { saved, refused }) {
    if (!saved) return [`refuses a model ("${refused}")`];
    // as text and back, because a file has no -0 and no member without a value
    const { format, formatVersion, mesh } = JSON.parse(JSON.stringify(saved)),
        before = { format: records.format, formatVersion: records.formatVersion, ...records.mesh },
        after = { format, formatVersion, ...mesh };
    return Object.keys({ ...before, ...after })
        .filter((name) => !isDeepStrictEqual(before[name], after[name]))
        .map((name) => `${name in after ? 'changes' : 'drops'} ${name}`);
}

/**
 * What an older kernel loses of the documents that the installed one made.
 * @param {{ name: string, text: string }[]} documents The saved texts, each with a name for the sentences.
 * @param {string} release The older kernel's.
 * @param {(records: any) => { saved?: any, refused?: string }} resave How it loads records and saves them again.
 */
export function floorProblems(documents, release, resave) {
    /** @type {Map<string, Set<string>>} */
    const found = new Map();
    for (const { name, text } of documents) {
        const { root, defs } = JSON.parse(text);
        for (const { mesh } of [root, ...defs])
            for (const what of differences(mesh, resave(structuredClone(mesh))))
                found.set(what, (found.get(what) ?? new Set()).add(name));
    }
    const list = (names) => names.slice(0, 3).join('; ') + (names.length > 3 ? `; and ${names.length - 3} more` : '');
    return [...found].map(([what, names]) => `Kernel ${release} ${what}, in: ${list([...names])}.`);
}

/** The name under which package.json keeps the kernel of the floor, while the installed one is newer. */
const KEPT = 'kernel-floor';
/** The kernel of the floor: the installed one, or the older one that an upgrade keeps for this check alone. */
export async function kernelOfFloor(floor, installed, K) {
    if (floor === installed) return K;
    const file = new URL(`../../node_modules/${KEPT}/package.json`, import.meta.url),
        kept = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).version : 'missing';
    if (kept !== floor)
        throw new Error(
            `KERNEL_FLOOR is ${floor}, the installed kernel is ${installed}, and ${KEPT}, which stands for the floor, is ${kept}. `
                + `Run \`npm install --save-dev --save-exact ${KEPT}@npm:@commonplace-technologies/kernel@${floor}\`.`,
        );
    const older = await import(KEPT);
    await older.loadKernel();
    return older;
}
