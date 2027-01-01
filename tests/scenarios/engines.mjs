// The tests that do not run in every engine (D005). `limit` is a row of the table "What is not tested in every engine" in
// docs/limitations/browsers-and-devices.md, which gives the reason. tests/count.test.mjs compares the two.
import path from 'node:path';

/** @typedef {{ limit: string, engines: string[], tag?: string, file?: string, title?: string }} Limit */
/** @type {Limit[]} */
export const LIMITS = [
    { limit: 'Touch', engines: ['firefox', 'webkit'], tag: '@touch' },
    { limit: 'Reference pictures', engines: ['firefox', 'webkit'], file: 'reference.spec.mjs' },
    { limit: 'A window that changes screens', engines: ['firefox', 'webkit'], file: 'screens.spec.mjs' },
    { limit: 'The coverage report', engines: ['firefox', 'webkit'], file: 'coverage.spec.mjs' },
];

/** The entry for a test in an engine, if it has one. `file` is a whole path. */
export const limitOf = (engine, { file, title, tags }) =>
    LIMITS.find(
        (l) =>
            l.engines.includes(engine)
            && (!l.tag || tags.includes(l.tag))
            && (!l.file || l.file === path.basename(file))
            && (!l.title || l.title === title),
    );
