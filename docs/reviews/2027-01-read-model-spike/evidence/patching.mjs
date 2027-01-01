// Test "Patching" of D003-5: the random edits of D005-5, with undo and redo, on the operations of the application.
//   node patching.mjs [seeds] [first seed]
// After every edit, undo and redo each definition is patched in four ways, and compared with records that are built afresh,
// from a clone of the model: `K.tessellate(model)` gives the same object each time, so the model's own drawing would not be new.
import fs from 'node:fs';
import { generate } from '../../../../tests/random/generate.mjs';
import { play } from '../../../../tests/random/play.mjs';
import { K } from '../../../../vendor.js';
import { apply, build, differences, isEmpty, LAST_DIGITS, same, Source } from './read-model.mjs';

const [seeds = 40, first = 1] = process.argv.slice(2).map(Number);
const KINDS = ['faces', 'edges', 'vertices', 'bodies'], REACHES = ['listed', 'near', 'drawn', 'all'];
const PLACE = '    onDocument.shown(!failed.length);\n';
const app = fs.readFileSync(new URL('../../../../app.js', import.meta.url), 'utf8');
if (app.split(PLACE).length !== 2) throw new Error('app.js no longer ends show() as this script expects.');
const source = app.replace(PLACE, `${PLACE}    globalThis.shown(doc, history);\n`); // called after every edit, undo and redo

const total = { edits: 0, undos: 0, redos: 0, patches: 0, emptyPatches: 0, recordsInPatches: 0, recordsThatDidNotChange: 0, recordsInModels: 0 };
const wrong = Object.fromEntries(REACHES.map((reach) => [reach, { patches: 0, fields: {}, recordsRead: 0 }]));
const page = { copiesThatDiffer: 0 }, clones = { thatDiffer: 0, recordsWithOtherLastDigits: 0 }, closed = { bodies: 0, onlyByTheKernel: 0, onlyByTheReadModel: 0 };
const undone = { definitionsTheSame: 0, definitionsThatDiffer: 0 };

const held = new WeakMap(); // by document: its definitions, the undo list, and the records after each step of it
const snapshot = (r) => Object.fromEntries(KINDS.map((kind) => [kind, new Map(r[kind])]));
/** Every record, from a clone. In one case a clone is another model than its original: then from the model itself. */
function afresh(model) {
    const live = build(K, model), copy = build(K, model.clone());
    if (!differences(live, copy, LAST_DIGITS).length) { clones.recordsWithOtherLastDigits += differences(live, copy).length; return copy; }
    clones.thatDiffer++;
    return live;
}

/** Which of undo, redo and an edit led here. */
function wayTo(doc, history) {
    const was = held.get(doc);
    if (history.redo.length > was.redo.length) return 'undos';
    return was.redo.includes(history.undo.at(-1)) ? 'redos' : 'edits';
}
function begin(model, definition, fresh) {
    const sources = REACHES.map((reach) => new Source(K, model, { definition, reach }));
    return { sources, copy: { version: '0', ...structuredClone(build(K, model)) }, fresh };
}
/** Counts what one way of patching got wrong, and sets it right, so that an error counts once. */
function judge(trial, is) {
    const bad = differences(trial.records, is, LAST_DIGITS), at = wrong[trial.reach];
    at.recordsRead += Object.values(trial.read).reduce((a, b) => a + b);
    if (!bad.length) return;
    at.patches++;
    for (const { kind, id } of bad) {
        const [a, b] = [trial.records[kind].get(id), is[kind].get(id)];
        for (const field of Object.keys(b ?? a)) if (!same(a?.[field], b?.[field], LAST_DIGITS)) at.fields[`${kind}.${field}`] = (at.fields[`${kind}.${field}`] ?? 0) + 1;
    }
    trial.reset();
}
function follow(part, model, frame, is) {
    for (const trial of part.sources) {
        const patch = trial.step(frame, model);
        judge(trial, is);
        if (trial.reach !== 'near') continue;
        apply(part.copy, structuredClone(patch)); // as it arrives on the page
        if (differences(part.copy, is, LAST_DIGITS).length) page.copiesThatDiffer++;
        const changed = new Set(differences(part.fresh, is, LAST_DIGITS).map(({ kind, id }) => `${kind} ${id}`));
        const named = KINDS.flatMap((kind) => [...patch[kind].set.map(([id]) => id), ...patch[kind].remove].map((id) => `${kind} ${id}`));
        total.patches++;
        total.emptyPatches += isEmpty(patch);
        total.recordsInPatches += named.length;
        total.recordsThatDidNotChange += named.filter((name) => !changed.has(name)).length;
        total.recordsInModels += KINDS.reduce((sum, kind) => sum + is[kind].size, 0);
    }
    part.fresh = is;
    for (const b of K.query(model).bodies()) {
        const mine = is.bodies.get(b.id).closed;
        closed.bodies++; closed.onlyByTheKernel += b.closed && !mine; closed.onlyByTheReadModel += mine && !b.closed;
    }
}
/** Whether undo and redo bring back the same ids with the same data. */
function compareWithThen(then, now) {
    for (const [id, records] of now) {
        if (!then.has(id)) continue;
        if (differences(then.get(id), records, LAST_DIGITS).length) undone.definitionsThatDiffer++;
        else undone.definitionsTheSame++;
    }
}
globalThis.shown = (doc, history) => {
    if (!held.has(doc)) held.set(doc, { parts: new Map(), states: new Map(), redo: [] });
    const way = wayTo(doc, history), { parts, states } = held.get(doc), now = new Map();
    total[way]++;
    const models = new Map([['root', doc.root.model], ...[...doc.defs].map(([id, d]) => [id, d.part.model])]);
    for (const [id, model] of models) {
        const frame = K.tessellate(model).frame({ curvature: false, faceDebug: false }); // one for all: a second would list nothing
        const is = afresh(model);
        now.set(id, snapshot(build(K, model)));
        if (parts.has(id)) follow(parts.get(id), model, frame, is);
        else parts.set(id, begin(model, id, is));
    }
    const step = history.undo.at(-1) ?? 'start';
    if (way !== 'edits' && states.has(step)) compareWithThen(states.get(step), now);
    states.set(step, now);
    held.get(doc).redo = [...history.redo];
};

const failures = [];
for (let seed = first; seed < first + seeds; seed++) {
    const { failure } = await play(generate(seed), { source });
    if (failure) failures.push(`seed ${seed}: ${failure.stack ?? failure.message}`);
}
console.log(JSON.stringify({ seeds: `${first} to ${first + seeds - 1}`, failures, total, wrong, page, clones, closed, undone }, null, 1));
