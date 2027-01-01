// The names of the files that a browser keeps for good (D006, "File names, caching and updates"): `assets/app.3f2a9c01b7de.js`.
// Another content has another name. So a page asks for the files of its own build, and never gets those of another.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The folder of these files. Every other file has a name that stays, and a browser asks each time whether it changed. */
export const ASSETS = 'assets';
/**
 * Stands for the hash where the sources or the bundler name such a file, as in `app.content-hash.js`. It is as long as the
 * hash that takes its place, so that nothing on the line moves, and each source map stays right.
 */
export const BLANK = 'content-hash';
const NAMED = new RegExp(`[\\w-]+\\.${BLANK}\\.(?:js|css)`, 'g');

/** `app.js` as the sources and the bundler name it, until its hash is known. */
export const blank = (/** @type {string} */ name) => name.replace(/\.(\w+)$/, `.${BLANK}.$1`);
/** The name without the hash: `assets/app.3f2a9c01b7de.js` is `app.js`. A name that stays is as it was. */
export const plain = (/** @type {string} */ file) => file.replace(/^assets\/([\w-]+)\.[0-9a-f]{12}\./, '$1.');
/** Where the site in `folder` has the file that is called so without its hash. Its `build.json` says it. */
export function fileNamed(/** @type {string} */ folder, /** @type {string} */ name) {
    const { files } = JSON.parse(readFileSync(join(folder, 'build.json'), 'utf8')),
        found = files.filter((file) => plain(file.path) === name);
    if (found.length !== 1) throw new Error(`${folder} has ${found.length} files called ${name}`);
    return found[0].path;
}

const hash = (/** @type {string} */ text) => createHash('sha256').update(text).digest('hex').slice(0, BLANK.length);

/**
 * Names files by their content. `files` has the text of each by its blank name, and the source map of a script beside it.
 * Answers with the texts by their new names, and with `named`, which puts these names into another text.
 * The name of a file comes from its text, its map, and the texts of all that it leads to, because it holds their names.
 * So a file that changes renames every file that leads to it, and no other. Two files may lead to each other.
 * @param {Map<string, string>} files
 */
export function withHashes(files) {
    const own = new Map();
    const ownHash = (name) => {
        if (!files.has(name)) throw new Error(`${name} is named, and the build does not make it`);
        if (!own.has(name)) own.set(name, hash(JSON.stringify([name, files.get(name), files.get(`${name}.map`)])));
        return own.get(name);
    };
    const leadsTo = (name, all = new Set()) => {
        if (all.has(name)) return all;
        all.add(name);
        ownHash(name);
        for (const [next] of files.get(name).matchAll(NAMED)) leadsTo(next, all);
        return all;
    };
    const names = new Map(),
        nameOf = (name) => {
            if (!names.has(name))
                names.set(name, name.replace(BLANK, hash([...leadsTo(name)].sort().map(ownHash).join())));
            return names.get(name);
        };
    const named = (/** @type {string} */ text) => text.replace(NAMED, nameOf);
    return {
        // a map quotes the sources, which stay as they are
        files: new Map([...files].map(([name, text]) => [named(name), name.endsWith('.map') ? text : named(text)])),
        named,
    };
}
