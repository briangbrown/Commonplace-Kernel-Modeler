// Makes the copy of the application that the studies used, in the folder app/ beside this file, and loads modules from it.
// It copies what is needed from PLUMBLINE, the full path of a checkout of commit 3cb6c73 with its dependencies installed,
// and makes the few additions that the scripts need. Never commit app/. Remove it after use.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const APP = path.join(import.meta.dirname, 'app');
/** What the scripts of undo/ write. It stays when the copy is made again. */
export const DATA = path.join(APP, 'data');

const LONG = `/** Long sequences for the study of undo: the same phrases, on a larger site, without those that are meant to be refused. */
export function generateLong(seed, length) {
    const plan = new Plan(seed);
    plan.site = function () { // a larger piece of ground
        const w = this.size(3, 10), d = this.size(3, 10);
        const taken = (x, y) => this.things.some((t) => x < t.x + t.w + 1 && t.x < x + w + 1 && y < t.y + t.d + 1 && t.y < y + d + 1);
        let x = 0, y = 0;
        for (let i = 0; i < 40; i++) { [x, y] = [this.g.whole(0, 45) * 2, this.g.whole(0, 35) * 2]; if (!taken(x, y)) break; }
        return { x, y, z: 0, w, d, h: 0 };
    };
    PHRASES[plan.g.pick(['box', 'walls'])].make(plan);
    PHRASES.opening.make(plan, plan.things[0]);
    while (plan.steps.length < length) choose(plan);
    return plan.steps.slice(0, length);
}

`;
/** File, what stands there, what comes in its place. */
const ADDITIONS = [
    // the live document and the open group, for measuring
    ['tests/core/seam.mjs', '    return {\n        /**\n         * Run one operation.', '    return {\n        raw: app,\n        setInside: (id) => { state.editInst = id ? instance(id) : null; },\n        /**\n         * Run one operation.'],
    // what each kernel call made of each face
    ['src/app.js', '        this.steps.push({ model });\n        this.ran = true;\n', '        this.steps.push({ model });\n        globalThis.__became?.(part, r);\n        this.ran = true;\n'],
    ['tests/random/generate.mjs', '/** The steps that belong to a seed, always the same. */\n', `${LONG}/** The steps that belong to a seed, always the same. */\n`],
];
/** For the study of undo only: reading the document without its volume and its check, which take longer than an edit. */
const QUICK = [
    ['tests/core/seam.mjs', 'volume: p.q.massProperties()?.volume ?? null,', 'volume: null,'],
    ['tests/core/seam.mjs', 'problems: K.validate(p.model).problems.length,', 'problems: 0,'],
];

/** Makes the copy, and answers a function that loads one of its modules. */
export function patched({ quick = false } = {}) {
    const from = process.env.PLUMBLINE;
    if (!from || !fs.existsSync(path.join(from, 'node_modules')))
        throw new Error('Set PLUMBLINE to the full path of a checkout of commit 3cb6c73 with its dependencies installed.');
    for (const part of ['src', 'tests', 'node_modules', 'package.json']) fs.rmSync(path.join(APP, part), { recursive: true, force: true });
    fs.mkdirSync(DATA, { recursive: true });
    for (const part of ['src', 'tests/core', 'tests/random', 'package.json']) fs.cpSync(path.join(from, part), path.join(APP, part), { recursive: true });
    fs.symlinkSync(path.join(from, 'node_modules'), path.join(APP, 'node_modules'));
    for (const [name, old, put] of quick ? [...ADDITIONS, ...QUICK] : ADDITIONS) {
        const file = path.join(APP, name), parts = fs.readFileSync(file, 'utf8').split(old);
        if (parts.length !== 2) throw new Error(`${name}: expected once, found ${parts.length - 1} times. Is PLUMBLINE at commit 3cb6c73?\n${old}`);
        fs.writeFileSync(file, parts.join(put));
    }
    return (name) => import(pathToFileURL(path.join(APP, name)).href);
}
