// The model library (D005): saved documents, which `models.mjs` draws, and a record of each in `records.json`.
// `npm run models:update` draws every model again. It stores one that is new or got better, with its record.
// It refuses one that got worse, unless it is named: `npm run models:update -- --accept studio`, after looking at why.
import fs from 'node:fs';
import path from 'node:path';
import { createCore } from '../core/seam.mjs';
import { compare, measure } from './measure.mjs';
import { models } from './models.mjs';

export const UPDATE = 'npm run models:update';

/** The saved documents and the records in a folder. */
export function libraryIn(folder) {
    const file = (name) => path.join(folder, `${name}.json`),
        records = fs.existsSync(file('records')) ? JSON.parse(fs.readFileSync(file('records'), 'utf8')) : {};
    return {
        records,
        names: fs
            .readdirSync(folder)
            .flatMap((f) => (/^(?!records\.).*\.json$/.test(f) ? [path.basename(f, '.json')] : [])),
        saved: (name) => fs.readFileSync(file(name), 'utf8'),
        store(name, text, record) {
            records[name] = record;
            fs.writeFileSync(file(name), text);
            // a list of numbers on one line, so that a person can read it
            const lists = JSON.stringify(records, null, 1).replace(/\[[^[\]{}]*\]/g, (list) =>
                list.replace(/\n\s*/g, ' '),
            );
            fs.writeFileSync(file('records'), `${lists}\n`);
        },
    };
}
export const library = libraryIn(import.meta.dirname);

/** The document that a model's edits give, as the application saves it. */
export async function drawn(model, core) {
    const app = await createCore(core);
    await model.draw(app);
    return app.save();
}

/** What the update does with a model, which was drawn anew, and the differences that are the reason. */
async function verdict({ records, names, saved }, name, found, core) {
    const record = records[name],
        there = names.includes(name);
    if (!record) return { what: 'new', store: true };
    const { worse, better } = compare(record, found);
    // the document in the library can also have got worse, when it is opened in another way than before
    const kept = there ? compare(record, await measure(saved(name), core)).worse : [];
    if (worse.length || kept.length)
        return { what: 'worse', reasons: [...worse, ...kept.map((line) => `the saved document, ${line}`)] };
    if (better.length) return { what: 'better', reasons: better, store: true };
    return there ? { what: 'as recorded' } : { what: 'saved again', store: true };
}

/**
 * Draws every model again, and stores those that are new or better, and the one in `accept`. Answers what happened to
 * each, as lines of text, and the names of those that it refused.
 * @param {{ folder: string, accept?: string, wanted?: Record<string, { draw: (core: any) => Promise<unknown> }>, core?: { source: string } }} options
 */
export async function update({ folder, accept, wanted = models, core }) {
    if (accept && !Object.hasOwn(wanted, accept)) throw new Error(`There is no model ${accept}.`);
    const files = libraryIn(folder),
        lines = [],
        refused = [];
    for (const [name, model] of Object.entries(wanted)) {
        const text = await drawn(model, core),
            found = await measure(text, core),
            { what, reasons = [], store } = await verdict(files, name, found, core);
        const words = {
            worse: `worse, or only different, ${accept === name ? 'and stored because it is named' : 'so NOT STORED'}`,
        };
        if (store || accept === name) files.store(name, text, found);
        else if (what === 'worse') refused.push(name);
        lines.push([`${name}: ${words[what] ?? what}`, ...reasons].join('\n    '));
    }
    return { lines, refused };
}

if (process.argv[1] === import.meta.filename) {
    if (process.env.CI) throw new Error('The records are not updated in CI: a person looks at each change first.');
    const [flag, accept, ...more] = process.argv.slice(2);
    if (more.length || (flag && (flag !== '--accept' || !accept)))
        throw new Error(`Use: ${UPDATE} [-- --accept <model>]`);
    const { lines, refused } = await update({ folder: import.meta.dirname, accept });
    console.log(lines.join('\n'));
    if (refused.length) {
        console.log(`\nLook at why. If the new result is right, name one model: ${UPDATE} -- --accept ${refused[0]}`);
        process.exitCode = 1;
    }
}
