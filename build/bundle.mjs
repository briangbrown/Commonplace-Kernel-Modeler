// What the two stages of the build share (D002): how a script is made, and how it finds the libraries.
import { readFileSync } from 'node:fs';
import { LIBRARIES } from './library-list.mjs';

/** Where the first stage puts the libraries, and both put their records. Git ignores it. */
export const OUT = 'out';
/** How every script of the site is made. */
export const OPTIONS = /** @type {const} */ ({
    bundle: true,
    format: 'esm',
    minify: true,
    target: 'es2022',
    metafile: true,
    write: false,
});

const libraryOf = (name) => Object.keys(LIBRARIES).find((library) => name in LIBRARIES[library].packages);
const ALL_FROM = /\*\s*(?:as\s+[\w$]+\s+)?from\s*['"]([^'"]+)['"]/g;
/**
 * Whether a module takes all names at once from a package of which the library file holds only some. It would get what is in
 * the file, and a name that is not there would be undefined without a word.
 */
const asksForMore = ({ path: name, kind, importer }, library) =>
    LIBRARIES[library].packages[name] !== '*'
    && (kind === 'dynamic-import'
        || [...readFileSync(importer, 'utf8').matchAll(ALL_FROM)].some(([, from]) => from === name));

/**
 * Leaves the libraries out of a script, which imports each from its file. A page does not know a package by its name: an
 * import map would tell it, but that is a script inside the page, which the content security policy forbids.
 * `own` is the library that is being made, and `site` is the way from the script to the top folder of the site.
 */
export const librariesApart = ({ own = null, site = './' } = {}) => ({
    name: 'libraries-apart',
    setup(build) {
        build.onResolve({ filter: /^[^./]/ }, (asked) => {
            const { path: name, kind } = asked;
            if (kind === 'entry-point') return undefined;
            const library = libraryOf(name);
            if (library && library !== own) {
                if (asksForMore(asked, library))
                    return { errors: [{ text: `${library}.js holds a part of ${name}: import each name by itself` }] };
                // an import that is not used goes away
                return { path: `${site}${library}.js`, external: true, sideEffects: false };
            }
            if (own) return undefined; // a part of this library
            return { errors: [{ text: `${name} is in no library file: add it to build/library-list.mjs` }] };
        });
    },
});
