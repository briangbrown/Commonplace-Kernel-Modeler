// Plays a sequence of edits on a new document and checks every state it goes through (D005).
// After each step the kernel's `validate` finds nothing, and a refused step changed nothing. At the end every step is
// undone and made again, and the document is saved and opened. States are compared by shape, never by id (KC-14).
import { model } from '../core/helpers.mjs';
import { createCore } from '../core/seam.mjs';
import { wrongAfterErase } from './erased.mjs';
import { make, Table } from './steps.mjs';

/** The core, which reads a state only once: reading takes longer than most edits. */
function readingOnce(core) {
    const known = new Map();
    const read =
        (name) =>
        (definition = '') => {
            const key = name + definition;
            if (!known.has(key)) known.set(key, core[name](definition || undefined));
            return known.get(key);
        };
    const change =
        (name) =>
        (...args) => {
            known.clear();
            return core[name](...args);
        };
    return {
        ...core,
        ...Object.fromEntries(['read', 'faces', 'edges'].map((name) => [name, read(name)])),
        ...Object.fromEntries(['run', 'undo', 'redo', 'open'].map((name) => [name, change(name)])),
    };
}

/** Where two states differ first, or '' when they are the same. A file holds no minus zero, so that is a zero here too. */
export function difference(a, b, path = 'the model') {
    if (a === b || Object.is(a, b)) return '';
    if (typeof a !== 'object' || typeof b !== 'object' || !a || !b)
        return `${path} was ${JSON.stringify(a)} and is ${JSON.stringify(b)}`;
    if (Array.isArray(a) && a.length !== b.length) return `${path} had ${a.length} entries and has ${b.length}`;
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
        const found = difference(a[key], b[key], `${path}, ${key}`);
        if (found) return found;
    }
    return '';
}

const lineBetween = (...ends) => ends.sort().join();
/** An outline from its smallest corner on, without the `lines` that go into it and back. */
function withoutSpurs(points) {
    const ring = [],
        lines = [];
    for (const p of points.map((x) => JSON.stringify(x))) {
        if (ring.at(-2) === p) lines.push(lineBetween(p, ring.pop()));
        else ring.push(p);
    }
    // the same where the list ends and begins again
    while (ring.length > 2 && ring.at(-2) === ring[0]) lines.push(lineBetween(...ring.splice(-2)));
    while (ring.length > 2 && ring.at(-1) === ring[1]) lines.push(lineBetween(...ring.splice(0, 2)));
    const first = ring.indexOf([...ring].sort()[0]);
    return { lines, outline: [...ring.slice(first), ...ring.slice(0, first)].join() };
}
/** The lines that hang into the openings of a part, each with its face. */
function hangingLines({ faces }) {
    const found = new Map();
    for (const { holes, ...face } of faces.map((f) => JSON.parse(f)))
        for (const line of holes.flatMap((h) => withoutSpurs(h).lines)) found.set(line, JSON.stringify(face));
    return found;
}
/** How much of a volume may come and go with a hanging line: its last digits, because it is summed along the outlines. */
const ROUNDING = 1e-12;
/** The steps that can find everything as they would make it. Any other that is accepted changes the model. */
const MAY_DO_NOTHING = new Set(['line', 'rectangle', 'circle', 'arc', 'closeChain', 'makeUnique', 'paint']);

/** Two states of a part, without the hanging lines that only one of them has. */
function withoutLostLines(a, b) {
    const [inA, inB] = [hangingLines(a), hangingLines(b)];
    const lost = new Map([...inA, ...inB].filter(([line]) => !inA.has(line) || !inB.has(line)));
    if (!lost.size) return [a, b];
    const losing = new Set(lost.values());
    const face = (text) => {
        const { holes, ...rest } = JSON.parse(text);
        if (!losing.has(JSON.stringify(rest))) return text;
        return JSON.stringify({ ...rest, holes: holes.map((h) => withoutSpurs(h).outline).sort() });
    };
    const edge = (text) => {
        const { wire, ...rest } = JSON.parse(text);
        return lost.has(lineBetween(JSON.stringify(rest.start), JSON.stringify(rest.end)))
            ? JSON.stringify(rest)
            : text;
    };
    const part = (d) => ({ ...d, faces: d.faces.map(face).sort(), edges: d.edges.map(edge).sort() });
    const same = Math.abs(a.volume - b.volume) <= ROUNDING * Math.abs(b.volume);
    return [{ ...part(a), volume: same ? b.volume : a.volume }, part(b)];
}
/**
 * Where two states differ first, apart from what the kernel's undo loses: a line that hung into an opening no longer
 * belongs to the opening's outline, and counts as a wire. Left out are that line, whether it is a wire, the corner at
 * which the outlines of the openings in its face begin, and the rounding of the volume. Nothing else is left out, and
 * only undo and redo are compared this way. Kernel request "Undo keeps a line that hangs into an opening".
 */
export function differenceAfterUndo(was, is) {
    if (!difference(was, is) || was.placed.length !== is.placed.length) return difference(was, is);
    const [root, ...placed] = [was.root, ...was.placed].map((part, i) =>
        withoutLostLines(part, [is.root, ...is.placed][i]),
    );
    const state = (side) => ({ root: root[side], placed: placed.map((pair) => pair[side]) });
    return difference(state(0), state(1));
}

/** What went wrong. `check` and the kind of the step tell one failure from another. */
export class Failure extends Error {
    constructor(check, step, kind, message) {
        super(message);
        this.check = check;
        this.step = step;
        this.kind = kind;
    }
    /** In words, for the sequence with this name. */
    describe(name) {
        const { check, kind, step, message } = this;
        return `${name} fails at step ${step + 1}, "${kind}", in the check "${check}":\n  ${message.replaceAll('\n', '\n  ')}`;
    }
}

/** The states that the undo list goes back to, and the checks of each step. */
class Watch {
    step = 0;
    kind = '';
    atEnd = false;
    constructor(core) {
        this.core = core;
        this.states = [model(core)]; // the state before the first step, and after each
        this.kinds = []; // the kind of each step in the undo list, and after them of each that was undone
        this.at = 0; // how many of the steps are not undone
    }
    get now() {
        return this.states[this.at];
    }
    /** Compares the model with a state, and answers it. */
    same(state, check, words, compare = difference) {
        const now = model(this.core),
            found = compare(state, now);
        if (found) throw this.failure(check, `${words}, but ${found}`);
        return now;
    }
    failure(check, words) {
        return new Failure(check, this.step, this.kind, this.atEnd ? `At the end: ${words}` : words);
    }
    valid() {
        const { definitions } = this.core.read(),
            bad = definitions.find((d) => d.problems),
            pointed = definitions.find((d) => d.loosePoints);
        if (bad) throw this.failure('validate', `The kernel finds ${bad.problems} problems in ${bad.name}`);
        if (pointed) throw this.failure('loose point', `${pointed.name} holds a point that no line reaches`);
    }
    refused(before, message) {
        const { undo } = this.core.history();
        this.same(this.now, 'refusal', 'A refused step should change nothing');
        if (undo.join() !== before.undo.join())
            throw this.failure(
                'refusal',
                `A refused step changed the undo list: ${undo.length} steps, not ${before.undo.length}`,
            );
        this.keepsRedo(before, message);
    }
    /** A step that changed nothing leaves the redo list, or empties it and says so: the kernel would redo what it did and took back. */
    keepsRedo(before, message) {
        const { redo } = this.core.history();
        if (redo.join() === before.redo.join()) return;
        if (redo.length || !message.includes('can no longer be redone'))
            throw this.failure('refusal', 'A step that changed nothing changed the redo list without a word');
        this.forgetRedo();
    }
    forgetRedo() {
        this.states.length = this.at + 1;
        this.kinds.length = this.at;
    }
    /** After an edit that was made. `replaced`: it stands in the place of the newest one. */
    made(before, replaced, message) {
        const { undo } = this.core.history(),
            state = model(this.core);
        if (undo.join() === before.undo.join() && !replaced && !difference(this.now, state)) {
            this.keepsRedo(before, message); // it had nothing to do
            if (!MAY_DO_NOTHING.has(this.kind) && !message.includes('is there already'))
                throw this.failure('silence', 'The step was accepted, and changed nothing');
            return false;
        }
        if (replaced) this.at--;
        this.forgetRedo();
        this.states.push(state);
        this.kinds.push(this.kind);
        // a sequence is too short for the list to drop its oldest steps (ADR-0023)
        if (undo.length !== this.kinds.length)
            throw this.failure('history', `The undo list has ${undo.length} steps after ${this.kinds.length} edits`);
        this.at = undo.length;
        return true;
    }
    /** One step back or forth. Answers false when the list has no more. */
    async walk(name) {
        const [possible, to] =
            name === 'undo' ? [this.at > 0, this.at - 1] : [this.at < this.kinds.length, this.at + 1];
        const r = await this.core[name]();
        if (r.ok !== possible) throw this.failure(name, `${name} said: ${r.message}`);
        if (!possible) return false;
        this.kind = this.kinds[Math.min(this.at, to)];
        this.at = to;
        const words = `After ${name} the model should be as it was`;
        this.states[to] = this.same(this.now, name, words, differenceAfterUndo);
        this.valid();
        return true;
    }
}

/** What the step was to erase is gone, and nothing else. */
function checkErased(watch, table) {
    for (const { definition, was, gone, isOpening } of table.erases) {
        const wrong = wrongAfterErase(was, gone, table.part(definition), isOpening);
        if (wrong)
            throw watch.failure('leftover', `${definition === 'root' ? 'In the model' : 'In the group'}: ${wrong}`);
    }
}

/** A copy of loose shapes makes no group, and what it brought is there (ADR-0051). */
function checkCopied(watch, step, r, groups) {
    if ((step.do !== 'count' && !step.copy) || step.groups || !r.value?.faces) return;
    const now = watch.core.read().instances.length;
    if (now !== groups)
        throw watch.failure('group', `There were ${groups} groups before the copy, and there are ${now}`);
    if (step.faces && !r.value.faces.length) throw watch.failure('copy', 'No face of the copy is there');
}

const isWalk = (step) => step.do === 'undo' || step.do === 'redo';

/** One step and its checks. Answers what became of it. */
async function advance(table, watch, step) {
    if (isWalk(step)) {
        let walked = 0;
        table.pushed = table.copied = null;
        while (walked < step.times && (await watch.walk(step.do))) walked++;
        return { do: step.do, ok: walked > 0, message: walked ? '' : 'Nothing to do.' };
    }
    const before = watch.core.history(),
        groups = watch.core.read().instances.length,
        r = await make(table, step);
    let changed = false;
    if (r.ok) changed = watch.made(before, step.do === 'correct' || !!r.replaced, r.message);
    else watch.refused(before, r.message);
    if (r.ok) checkErased(watch, table);
    if (r.ok) checkCopied(watch, step, r, groups);
    if (r.ok && step.do === 'reopen')
        watch.same(watch.states[watch.at - 1], 'reopen', 'A model that is opened again should be the same');
    watch.valid();
    return { do: step.do, ok: r.ok, message: r.message, gone: !!r.gone, changed };
}

/** Undoes everything, makes it again, and opens what is saved in another document. */
async function finish(watch, options) {
    watch.atEnd = true;
    while (await watch.walk('undo'));
    while (await watch.walk('redo'));
    watch.kind = 'the end';
    const other = readingOnce(await createCore(options)),
        opened = await other.open(watch.core.save());
    if (!opened.ok) throw watch.failure('save', `The saved model was refused: ${opened.message}`);
    const found = difference(watch.now, model(other));
    if (found) throw watch.failure('save', `The model should be the same after saving and opening, but ${found}`);
}

/**
 * Plays the steps. Answers what became of each, and the failure that ended it, or null.
 * `options` go to createCore(): `source` is the text of another app.js.
 * @returns {Promise<{ done: any[], failure: Failure | null, core: any }>}
 */
export async function play(steps, options = {}) {
    const { warn, error } = console;
    // the kernel writes each refusal there too (kernel request "A refusal writes nothing to the console")
    console.warn = console.error = () => {};
    const core = readingOnce(await createCore(options)),
        table = new Table(core),
        watch = new Watch(core),
        done = [];
    try {
        for (const [i, step] of steps.entries()) {
            watch.step = i;
            watch.kind = step.do;
            done.push(await advance(table, watch, step));
        }
        watch.step = steps.length;
        await finish(watch, options);
        return { done, failure: null, core };
    } catch (e) {
        const failure = e instanceof Failure ? e : new Failure('error', watch.step, watch.kind, e.stack ?? String(e));
        return { done, failure, core };
    } finally {
        Object.assign(console, { warn, error });
    }
}
