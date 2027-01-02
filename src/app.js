// Plumbline — a direct 3D modeler for the browser.
// All geometry is made and edited by @commonplace-technologies/kernel; this file is
// the host around it: document, undo, display, inference, tools and interface.
import {
    K,
    KERNEL_FLOOR,
    KERNEL_RELEASE,
    writeStep,
    THREE,
    LineSegments2,
    LineSegmentsGeometry,
    LineMaterial,
    z,
} from './packages.ts';
import { LIMITS, read, records, shortened } from './core/formats/read.js';
import { recordProblem } from './core/formats/records.js';
import { ruleProblem } from './core/formats/version-1.js';
import { say, sayStored } from './core/formats/messages.js';
import { createSession } from './client/session/index.ts';
import { PATIENCE, tryOut } from './hosts/browser/runner.js';
import { PAUSE, servedCommit } from './hosts/browser/update.ts';
import { createKernel } from './core/kernel/index.ts';

/** The build of this page, which the site build writes into it (D006), or null in a development copy. */
const BUILD = (({ release, commit, kernel } = {}) =>
    commit ? { product: 'plumbline', release, commit, kernel } : null)(
    /** @type {HTMLElement} */ (document.querySelector('#build'))?.dataset,
);

/* ───────────────────────────── 1. Small helpers ───────────────────────────── */

const FT = 0.3048,
    IN = 0.0254;
const V3 = THREE.Vector3,
    M4 = THREE.Matrix4;
const $ = (s) => document.querySelector(s);
/** @returns {NodeListOf<HTMLElement>} */
const $$ = (s) => document.querySelectorAll(s);
/** An element that holds a text. The text stays text: it can come from a file (D008). */
const textElement = (tag, text, className = '') =>
    Object.assign(document.createElement(tag), { textContent: text, className });
const vec = (a) => new V3(a[0], a[1], a[2]);
/** @typedef {[number, number, number]} Point The kernel's form of a point or a direction. */
/** @returns {Point} */
const arr = (v) => [v.x, v.y, v.z];
const AXES = [new V3(1, 0, 0), new V3(0, 1, 0), new V3(0, 0, 1)];
const AXIS_COLORS = [0xd92d20, 0x2e9e44, 0x2b6fdb];
const AXIS_NAMES = ['On Red Axis', 'On Green Axis', 'On Blue Axis'];
const IDENT = new M4();
const kmat = (m) => ({ elements: Array.from(m.elements) });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
let uidCounter = 0;
const newId = (p) =>
    `${p}-${Date.now().toString(36)}${(uidCounter++).toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;

/** What the user is told of an edit that did not happen. `error` has it as data, when it came from the adapter (D003). */
class Refusal extends Error {
    constructor(/** @type {string} */ message, /** @type {import('./base/index.ts').Refusal | null} */ error = null) {
        super(message);
        this.error = error;
    }
}
/** The kernel's own words, until the message catalog has some for each code (D009-3). */
const wordsOf = (/** @type {import('./base/index.ts').Refusal} */ { kernel }) =>
    kernel?.message || 'The kernel refused this edit.';

/* ───────────────────────────── 2. Units ───────────────────────────── */

/** What a bare number counts, by the unit setting. */
const BARE = { ftin: IN, m: 1, mm: 0.001 };
const METERS = {
    mm: 0.001,
    cm: 0.01,
    m: 1,
    ft: FT,
    foot: FT,
    feet: FT,
    "'": FT,
    in: IN,
    inch: IN,
    inches: IN,
    '"': IN,
};
const METRIC = [METERS.m, METERS.cm, METERS.mm];
/** What a refusal shows as an example. */
const SIZE_LIKE = { ftin: '12\'-6"', m: '2.4', mm: '2400' },
    PAIR_LIKE = { ftin: "8'x10'", m: '2.4x3.5', mm: '2400x3500' };
/** The smallest size of a shape and the longest length, in meters. Beyond 10 km the numbers of the display are about 1 mm apart. */
const SMALLEST = 1e-6,
    LONGEST = 10000;
const quoted = (text) => `“${text.length > 24 ? `${text.slice(0, 24)}…` : text}”`;

/** A typed text with plain marks in place of typographic ones: curly quotes, primes, ½, × and long dashes. */
const plain = (text) =>
    String(text)
        .replace(
            /(\d?)([¼-¾⅐-⅞])(?=(\d?))/g,
            (_, before, c, after) =>
                `${before && `${before} `}${c.normalize('NFKC').replace('\u2044', '/')}${after && ' '}`,
        )
        .replace(/[‘’′]/g, "'")
        .replace(/[“”″]|''/g, '"')
        .replace(/[\u2010-\u2015\u2212]/g, '-')
        .replace(/×/g, 'x')
        .toLowerCase()
        .trim();

/** A number whose commas could group its thousands, and the same text without those commas. */
const GROUPED = /(^|[^\d.,])([1-9]\d{0,2}(?:,\d{3})+)(?![\d,])/g;
const ungrouped = (text) => text.replace(GROUPED, (_, before, number) => before + number.replaceAll(',', ''));
const pointed = (text) => text.replaceAll(',', '.');
const twoMeanings = (text) =>
    new Refusal(`${quoted(text)} has two meanings. Type ${ungrouped(text)} or ${pointed(text)}.`);
/** A sign, then a fraction that a whole number can precede, or a number; then a unit. */
const TERM =
    /\s*([-+]?)\s*(?:(?:(\d+)(?:\s+|-))?(\d+)\s*\/\s*(\d+)|(\d+(?:\.\d*|,\d+)?|[.,]\d+))\s*(mm|cm|m|feet|foot|ft|inches|inch|in|['"])?\s*/y;
/** The terms of a length, such as the two of `12'-6"`, or null if the text is no row of terms. */
function termsOf(text) {
    const terms = [];
    TERM.lastIndex = 0;
    while (TERM.lastIndex < text.length) {
        const m = TERM.exec(text);
        if (!m) return null;
        const [, sign, whole = 0, over, under, number, unit] = m;
        // only inches follow a dash or a plus, after their feet, and in `20',6"` the comma is no decimal mark
        if (terms.length && ((sign && terms.at(-1).unit !== FT) || number?.startsWith(','))) return null;
        terms.push({
            sign,
            value: over ? Number(whole) + Number(over) / Number(under) : parseFloat(pointed(number)),
            fraction: !!over,
            unit: unit ? METERS[unit] : null,
        });
    }
    return terms;
}
/** The size of the terms together: one alone, feet and inches, or metric units from large to small. Anything else has none, NaN. */
function sumOf(terms, units) {
    const [first, second] = terms;
    if (terms.length === 1) return first.value * (first.unit ?? BARE[units]);
    if (first.unit === FT)
        return terms.length === 2 && (second.unit ?? IN) === IN ? first.value * FT + second.value * IN : NaN;
    const falls = terms.every((t, i) => METRIC.includes(t.unit) && !t.fraction && (!i || t.unit < terms[i - 1].unit));
    return falls ? terms.reduce((sum, t) => sum + t.value * t.unit, 0) : NaN;
}
/** The terms of a length and its size in meters, which is NaN when the text is no length. */
function measured(text, units) {
    const terms = (text.length <= 64 && termsOf(text)) || [];
    return { terms, size: terms.length ? sumOf(terms, units) : NaN };
}
const isLength = (text, units) => Number.isFinite(measured(text, units).size);
/**
 * One length in plain marks, in meters, and whether it is `bare`, without a unit. A comma is a decimal mark, and refused
 * where it could also group thousands. Text that is a length only without such commas, as 1,000,000, is refused too.
 */
function readLength(text, units, like) {
    const whole = ungrouped(text),
        decimal = isLength(text, units);
    if (decimal && whole !== text) throw twoMeanings(text);
    const { terms, size } = measured(whole, units),
        bare = terms.every((t) => t.unit === null);
    if (!Number.isFinite(size))
        throw new Refusal(`${quoted(text)} cannot be read as a length. Type, for example, ${like}.`);
    if (bare && terms[0].fraction && units !== 'ftin')
        throw new Refusal(
            `The fraction ${quoted(text)} needs a unit. Type ${whole}" for inches, or a decimal such as ${SIZE_LIKE[units]}.`,
        );
    if (size > LONGEST)
        throw new Refusal(
            `${quoted(text)} is longer than 10 km, the most that can be typed. Type, for example, ${like}.`,
        );
    if (!decimal) throw new Refusal(`${quoted(text)} groups its digits with commas. Type ${whole}.`);
    return { meters: terms[0].sign === '-' ? -size : size, bare };
}
const tooSmall = (text, like) =>
    new Refusal(`${quoted(text)} is too small: a size is at least 0.001 mm. Type, for example, ${like}.`);

/** A typed length in meters. What has no meaning, or two, is refused. A bare number is inches, meters or millimeters by unit setting. */
function parseLength(text, units = doc.units) {
    return readLength(plain(text), units, SIZE_LIKE[units]).meters;
}
/** A typed length that is the size of something, so it is not zero. With `signed` it may be below zero, which turns the direction. */
function parseSize(text, signed = false) {
    const len = parseLength(text);
    if ((signed ? Math.abs(len) : len) < SMALLEST) throw tooSmall(plain(text), SIZE_LIKE[doc.units]);
    return len;
}
/** Whether the browser's language writes a comma as its decimal mark. */
function decimalComma() {
    try {
        return new Intl.NumberFormat(navigator.language).format(1.5).includes(',');
    } catch {
        return false;
    } // a language that Intl does not know
}
/** Two numbers with a comma between them, or one with a decimal comma: 8,10 and ,10, also with points that group, 1.200,50. */
const COMMA_ALONE = /^[-+]?(?:\d*|\d{1,3}(?:\.\d{3})+),\d+$/;
/** The text `s`, in which only one of two sizes has a unit, as the one size that it may be instead: `1.5m` for `1,5m`. */
function asOneSize(s, units) {
    const offers = /\d,\d/.test(s) ? [ungrouped(s), pointed(s)].filter((t) => t !== s && isLength(t, units)) : [];
    return offers.length ? `${offers.join(' or ')} for one size, or ` : '';
}
/**
 * One or two typed sizes in meters, with null for one that is left out, as in `,10`. A semicolon or an x always separates
 * them, and then a comma is a decimal mark. Otherwise the comma separates, unless that is ambiguous to the user (`comma`).
 */
function parsePair(text, units = doc.units, comma = decimalComma()) {
    const s = plain(text),
        like = PAIR_LIKE[units],
        marked = /[;x]/.test(s);
    if (comma && COMMA_ALONE.test(s))
        throw new Refusal(
            `${quoted(s)} has two meanings. Type ${s.replace(',', ';')} for two sizes, or ${pointed(s.replaceAll('.', ''))} for one.`,
        );
    const parts = s.split(marked ? /[;x]/ : ',').map((t) => t.trim());
    if (parts.length > 2) throw new Refusal(`${quoted(s)} has more than two sizes. Type, for example, ${like}.`);
    if (!parts.some(Boolean)) throw new Refusal(`${quoted(s)} holds no size. Type, for example, ${like}.`);
    const sizes = parts.map((t) => (t ? readLength(t, units, like) : null));
    if (sizes.length === 2 && sizes[0] && sizes[1] && sizes[0].bare !== sizes[1].bare)
        throw new Refusal(
            `In ${quoted(s)} only one of two sizes has a unit. Type ${marked ? '' : asOneSize(s, units)}${like} for two.`,
        );
    const small = sizes.findIndex((z) => z && z.meters < SMALLEST);
    if (small >= 0) throw tooSmall(parts[small], like);
    return sizes.map((z) => z && z.meters);
}
/** A typed number that has no unit, such as an angle in degrees: `what` and an example name it in a refusal. */
function parseNumber(text, what, like) {
    const s = plain(text),
        m = s.length <= 64 && s.match(/^([-+]?)\s*(\d+(?:\.\d*|,\d+)?|[.,]\d+)$/);
    if (!m) throw new Refusal(`${quoted(s)} cannot be read as ${what}. Type, for example, ${like}.`);
    if (ungrouped(s) !== s) throw twoMeanings(s);
    return (m[1] === '-' ? -1 : 1) * parseFloat(pointed(m[2]));
}

function formatLength(meters, units = doc.units) {
    if (!Number.isFinite(meters)) return '—';
    // what rounds to zero has no sign
    if (units === 'm') return `${(+meters.toFixed(3) || 0).toFixed(3)} m`;
    if (units === 'mm') return `${+(meters * 1000).toFixed(1) || 0} mm`;
    let n = Math.round((Math.abs(meters) / IN) * 16);
    const neg = meters < 0 && n ? '-' : '';
    const feet = Math.floor(n / 192);
    n -= feet * 192;
    const inch = Math.floor(n / 16);
    let num = n - inch * 16,
        den = 16;
    while (num && num % 2 === 0) {
        num /= 2;
        den /= 2;
    }
    const fr = num ? `${num}/${den}` : '';
    const inPart = inch || fr ? `${inch ? inch : ''}${inch && fr ? ' ' : ''}${fr}"` : '';
    if (!feet) return neg + (inPart || '0"');
    return `${neg}${feet}'${inPart ? ' ' + inPart : ''}`;
}
const formatArea = (m2) => (doc.units === 'ftin' ? `${(m2 / FT / FT).toFixed(2)} ft²` : `${m2.toFixed(3)} m²`);
const formatVolume = (m3) => (doc.units === 'ftin' ? `${(m3 / FT ** 3).toFixed(2)} ft³` : `${m3.toFixed(3)} m³`);

/* ───────────────────────────── 3. Document ───────────────────────────── */

/** The kernel of this page, by way of its adapter. Every document shares it. */
const adapter = createKernel({ kernel: K, release: KERNEL_RELEASE });

/**
 * A definition of the document: its geometry, which the adapter holds under the definition's id, with the face colors that
 * the kernel does not keep. The root and every group definition is one. Each document has a geometry of its own, because
 * one that was saved and is opened again brings the ids of the open one.
 */
class Part {
    constructor(
        /** @type {import('./core/kernel/index.ts').Geometry} */ geometry,
        /** @type {string} */ id,
        colors = new Map(),
    ) {
        this.geometry = geometry;
        this.id = id;
        this.colors = colors;
        this.geo = null;
    }
    /** The kernel's model. Only for verbs and queries that the adapter does not have yet (D003-7, D003-8). */
    get model() {
        return this.geometry.modelOf(this.id);
    }
    get q() {
        return this.geometry.query(this.id);
    }
}
/** The model of a part, copied to be a definition of its own. */
const copyOf = ({ geometry, model }) => geometry.copyOf(model);
/** A document with nothing in it. */
function emptyDocument() {
    const geometry = adapter.geometry();
    geometry.create('root');
    return { root: new Part(geometry, 'root'), defs: /** @type {Map<string, Def>} */ (new Map()), insts: [] };
}
/** The part of a new definition, from a model that is none yet. */
function partFrom(
    /** @type {import('./core/kernel/index.ts').Geometry} */ geometry,
    /** @type {string} */ id,
    /** @type {K.Model} */ model,
    colors = new Map(),
) {
    geometry.adopt(id, model);
    return new Part(geometry, id, colors);
}

/** @typedef {{ id: string, name: string, part: Part }} Def */
/**
 * The document: a root part, group definitions, and instances that place a definition by a matrix.
 * `units` is the unit setting, which is saved with it: 'ftin', 'm' or 'mm'.
 * New and Open put another model in its place: `id` counts the models up in the order they came, and `by` says
 * what brought this one: 'new', 'open', 'restore' when the user took it from the browser's storage in the notice bar, or
 * null for the model of the start. Neither is saved with the model.
 */
const doc = { id: 0, by: null, units: 'ftin', ...emptyDocument() };
let modelCount = 0;

const defOf = (inst) => doc.defs.get(inst.defId);
/** The edit context of a group instance, or of the model itself. */
const contextIn = (inst) =>
    inst ? { part: defOf(inst).part, matrix: inst.matrix, inst } : { part: doc.root, matrix: IDENT, inst: null };
const ctxInv = (c) => new M4().copy(c.matrix).invert();
const toLocal = (c, p) => arr(p.clone().applyMatrix4(ctxInv(c)));
/** The length in the context's frame that a world length along a local direction is. */
function localLength(c, worldLen, localDir) {
    const d = localDir ? new V3(localDir[0], localDir[1], localDir[2]).normalize() : new V3(1, 0, 0);
    const scale = d.applyMatrix4(new M4().copy(c.matrix).setPosition(0, 0, 0)).length() || 1;
    return worldLen / scale;
}
/** Two directions in the plane that a direction is square to, at right angles to each other. */
const across = (n) => {
    const u = n
        .clone()
        .cross(AXES[Math.abs(n.z) < 0.9 ? 2 : 0])
        .normalize();
    return [u, n.clone().cross(u)];
};
/** Whether a matrix scales directions alike and keeps the right angles between them. */
function scalesEvenly(matrix, directions) {
    const to = directions.map((d) => d.clone().applyMatrix4(new M4().copy(matrix).setPosition(0, 0, 0))),
        size = to[0].lengthSq();
    return to.every(
        (a, i) =>
            Math.abs(a.lengthSq() - size) < 1e-6 * size
            && to.slice(0, i).every((b) => Math.abs(a.dot(b)) < 1e-6 * size),
    );
}
/** Whether the context is a group stretched along one axis, with a side grip of Scale: no one factor turns its lengths into those the user sees (BUG-6). */
const isStretched = (c) => !scalesEvenly(c.matrix, AXES);

/**
 * What a save keeps of a model: the kernel's records and their format. The kernel also gives a stamp that is new at
 * every save, the edits since the model was loaded, and the tolerances in force, which Plumbline never sets (D011).
 */
function recordsOf(/** @type {Part} */ part) {
    const { format, formatVersion, mesh } = part.geometry.save(part.id);
    return { format, formatVersion, mesh };
}
/** The document as it is saved, in a file and in the browser: an unchanged document always gives the same text. */
function serializeDoc() {
    const used = new Set(doc.insts.map((i) => i.defId));
    const part = (/** @type {Part} */ p) => ({ mesh: recordsOf(p), colors: [...p.colors] });
    return {
        app: 'plumbline',
        version: 1,
        units: doc.units,
        ...(BUILD && { generator: BUILD }), // for a problem report: no reader depends on it
        requires: { kernel: KERNEL_FLOOR }, // an older kernel would drop records without a word, so the reader obeys this
        root: part(doc.root),
        defs: [...doc.defs.values()]
            .filter((d) => used.has(d.id))
            .map((d) => ({ id: d.id, name: d.name, ...part(d.part) })),
        insts: doc.insts.map((i) => ({ id: i.id, defId: i.defId, matrix: Array.from(i.matrix.elements) })),
    };
}

const parts = () => [doc.root, ...[...doc.defs.values()].map((d) => d.part)];

const READER = {
    limits: LIMITS,
    z,
    geometry: { kernel: adapter.stamps().kernel, loadModel: adapter.loadModel, validate: K.validate },
};
/**
 * Read a saved document, a file or its text, into fresh parts: { next, units, notes }, or { refused, code } with the
 * reason in `words`. `runner` tries its geometry first: section 12 reads everything from outside with one (D008).
 */
async function readDoc(source, words = say, runner = null) {
    const r = await read(source, { ...READER, runner });
    if (!r.ok) return { refused: words(r.error), code: r.error.code };
    const { units, root, defs, insts } = r.value.document;
    const geometry = adapter.geometry();
    return {
        units,
        notes: r.notices.filter((n) => n.level !== 'info').map(say),
        next: {
            root: partFrom(geometry, 'root', root.model, root.colors),
            defs: new Map(
                defs.map((d) => [d.id, { id: d.id, name: d.name, part: partFrom(geometry, d.id, d.model, d.colors) }]),
            ),
            insts: insts.map((i) => ({ id: i.id, defId: i.defId, matrix: new M4().fromArray(i.matrix) })),
        },
    };
}

/* ───────────────────────────── 4. One edit queue, transactions, undo ───────────────────────────── */

/** @type {Promise<unknown>} */
let chain = Promise.resolve();
let previewToken = 0;
/**
 * What the core tells, until each edit has a change record (D004). It is the only way from here to the page.
 * `replacing`, with { tx }: New or Open, or a redo of them, is about to put another model in place of this one.
 * `ended`, with what follows: an edit, undo or redo is over, refused or not. Nothing that a listener does changes that.
 * @typedef {object} Ended
 * @property {string} label
 * @property {Tx | null} tx null when there was nothing to undo or redo
 * @property {any} enters the instance that the user is in again: the step that they left it with was taken back
 * @property {boolean} changed the document may differ, also after a refusal: what it took back may not be as it was
 * @property {boolean} drawn the view has to follow
 * @property {boolean} left what the tools worked on is gone, because of an undo, a redo, New or Open
 * @property {boolean} built what is drawn for this document is there, because `fits` of `replaceDocument` saw to it
 * @property {{ faces?: string[], edges?: string[], insts?: any[], instead?: boolean } | null} selects what the edit wants
 * selected, in the group of `tx.at`: with `instead` only in the place of a selection, when there is one
 * @property {string} words what the user is told
 * @property {boolean} error the words are a refusal or a warning
 * @property {import('./base/index.ts').Refusal | null} refusal why it was refused, as data: only when the adapter refused it
 */
const listeners = {
    replacing: /** @type {((e: { tx: Tx }) => void)[]} */ ([]),
    ended: /** @type {((e: Ended) => void)[]} */ ([]),
};
/**
 * The listeners of an event run in the order they came.
 * @template {keyof typeof listeners} Event
 * @param {Event} event
 * @param {(typeof listeners)[Event][number]} listener
 */
function onDocument(event, listener) {
    /** @type {any[]} */ (listeners[event]).push(listener);
}
/** One that throws is reported, and the others still run: a fault in the page costs no edit and no autosave. */
function tell(event, data) {
    for (const listener of listeners[event])
        try {
            listener(data);
        } catch (e) {
            reportError(e);
        }
}
/**
 * Everything that touches a model runs here, one at a time.
 * @template T
 * @param {() => T | Promise<T>} fn
 */
function enqueue(fn) {
    const p = chain.then(fn);
    chain = p.catch((e) => {
        console.error(e);
    });
    return p;
}
/** A preview: only the newest request runs, and never alongside a commit. */
function requestPreview(fn) {
    const token = ++previewToken;
    return enqueue(async () => {
        if (token === previewToken) await fn();
    }).catch(() => {});
}

const UNDO_CAP = 48; // transactions
const history = { undo: [], redo: [] };

/** @type {Tx | null} */
let running = null; // the transaction that runs now
/** The document as the text of a save, or null in the middle of an edit: only what an edit, undo or redo ended with is saved. */
const savedText = () => (running?.begun ? null : JSON.stringify(serializeDoc()));

/**
 * Whether a verb that draws or combines was accepted and did nothing: its result names nothing that it made, took away or
 * changed. No other verb may be asked: a push that only moves corners names nothing either.
 */
const changedNothing = (r) =>
    [r.created, r.removed, r.became].every((named) => Object.values(named).every((ids) => !ids.length));
const REDO_LOST = 'What you had undone can no longer be redone.';

/** One user action: kernel steps and app changes that undo and redo together. `fn` makes them. */
class Tx {
    constructor(label, fn, id) {
        this.label = label;
        this.fn = fn;
        this.steps = [];
        this.notes = [];
        this.id = id; // names the edit for the typed values after it: a correction keeps it, and undo ends it
        this.at = null; // the edit context in which the edit was asked for, as `targetsOf` finds it when its turn comes
        this.value = null; // what `fn` returned
        this.follows = null; // the step that this one adds to, if a typed count made it
        this.isLooseCount = false; // a count that added loose shapes. They cannot be picked out again, so the next count replaces it
        this.selects = null; // what is selected once it is done: { faces, edges, insts, instead }, each of which can be missing
        this.left = false; // it replaced the document
        this.leadsInto = null; // the group that the user left with it, and is in again once it is taken back
        this.warned = false; // what it made is not what the user can expect, and one of its notes says so
        this.begun = false; // it changed something, so the document is between two states until it ends
        this.ran = false; // a kernel verb changed a model, which ends that model's redo even if the change is taken back
        /** @type {[number, number] | null} */
        this.documents = null; // the `id` of the document that it takes away and of the one that it brings, if it does
        this.loadsStored = false; // what it brings is the stored model, so there is nothing to write
    }
    /** Run a kernel verb on a part, as a step of an edit that the adapter names. `verb` says which one, for an edit that has several. */
    async k(
        /** @type {Part} */ part,
        /** @type {import('./core/kernel/index.ts').EditName} */ edit,
        /** @type {(model: K.Model) => Promise<any>} */ run,
        /** @type {string | undefined} */ verb = undefined,
    ) {
        this.begun = true;
        const r = await part.geometry.one(part.id, edit, run, verb);
        if (r.ok === false) throw new Refusal(wordsOf(r.error), r.error);
        this.steps.push({ part });
        this.ran = true;
        for (const { became } of r.value.lineage) this.followColors(part, became.faces);
        return r.value.answer;
    }
    /** The same for a verb that draws `name`. When all of it was there already, it leaves no step, in the kernel either, and says so. */
    async draw(part, edit, name, run) {
        const r = await this.k(part, edit, run);
        if (changedNothing(r)) {
            this.rewind(this.steps.length - 1);
            this.thereAlready(name);
        }
        return r;
    }
    thereAlready(name) {
        this.note(`That ${name.toLowerCase()} is there already, so nothing changed.`);
    }
    /**
     * Do what it is for, and then take away the points that no line reaches (workaround 11): a drawn shape, a push or a move
     * can leave one. Resolves to what `fn` returned.
     */
    async play() {
        this.value = await this.fn(this, this.at);
        for (const part of new Set(this.steps.flatMap((step) => step.part ?? [])))
            await erasePoints(part.q, (ids) => this.k(part, 'erase', (m) => K.erase(m, { entityIds: ids })));
        return this.value;
    }
    /** An app change with its inverse. `made` is the part of a definition that it adds to the document, if it does. */
    app(redo, undo, made = null) {
        redo();
        this.begun = true;
        this.steps.push({ redo, undo, made });
    }
    note(text) {
        if (!this.notes.includes(text)) this.notes.push(text);
    }
    warn(text) {
        this.note(text);
        this.warned = true;
    }
    /** Workaround 7: the colors are kept here, not in the kernel, so carry them along `became.faces`. */
    followColors(part, lines) {
        if (!part.colors.size) return;
        const before = part.colors,
            after = new Map(before);
        for (const b of lines) {
            if (b.kind === 'removed') continue;
            if (!after.has(b.id)) {
                const src = b.from.find((f) => before.has(f));
                if (src) after.set(b.id, before.get(src));
            }
        }
        for (const b of lines) if (b.kind === 'removed') after.delete(b.id);
        if (after.size === before.size && [...after].every(([k, v]) => before.get(k) === v)) return;
        this.app(
            () => {
                part.colors = after;
            },
            () => {
                part.colors = before;
            },
        );
    }
    setColors(part, change) {
        const before = part.colors,
            after = new Map(before);
        change(after);
        this.app(
            () => {
                part.colors = after;
            },
            () => {
                part.colors = before;
            },
        );
    }
    /**
     * Like `followColors`, for the faces that `r` brought in from a model with `colors`, where `there` names the faces before.
     * Such a face keeps its id, or has a line that names it where the part has used that id. A line that names a face of the
     * part as well belongs to `followColors`.
     */
    takeColors(part, there, r, colors) {
        const came = new Map(part.q.faceIds().flatMap((id) => (there.has(id) ? [] : [[id, id]])));
        for (const { face, from, fromOther = from } of r.became.faces)
            if (from.length > fromOther.length) came.delete(face);
            else if (came.has(face)) came.set(face, from[0]);
        this.setColors(part, (map) => {
            for (const [face, was] of came)
                if (colors.has(was)) map.set(face, colors.get(was));
                else map.delete(face);
        });
    }
    /** Take steps back, or make them again, in the order given. False when the kernel could not: then all are as they were. */
    walk(steps, back) {
        for (const [i, s] of steps.entries()) {
            if (!s.part) {
                if (back) s.undo();
                else s.redo();
            } else if (!s.part.geometry[back ? 'undo' : 'redo'](s.part.id).ok) {
                this.walk(steps.slice(0, i).reverse(), !back);
                return false;
            }
        }
        return true;
    }
    undo() {
        return this.walk([...this.steps].reverse(), true);
    }
    redo() {
        return this.walk(this.steps, false);
    }
    /** It was taken back and will not come again, so nothing can name the definitions that it made: let their geometry go. */
    forget() {
        for (const { made } of this.steps) if (made) made.geometry.release(made.id);
    }
    /** Take back the steps after the first `count`, and drop them. */
    rewind(count) {
        if (!this.walk(this.steps.slice(count).reverse(), true))
            throw new Error('the kernel did not take its step back.');
        this.steps.length = count;
    }
    /**
     * After undo, bring this step back, though another transaction was tried since. If that one ran a kernel step,
     * the kernel would redo it in place of this one, so the function runs again. What it makes then has new ids.
     */
    async restore(kernelRedo) {
        if (kernelRedo && this.redo()) return true;
        this.forget();
        this.steps = [];
        forgetRedo();
        try {
            await this.play();
            return true;
        } catch (e) {
            console.error(e);
            if (this.undo()) this.forget();
            else forgetHistory();
            return false;
        }
    }
}

/** Drop what was undone: it can no longer be redone. */
function forgetRedo() {
    for (const t of history.redo) t.forget();
    history.redo.length = 0;
}
/** Drop the oldest transactions, never the newest, until no model's own history can be outrun (workaround 8). */
function trimHistory() {
    const over = () => {
        if (history.undo.length > UNDO_CAP) return true;
        const count = new Map();
        for (const t of history.undo)
            for (const s of t.steps) if (s.part) count.set(s.part, (count.get(s.part) || 0) + 1);
        return [...count].some(([part, n]) => n > part.geometry.undoable(part.id));
    };
    while (history.undo.length > 1 && over()) history.undo.shift();
}
/** The kernel could not take a step back or make it again, so no entry can be trusted. Returns what to tell the user. */
function forgetHistory() {
    history.undo.length = 0;
    forgetRedo();
    return 'The undo list no longer matched the model, so it was cleared. The model stays as you see it.';
}

/** The newest step, if it is one that a typed value is for (`ids`) and was made in the group `inside`, where the value was typed. */
function newestFor(ids, inside) {
    const newest = history.undo.at(-1);
    if (ids.includes(newest?.id) && newest.at.inst === inside) return newest; // no edit came between them, so the group still has the same definition
    throw new Refusal('That value changed nothing: the edit it was for was refused, undone or followed by another.');
}

/**
 * The edit context of the group that an action was asked for in, as it is now that the action runs: others ran since,
 * and can have given the group another definition. Refused when the model is another one (`model` is the `doc.id` from
 * then), or when the group, or a face, an entity or an instance that the action is for, is gone. Its tools found them in
 * what was shown.
 */
function targetsOf(inside, model, { faces, ids, insts }) {
    if (doc.id !== model) throw new Refusal('Another model was opened meanwhile, so that changed nothing.');
    const there = new Set(doc.insts);
    if ([...insts, ...(inside ? [inside] : [])].some((i) => !there.has(i)))
        throw new Refusal('That group no longer exists.');
    const c = contextIn(inside),
        q = c.part.q;
    if (faces.some((id) => q.kindOf(id) !== 'face')) throw new Refusal('That face is no longer there.');
    if (ids.some((id) => !q.kindOf(id))) throw new Refusal('What you chose is no longer there.');
    return c;
}

/**
 * What is made here must open again, so an edit is refused when it leaves a number that the reader would refuse (D008).
 * `had` holds the parts from before the edit: those that it neither made nor changed need no look.
 */
function refuseUnreadable(tx, had) {
    const changed = new Set(tx.steps.map((s) => s.part));
    const defs = parts()
        .filter((p) => changed.has(p) || !had.has(p))
        .map((p) => ({ mesh: recordsOf(p) }));
    const insts = doc.insts.map((i) => ({ id: i.id, defId: i.defId, matrix: i.matrix.elements }));
    const found = recordProblem({ defs, insts }, LIMITS);
    if (found)
        throw new Refusal(
            found.limit === 'magnitude'
                ? `That reaches more than ${(LIMITS.magnitude / 1000).toLocaleString('en-US')} km from the origin. A model that large could not be opened again.`
                : 'The result could not be opened again after it was saved.',
        );
    const placed = ruleProblem({
        root: { colors: [] },
        defs: [...doc.defs.keys()].map((id) => ({ id, colors: [] })),
        insts,
    });
    if (placed)
        throw new Refusal('That would leave a group without a usable size or place. It could not be opened again.');
}

/**
 * Run one user action as a transaction on the queue. Resolves to what `fn` returns,
 * or to null when a step was refused (the steps before it are undone and the message shown).
 *
 * The action is for what was there when it was asked for, and others can run before it. So it names its targets, and is
 * refused when one is gone: the group `inside` which it works, or null for the model itself, `faces` and other entities,
 * `ids`, of that group, and `insts`. `fn(tx, c)` gets the edit context of the group as `c`.
 *
 * A typed value names the edit it is for by its `id`. With `replaces`, this transaction takes the place of that edit
 * and its id, and the edit returns if this one is refused. With `follows`, a list of ids, it adds a step to one of those
 * edits, which `fn` finds in `tx.follows`. Both need that edit to be the newest step, made in the same group. Only the
 * queue can tell: at the key press that edit may still wait there, and others behind it.
 *
 * `whole`: the action puts another document in place, which came through the reader or is empty. It has no target.
 * `when`: for an action that the user did not ask for. It is asked when the turn comes, and after a no nothing happens or is said.
 */
function transact(
    label,
    inside,
    fn,
    {
        id = newId('t'),
        replaces = null,
        follows = null,
        whole = false,
        faces = [],
        ids = [],
        insts = [],
        when = /** @returns {boolean} */ () => true,
    } = {},
) {
    previewToken++;
    const model = doc.id;
    return enqueue(async () => {
        if (!when()) return null;
        const tx = new Tx(label, fn, replaces ?? id);
        let held = history.undo.length,
            replaced = null,
            refusal = null,
            reason = null;
        running = tx;
        try {
            if (follows) tx.follows = newestFor(follows, inside);
            const old = replaces ? newestFor([replaces], inside) : tx.follows;
            if (replaces || old?.isLooseCount) {
                if (!old.undo()) throw new Refusal(forgetHistory());
                replaced = history.undo.pop();
                tx.begun = true;
                if (!replaces) tx.follows = old.follows;
            }
            tx.at = whole ? contextIn(null) : targetsOf(inside, model, { faces, ids, insts });
            const had = new Set(parts()),
                out = await tx.play();
            if (replaces && !tx.steps.length) throw new Refusal('Nothing changed.');
            if (replaced && !tx.steps.length) held--; // a count of one leaves nothing of the count before it
            if (!whole) refuseUnreadable(tx, had);
            if (tx.steps.length) {
                history.undo.push(tx);
                replaced?.forget();
                forgetRedo();
                trimHistory();
            } else if (tx.ran && history.redo.length) {
                forgetRedo();
                tx.note(REDO_LOST);
            } // as after a refusal, below
            return out === undefined ? true : out;
        } catch (e) {
            if (!(e instanceof Refusal)) console.error(e);
            refusal = [e instanceof Refusal ? e.message : `Something went wrong: ${e.message}`];
            if (e instanceof Refusal) reason = e.error;
            const redoable = history.redo.length;
            if (!tx.undo()) {
                refusal.push(forgetHistory());
                replaced?.forget(); // it was taken back before, and no list holds it
            } else {
                tx.forget();
                if (tx.ran) forgetRedo(); // the kernel would redo a step of this one
                if (replaced && (await replaced.restore(!tx.ran))) history.undo.push(replaced);
                else if (replaced) refusal.push('The step it was to replace could not be made again.');
                if (history.redo.length < redoable) refusal.push(REDO_LOST);
            }
            return null;
        } finally {
            running = null;
            const words = refusal ?? [...tx.notes],
                left = history.undo.length;
            if (left && left < held)
                words.push(`The undo list was shortened: it goes back ${left} step${left > 1 ? 's' : ''} now.`);
            tell('ended', {
                label,
                tx,
                enters: null,
                changed: !!(tx.steps.length || replaced),
                drawn: true,
                left: tx.left,
                built: whole,
                selects: refusal ? null : tx.selects,
                words: words.join(' '),
                error: !!refusal || tx.warned,
                refusal: reason,
            });
        }
    });
}

/** Tells that an undo or a redo is over: of `tx`, or of nothing. `lost` is what to say when the kernel could not do it. */
function tellWalked(/** @type {'Undo' | 'Redo'} */ way, /** @type {Tx | null} */ tx, lost = null) {
    tell('ended', {
        label: tx ? `${way} ${tx.label}` : way,
        tx,
        enters: (way === 'Undo' && !lost && tx?.leadsInto) || null,
        changed: !!tx,
        drawn: !!tx,
        left: !!tx,
        built: false,
        selects: null,
        words: tx ? (lost ?? `${way}: ${tx.label}`) : `Nothing to ${way.toLowerCase()}.`,
        error: !!lost,
        refusal: null,
    });
}
function undoAction() {
    previewToken++;
    return enqueue(() => {
        const tx = history.undo.pop();
        if (!tx) {
            tellWalked('Undo', null);
            return false;
        }
        const done = tx.undo(),
            lost = done ? null : forgetHistory();
        tx.id = newId('t'); // redo brings the step back, but not for the values typed after it
        if (done) history.redo.push(tx);
        tellWalked('Undo', tx, lost);
        return done;
    });
}
function redoAction() {
    previewToken++;
    return enqueue(() => {
        const tx = history.redo.pop();
        if (!tx) {
            tellWalked('Redo', null);
            return false;
        }
        const done = tx.redo(),
            lost = done ? null : forgetHistory();
        if (done) history.undo.push(tx);
        else tx.forget(); // no list holds it any more
        tellWalked('Redo', tx, lost);
        return done;
    });
}

/* ───────────────────────────── 5. Operations ───────────────────────────── */

function addInstance(tx, defId, matrix) {
    const inst = { id: newId('i'), defId, matrix: matrix.clone() };
    tx.app(
        () => {
            doc.insts.push(inst);
        },
        () => {
            doc.insts.splice(doc.insts.indexOf(inst), 1);
        },
    );
    return inst;
}
function removeInstance(tx, inst) {
    const at = doc.insts.indexOf(inst);
    if (at < 0) return;
    tx.app(
        () => {
            doc.insts.splice(doc.insts.indexOf(inst), 1);
        },
        () => {
            doc.insts.splice(Math.min(at, doc.insts.length), 0, inst);
        },
    );
}
function addDef(tx, name, model, colors = new Map()) {
    const id = newId('d'),
        def = { id, name, part: partFrom(doc.root.geometry, id, model, colors) };
    tx.app(
        () => {
            doc.defs.set(def.id, def);
        },
        () => {
            doc.defs.delete(def.id);
        },
        def.part,
    );
    return def;
}
function uniqueName(base) {
    const names = new Set([...doc.defs.values()].map((d) => d.name));
    if (!names.has(base)) return base;
    for (let i = 2; ; i++) {
        const end = ` ${i}`,
            name = shortened(base, LIMITS.nameLength - end.length) + end;
        if (!names.has(name)) return name;
    }
}

const must = (r, what) => {
    if (!r || !r.ok) throw new Refusal(r?.error?.message || `${what} was refused.`);
    return r;
};

/** The shapes of a model. Workaround 11: a file of a version before 0.1.1 can hold points that nobody sees, which are none. */
const shapesOf = (/** @type {Part['q']} */ q) => q.bodies().filter((b) => b.edgeIds.length);
const linesOf = (/** @type {Part['q']} */ q, faceId) => q.face(faceId).edgeIds.map((id) => q.edgeIdOf(id));
/**
 * Some faces and all that their edges lead to, over and over. Those that are not `wanted` are left out and lead nowhere, and no
 * edge among the `ends` leads on.
 */
function facesFrom(/** @type {Part['q']} */ q, faceIds, wanted = (_id) => true, ends = new Map()) {
    const found = new Set(faceIds);
    for (const id of found)
        for (const e of linesOf(q, id))
            if (!ends.has(e)) for (const f of q.edge(e).faceIds) if (wanted(f)) found.add(f);
    return [...found];
}
/**
 * Whether a line hangs into an opening of a face: then the outline goes along it and comes back, so it passes its two ends
 * more often than there are lines between them. An arc and a line can join the same two ends.
 */
function hangsIn(/** @type {Part['q']} */ q, faceId, edgeId) {
    const { outline, holes } = q.face(faceId),
        { start, end } = q.edge(edgeId),
        isSame = (a, b) => (a === start && b === end) || (a === end && b === start),
        passes = [outline, ...holes].flatMap((ring) => ring.filter((v, i) => isSame(v, ring.at(i - 1)))),
        lines = linesOf(q, faceId).filter((id) => isSame(q.edge(id).start, q.edge(id).end));
    return passes.length > lines.length;
}
/** Take each face out of `left` that has an edge with no second face, again and again, beginning at some edges. */
function takeOpen(/** @type {Part['q']} */ q, left, facesOn, edgeIds) {
    const edges = [...edgeIds];
    for (let id = edges.pop(); id; id = edges.pop()) {
        const [face, second] = facesOn(id);
        if (!face || second || hangsIn(q, face, id)) continue;
        left.delete(face);
        edges.push(...linesOf(q, face));
    }
}
/** The patches of some faces, which hang together over the edges whose faces are in `beside`: each face with its patch. */
function patchesOf(faceIds, beside) {
    const next = new Map([...faceIds].map((id) => [id, []])),
        patchOf = new Map();
    for (const faces of beside) for (const f of faces) next.get(f).push(...faces);
    for (const first of faceIds) {
        const patch = new Set(patchOf.has(first) ? [] : [first]);
        for (const f of patch) {
            patchOf.set(f, patch);
            for (const g of next.get(f)) patch.add(g);
        }
    }
    return patchOf;
}
/** How a face goes on from a point on one of its edges: its normal there, and the way into it, square to the edge. */
function leaves(/** @type {Part['q']} */ q, faceId, /** @type {THREE.Vector3} */ point, along, step) {
    const normal = vec(q.tangentPlane(faceId, arr(point)).normal),
        into = normal.clone().cross(along);
    if (q.classifyPointOnFace(faceId, arr(point.clone().addScaledVector(into, step))) !== 'inside') into.negate();
    return { normal, into };
}
/**
 * Whether there is nothing but air on both sides of a face, at an edge that it shares with others. The next face on each side
 * tells it with its front, which looks out of its solid.
 */
function isInAir(/** @type {Part['q']} */ q, faceId, edgeId, others) {
    const at = (t) => vec(q.edgePointAt(edgeId, t)),
        along = at(0.501).sub(at(0.499)).normalize(),
        own = (id) => leaves(q, id, at(0.5), along, q.edgeLength(edgeId) * 1e-3),
        { into } = own(faceId),
        side = along.clone().cross(into),
        around = others
            .map((id) => {
                const face = own(id),
                    turn = Math.atan2(face.into.dot(side), face.into.dot(into));
                return {
                    turn: turn < 0 ? turn + 2 * Math.PI : turn,
                    back: along.clone().cross(face.into).dot(face.normal),
                };
            })
            .sort((a, b) => a.turn - b.turn);
    return around[0].back < 0 && around.at(-1).back > 0;
}
/** The patches that an edge has an odd number of times, each with one of its faces there. */
function oddAt(faces, patchOf) {
    const odd = new Map();
    for (const f of faces) {
        const patch = patchOf.get(f);
        if (!odd.delete(patch)) odd.set(patch, f);
    }
    return [...odd];
}
/** Whether a patch of faces is flat and has nothing but air on both sides. `edges` names those that it shares, each with its face. */
function isFlatInAir(/** @type {Part['q']} */ q, patch, edges, facesOn) {
    const [first, ...others] = patch,
        face = q.face(first),
        beside = (f, id) => facesOn(id).filter((g) => g !== f);
    return (
        face.flat
        && others.every((f) => inPlaneOf(q, face, f))
        && edges.every(([f, id]) => isInAir(q, f, id, beside(f, id)))
    );
}
/**
 * The faces of the sheets that fill an opening of a solid, such as the floor inside walls. Each of their edges has two
 * faces or more, so the kernel calls the whole body closed. Edges that more than two faces share divide the faces into patches.
 * The outside of a solid comes to such an edge and goes on from it, so it meets the edge an even number of times, and a
 * sheet that ends there is the only patch with an odd number. Several are odd where two solids share a face, and under a roof,
 * which parts the inner walls from the outer ones. There a sheet is a flat patch with air on both sides.
 */
function sheetsIn(/** @type {Part['q']} */ q, left, facesOn, edgeIds) {
    const shared = edgeIds.filter((id) => facesOn(id).length > 2);
    if (!shared.length) return [];
    const patchOf = patchesOf(
            left,
            edgeIds.map(facesOn).filter((faces) => faces.length === 2),
        ),
        sheets = new Set(),
        unsure = new Map();
    for (const id of shared) {
        const odd = oddAt(facesOn(id), patchOf);
        if (odd.length === 1) sheets.add(odd[0][0]);
        else for (const [patch, f] of odd) unsure.set(patch, [...(unsure.get(patch) ?? []), [f, id]]);
    }
    if (!sheets.size) for (const [patch, edges] of unsure) if (isFlatInAir(q, patch, edges, facesOn)) sheets.add(patch);
    return [...sheets].flatMap((patch) => [...patch]);
}
/**
 * The faces of the closed part of a body: what is left once each face is taken away that has an edge with no second face,
 * and each sheet that only fills an opening, again and again. The kernel calls a whole body open for one flat piece or one line
 * on it, but measures its closed part alone. A line that hangs into an opening has the same face on both sides, and opens nothing.
 */
function closedFaces(/** @type {Part['q']} */ q, body) {
    const left = new Set(body.faceIds),
        faces = new Map(body.edgeIds.map((id) => [id, q.edge(id).faceIds])),
        facesOn = (id) => faces.get(id).filter((f) => left.has(f));
    if (!body.closed) takeOpen(q, left, facesOn, body.edgeIds);
    for (let sheets = [null]; sheets.length; ) {
        sheets = sheetsIn(q, left, facesOn, body.edgeIds);
        for (const f of sheets) left.delete(f);
        takeOpen(
            q,
            left,
            facesOn,
            sheets.flatMap((f) => linesOf(q, f)),
        );
    }
    return left;
}
/** Whether a body is closed and holds nothing but solids: no flat piece, no sheet and no line beside them. */
const isAllSolid = (/** @type {Part['q']} */ q, body) =>
    body.closed && closedFaces(q, body).size === body.faceIds.length;
/**
 * Some closed shells as solids. A shell that faces inward is a hollow, such as a room with a floor and a ceiling, so its faces
 * belong to the smallest solid around it.
 */
function withHollows(/** @type {Part['q']} */ q, shells) {
    const all = shells.map((faces) => ({ faces, volume: q.massProperties({ faceIds: faces })?.volume ?? 0 })),
        solids = all.filter((s) => s.volume >= 0).sort((a, b) => a.volume - b.volume);
    for (const hollow of all.filter((s) => s.volume < 0)) {
        // a hollow can touch the outside of its solid, so one point may not tell
        const points = q.face(hollow.faces[0]).edgeIds.map((id) => q.edgePointAt(q.edgeIdOf(id), 0.5)),
            around = solids.find(({ faces }) => points.some((p) => q.classifyPointInBody(p, faces) === 'in'));
        if (around) around.faces = [...around.faces, ...hollow.faces];
        else solids.push(hollow);
    }
    return solids.map((s) => s.faces);
}
/** The solids of a model, each as its faces. Flat pieces and lines that hang on a solid are not in it (ADR-0050). */
function solidsOf(/** @type {Part['q']} */ q) {
    const solids = [];
    for (const body of q.bodies()) {
        const left = closedFaces(q, body),
            all = body.closed && left.size === body.faceIds.length;
        for (const id of left) {
            const solid = all ? body.faceIds : facesFrom(q, [id], (f) => left.has(f));
            for (const f of solid) left.delete(f);
            solids.push(solid);
        }
    }
    return solids.length > 1 ? withHollows(q, solids) : solids;
}
/** How many of some bodies have no closed part. */
const openOnes = (/** @type {Part['q']} */ q, bodies) => bodies.filter((b) => !closedFaces(q, b).size).length;
/**
 * Workaround 11: erase the points that no line reaches, with one call of `erase`. The kernel leaves one where an erased line went
 * through an erased face, and where a push or a move takes in a corner of an open shape. Nobody sees it, but it counts as a shape
 * that is not closed.
 */
async function erasePoints(/** @type {Part['q']} */ q, erase) {
    const ids = q.bodies().flatMap((b) => (b.edgeIds.length ? [] : b.vertexIds));
    if (ids.length) await erase(ids);
}

/** Where an edge lies: its two ends, or the middle of a curved one. */
function placeOf(/** @type {Part['q']} */ q, edgeId) {
    const { start, end, curve } = q.edge(edgeId);
    return curve === 'line' ? [vec(q.position(start)), vec(q.position(end))] : [vec(q.edgePointAt(edgeId, 0.5))];
}
/** Whether an edge in the place `here` is made of nothing but some of those in `places`: the kernel can join straight ones. */
function isMadeOf(/** @type {THREE.Vector3[]} */ [a, b], /** @type {THREE.Vector3[][]} */ places) {
    if (!b) return places.some((p) => p.length === 1 && p[0].distanceTo(a) < 1e-6);
    const length = a.distanceTo(b),
        isOn = (p) => p.distanceTo(a) + p.distanceTo(b) < length + 1e-9,
        parts = places
            .filter((p) => p.length === 2 && p.every(isOn))
            .map((p) => p.map((end) => end.distanceTo(a)).sort((x, y) => x - y))
            .sort((x, y) => x[0] - y[0]);
    let reached = 0; // not the sum of the parts, because two of them can lie on each other
    for (const [from, to] of parts) if (from < reached + 1e-6) reached = Math.max(reached, to);
    return reached > length - 1e-6;
}
/** The direction in which a straight edge leaves one of its ends, or null. */
function wayFrom(/** @type {Part['q']} */ q, edgeId, corner) {
    const { curve, start, end } = q.edge(edgeId);
    return curve === 'line'
        ? vec(q.position(start === corner ? end : start))
              .sub(vec(q.position(corner)))
              .normalize()
        : null;
}
/** Whether two edges that meet at a corner are one straight line through it. */
function goesOn(/** @type {Part['q']} */ q, edgeId, otherId, corner) {
    const [a, b] = [edgeId, otherId].map((id) => wayFrom(q, id, corner));
    return !!a && !!b && a.add(b).length() < 1e-3;
}
/** Whether an edge only divides a plane: when it goes, the kernel makes one face of the two beside it. */
function divides(/** @type {Part['q']} */ q, edgeId) {
    const [f, g, ...more] = q.edge(edgeId).faceIds.map((id) => q.face(id));
    const isFlat = (face) => face.flat && !!face.normal; // where two circles touch, a flat face can have no normal
    return !!g && !more.length && isFlat(f) && isFlat(g) && vec(f.normal).cross(vec(g.normal)).length() < 1e-6;
}

/** Whether an edge is only a piece of a side of the faces with the edges `sides`: past an end it goes straight on in one that stays. */
function isPiece(/** @type {Part['q']} */ q, edgeId, sides, named) {
    const leadsOn = (id, corner) =>
        q.vertex(corner).edgeIds.some((next) => {
            if (next === id || !sides.has(next) || !goesOn(q, id, next, corner)) return false;
            const { start, end } = q.edge(next);
            return !named.has(next) || leadsOn(next, start === corner ? end : start);
        });
    const { start, end } = q.edge(edgeId);
    return leadsOn(edgeId, start) || leadsOn(edgeId, end);
}

/** The faces that become one when the edges `free` go, from one of these edges on. */
function facesAcross(/** @type {Part['q']} */ q, edgeId, free) {
    const faces = new Set(q.edge(edgeId).faceIds);
    for (const id of faces)
        for (const e of linesOf(q, id).filter((line) => free.has(line)))
            for (const beside of q.edge(e).faceIds) faces.add(beside);
    return [...faces];
}

/** How far faces reach: the diagonal of the box around their lines. Not their area, which a large window takes from its wall. */
function reachOf(/** @type {Part['q']} */ q, faceIds) {
    const along = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => i / 8), // a circle is one line, so its ends alone say nothing
        points = faceIds.flatMap((id) => linesOf(q, id)).flatMap((id) => along.map((t) => q.edgePointAt(id, t)));
    return new THREE.Box3().setFromPoints(points.map(vec)).getSize(new V3()).length();
}

/**
 * Those of the planes with a face around the shapes that are taken back: each of their bounds, the named edges around
 * the plane, has to be in the outline of a shape, and has to stay. It stays where a face of another plane stays, which
 * would go along with it, or where it is only a piece of a longer side. Two planes can need each other at a bound that
 * they share. So at first all count as taken back, and those that fail are dropped until none does.
 */
function takenBack(/** @type {Part['q']} */ q, planes, named, outlines) {
    const taken = new Set(planes.filter((plane) => plane.hasAround)),
        stays = (id) => !named.has(id) || [...taken].some((plane) => plane.faces.includes(id)),
        isHeld = (id, { faces }) => q.edge(id).faceIds.some((face) => !faces.includes(face) && stays(face)),
        fails = (plane) =>
            plane.bounds.some((id) => !outlines.has(id) || !(isHeld(id, plane) || isPiece(q, id, plane.sides, named)));
    for (let failed = [...taken].filter(fails); failed.length; failed = [...taken].filter(fails))
        for (const plane of failed) taken.delete(plane);
    return taken;
}

/**
 * What to erase where someone deletes `ids`. A shape that was drawn on a face, and is deleted with its whole outline, is
 * taken back: only the edges go that divide it from the face around it, and this face is whole again. What the outline
 * shares with a side of that face stays, as a part of this side. A door is no face around the wall in which it is: where
 * the wall itself is deleted, which reaches as far as the whole plane and has most of its sides, all goes. A cross from
 * side to side is a shape.
 * In any case a face that an edge to erase divides from one that stays is not named to the kernel, because the one face
 * that it makes of the two can have the id of either. So `merged` lists these faces, and the one whose color counts: the
 * largest, because a window that loses one line opens into the wall, and not the wall into the window.
 */
function toErase(/** @type {Part['q']} */ q, ids) {
    const named = new Set(ids.map((id) => q.edgeIdOf(id) ?? id)),
        edges = [...named].filter((id) => q.kindOf(id) === 'edge'),
        free = new Set(edges.filter((id) => q.edge(id).wire || divides(q, id))),
        beside = new Set(edges.flatMap((id) => q.edge(id).faceIds)),
        shapes = new Set([...beside].filter((id) => linesOf(q, id).every((e) => named.has(e)))),
        outlines = new Set([...shapes].flatMap((id) => linesOf(q, id))),
        found = new Set(),
        merged = [];
    for (const edgeId of free) {
        if (q.edge(edgeId).faceIds.some((id) => found.has(id))) continue;
        const faces = facesAcross(q, edgeId, free);
        for (const id of faces) found.add(id);
        if (faces.every((id) => named.has(id))) continue;
        const sides = new Set(faces.flatMap((id) => linesOf(q, id)).filter((id) => !free.has(id))),
            reach = new Map(faces.map((id) => [id, reachOf(q, [id])])),
            others = faces.filter((id) => !shapes.has(id)).sort((a, b) => reach.get(b) - reach.get(a)),
            whole = reachOf(q, faces) - 1e-6,
            lengthOf = (ids) => ids.reduce((sum, id) => sum + q.edgeLength(id), 0),
            most = lengthOf([...sides]) / 2 + 1e-6,
            isPlane = (id) => reach.get(id) > whole && lengthOf(linesOf(q, id).filter((e) => sides.has(e))) > most;
        merged.push({
            faces,
            sides,
            bounds: [...sides].filter((id) => named.has(id)),
            around: others[0],
            hasAround: others.some((id) => !named.has(id)) && (reach.get(others[0]) > whole || !faces.some(isPlane)),
        });
    }
    const taken = takenBack(q, merged, named, outlines),
        stays = new Set(merged.flatMap((plane) => [...plane.faces, ...(taken.has(plane) ? plane.bounds : [])]));
    return { ids: [...named].filter((id) => !stays.has(id)), merged };
}

/**
 * Erase faces and edges with calls of `erase`, which throws a refusal. Workaround 12: one call for all can leave a named
 * edge behind, or take along one that nobody named. Two edges in line become one as soon as nothing else ends where they
 * meet. So an edge waits until those are gone that go straight on in the only edge that stays there. The one edge can have
 * the id of either or a new one, and an edge of more than two faces can change its id when one of them goes. So after each
 * call the edges are known again by where they lie, and first those that stay, because two can lie on each other.
 * Curved edges go after the straight ones, because the face around a circle can go along when a part of it goes first.
 * A shape of which nothing stays goes by its faces first: with their edges in the same call, one line between three faces
 * makes this call slow in the whole model.
 * Workaround 18: where lines go, the kernel looks for faces in their whole plane, and fills a hole of another shape there. Such
 * a face is made from no other one, and goes again.
 */
async function eraseWhole(/** @type {Part['q']} */ q, ids, erase) {
    const named = new Set(ids.map((id) => q.edgeIdOf(id) ?? id)),
        edges = [...named].filter((id) => q.kindOf(id) === 'edge'),
        places = edges.map((id) => placeOf(q, id)),
        others = new Map(
            edges.length ? q.edgeIds().flatMap((id) => (named.has(id) ? [] : [[id, placeOf(q, id)]])) : [],
        );
    const take = async (them) => {
        const { became } = await erase(them),
            filled = became.faces.flatMap(({ face, kind, from }) => (kind === 'made' && !from.length ? [face] : []));
        if (filled.length) await erase(filled);
        if (!edges.length) return;
        const gone = [...others].filter(([id]) => !q.kindOf(id));
        for (const [id] of gone) others.delete(id);
        for (const id of q.edgeIds().filter((id) => !named.has(id) && !others.has(id))) {
            const place = placeOf(q, id),
                stays = gone.findIndex(([, was]) => isMadeOf(place, [was]));
            if (stays < 0 && isMadeOf(place, places)) named.add(id);
            else others.set(id, place);
            if (stays >= 0) gone.splice(stays, 1);
        }
    };
    const waits = (id) =>
        [q.edge(id).start, q.edge(id).end].some((corner) => {
            const there = q.vertex(corner).edgeIds,
                [stays, ...more] = there.filter((other) => !named.has(other));
            return (
                !!stays
                && !more.length
                && there.some((other) => other !== id && other !== stays && goesOn(q, other, stays, corner))
            );
        });
    const left = () => [...named].filter((id) => q.kindOf(id)),
        whole = q.bodies().filter((b) => b.faceIds.length && [...b.faceIds, ...b.edgeIds].every((id) => named.has(id)));
    if (whole.length) await take(whole.flatMap((b) => b.faceIds));
    for (let now = left(), last = Infinity; now.length && now.length < last; now = left()) {
        last = now.length;
        const next = now.filter((id) => q.kindOf(id) === 'face' || !waits(id)),
            straight = next.filter((id) => (q.edge(id)?.curve ?? 'line') === 'line'),
            them = [straight, next, now].find((some) => some.length),
            first = them.filter((id) => q.kindOf(id) === 'face');
        try {
            await take(them);
        } catch (e) {
            // the kernel refuses some faces with their lines in one call, and takes the same faces alone
            if (!(e instanceof Refusal) || !first.length || first.length === them.length) throw e;
            await take(first);
        }
    }
    await erasePoints(q, erase);
}

/** Workaround 6: `extract` keeps a corner where a line ended that stays behind, so clone and erase everything else. */
async function isolate(model, faceIds, edgeIds = []) {
    const q = K.query(model);
    const keepF = new Set(faceIds);
    const keepE = new Set(edgeIds.map((e) => q.edgeIdOf(e)).filter(Boolean));
    for (const f of keepF) for (const e of q.face(f)?.edgeIds || []) keepE.add(q.edgeIdOf(e));
    await eraseWhole(
        q,
        [...q.faceIds().filter((f) => !keepF.has(f)), ...q.edgeIds().filter((e) => !keepE.has(e))],
        async (ids) => must(await K.erase(model, { entityIds: ids }), 'Erase'),
    );
    return model;
}

/**
 * Make a group definition from faces and edges of the context, and take them out of it. Taken out of a group, they leave
 * each of its copies, so each gets the new group in its place.
 * @param {{ part: Part, matrix: THREE.Matrix4, inst: any }} c
 */
async function groupFrom(tx, c, faceIds, edgeIds, name) {
    const clone = await isolate(copyOf(c.part), faceIds, edgeIds);
    const colors = new Map([...c.part.colors].filter(([f]) => faceIds.includes(f)));
    const def = addDef(tx, uniqueName(name), clone, colors);
    const inst = addInstance(tx, def.id, c.matrix);
    for (const copy of doc.insts.filter((i) => c.inst && i !== c.inst && i.defId === c.inst.defId))
        addInstance(tx, def.id, copy.matrix);
    await eraseLoose(tx, c.part, faceIds, edgeIds);
    return inst;
}

/**
 * Erase faces, and with them whichever of their edges (and the named edges) no other face has.
 * @param {Part} part
 */
async function eraseLoose(tx, part, faceIds, edgeIds) {
    const q = part.q,
        gone = new Set(faceIds.filter((f) => q.kindOf(f) === 'face'));
    const edges = new Set(
        [...edgeIds, ...[...gone].flatMap((f) => q.face(f).edgeIds)].map((e) => q.edgeIdOf(e)).filter(Boolean),
    );
    await eraseWhole(q, [...gone, ...[...edges].filter((e) => q.edge(e)?.faceIds.every((f) => gone.has(f)))], (ids) =>
        tx.k(part, 'erase', (m) => K.erase(m, { entityIds: ids })),
    );
}

/**
 * Apply a matrix to a whole detached model.
 * Workaround 10: `move` takes only turns and shifts, so any other matrix goes through transformEntities.
 */
async function bake(model, matrix) {
    const e = matrix.elements;
    if (e.every((v, i) => Math.abs(v - IDENT.elements[i]) < 1e-12)) return model;
    const x = new V3(e[0], e[1], e[2]),
        y = new V3(e[4], e[5], e[6]),
        z = new V3(e[8], e[9], e[10]);
    const rigid =
        [x, y, z].every((a) => Math.abs(a.length() - 1) < 1e-9)
        && Math.abs(x.dot(y)) < 1e-9
        && Math.abs(y.dot(z)) < 1e-9
        && Math.abs(x.dot(z)) < 1e-9
        && matrix.determinant() > 0;
    if (rigid) {
        must(await K.move(model, { matrix: kmat(matrix) }), 'Move');
        return model;
    }
    const q = K.query(model);
    const ids = [...q.faceIds(), ...q.edgeIds().filter((id) => q.edge(id)?.wire)];
    if (ids.length)
        must(
            await K.transformEntities(
                model,
                { entityIds: ids, matrix: kmat(matrix) },
                { bend: 'fold', imprint: false },
            ),
            'Transform',
        );
    return model;
}

/** What an outline that was drawn in a model of its own goes around: the faces in its plane, and all lines in it. Null when there is no such face. */
function aroundWhat(/** @type {ReturnType<typeof K.query>} */ drawnQ, /** @type {Part['q']} */ q) {
    const [id] = drawnQ.faceIds(),
        normal = vec(drawnQ.face(id).normal),
        corners = drawnQ.face(id).outline.map((v) => vec(drawnQ.position(v))),
        isInside = (/** @type {THREE.Vector3} */ p) => drawnQ.classifyPointOnFace(id, arr(p)) === 'inside',
        isLevel = (id) =>
            [0, 0.3, 0.6, 1].every((t) => Math.abs(vec(q.edgePointAt(id, t)).sub(corners[0]).dot(normal)) < 1e-6),
        lines = q.edgeIds().filter(isLevel),
        level = new Set(lines),
        isIn = (faceId) => {
            const around = linesOf(q, faceId);
            return (
                q.face(faceId).flat
                && around.every((id) => level.has(id))
                && around.some((id) => isInside(vec(q.edgePointAt(id, 0.5))))
            );
        },
        faces = q.faceIds().filter(isIn);
    return faces.length ? { corners, normal, isInside, faces, lines } : null;
}
/** Whether two straight lines of one plane meet anywhere but at one end that they share. */
function meet(/** @type {THREE.Vector3[]} */ [a, b], /** @type {THREE.Vector3[]} */ [c, d], normal) {
    const isEnd = (p) => p.distanceTo(a) < 1e-6 || p.distanceTo(b) < 1e-6,
        side = (from, to, p) => to.clone().sub(from).cross(p.clone().sub(from)).dot(normal) / to.distanceTo(from),
        isOn = (p) => !isEnd(p) && Math.abs(a.distanceTo(p) + p.distanceTo(b) - a.distanceTo(b)) < 1e-6;
    if (isOn(c) || isOn(d) || (isEnd(c) && isEnd(d))) return true;
    return !isEnd(c) && !isEnd(d) && side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}
/** Some lines, in one list for each shape that they make. */
function byShape(/** @type {Part['q']} */ q, edgeIds) {
    const shapes = [];
    for (const id of edgeIds) {
        const { start, end } = q.edge(id),
            met = shapes.filter(({ corners }) => corners.has(start) || corners.has(end));
        for (const shape of met) shapes.splice(shapes.indexOf(shape), 1);
        shapes.push({
            lines: [id, ...met.flatMap((shape) => shape.lines)],
            corners: new Set([start, end, ...met.flatMap((shape) => [...shape.corners])]),
        });
    }
    return shapes.map(({ lines }) => lines);
}
/**
 * Lines that tie an outline to the shapes that it goes around, two for each, from corner to corner. They cross nothing, so
 * each part between them is a plain outline without a hole. None when one of the shapes has an opening without a face, as the
 * tops of four walls do: no line can be drawn across it, and a shape around the walls is meant to cover it, as a roof does.
 */
function tiesTo(/** @type {Part['q']} */ q, { corners, normal, isInside, faces, lines }) {
    const around = byShape(q, new Set(faces.flatMap((id) => linesOf(q, id)))),
        ends = (id) => [q.edge(id).start, q.edge(id).end],
        cornersOf = (ids) => [...new Set(ids.flatMap(ends))].map((v) => vec(q.position(v))),
        shapes = [corners, ...around.map(cornersOf)],
        walls = [
            ...corners.map((p, i) => [corners.at(i - 1), p]),
            ...lines.flatMap((id) => {
                const points = q.edgePolyline(id).map(vec);
                return points.slice(1).map((p, i) => [points[i], p]);
            }),
        ],
        pairs = shapes
            .flatMap((shape, i) => shapes.slice(0, i).map((other, j) => ({ i, j, shape, other })))
            .flatMap(({ i, j, shape, other }) => shape.flatMap((a) => other.map((b) => ({ i, j, ends: [a, b] }))))
            .sort((a, b) => a.ends[0].distanceTo(a.ends[1]) - b.ends[0].distanceTo(b.ends[1])),
        ties = [];
    const isOpen = (p) => isInside(p) && faces.every((id) => q.classifyPointOnFace(id, arr(p)) !== 'inside');
    const isFree = (/** @type {THREE.Vector3[]} */ [a, b]) =>
        !ties.flat().some((p) => p.distanceTo(a) < 1e-6 || p.distanceTo(b) < 1e-6)
        && isOpen(a.clone().lerp(b, 0.5))
        && ![...walls, ...ties].some((wall) => meet([a, b], wall, normal));
    /** Ties that make one of all shapes, the shortest first. */
    const tieAll = () => {
        let group = shapes.map((_, i) => i);
        for (const { i, j, ends } of pairs) {
            if (group[i] === group[j] || !isFree(ends)) continue;
            ties.push(ends);
            const [from, to] = [group[i], group[j]];
            group = group.map((g) => (g === from ? to : g));
        }
    };
    tieAll();
    tieAll(); // with one line alone, the part around it has no end
    const isTied = (i) => shapes[i + 1].some((p) => ties.flat().includes(p)),
        isFilled = (id) => q.edge(id).faceIds.filter((f) => faces.includes(f)).length > 1;
    return around.every((ids, i) => isTied(i) || ids.every(isFilled)) ? ties : [];
}
/**
 * As at the corner of a solid (see `drawShape`), an outline around the bottom of one makes no face, and laid over it as a whole
 * it would cover it a second time. So lines tie the outline to what it goes around. The kernel makes faces between them, and these
 * become one, with a hole for each shape, when the lines are erased again. Resolves to the faces, or to null when it makes none,
 * as at a round shape.
 */
async function drawAround(/** @type {Tx} */ tx, /** @type {Part} */ part, edit, draw, around) {
    const q = part.q,
        mark = tx.steps.length,
        there = new Set(q.faceIds()),
        ties = tiesTo(q, around),
        isTie = (id) => ties.some((ends) => isMadeOf(placeOf(q, id), [ends]));
    const join = async () => {
        await tx.k(part, edit, draw);
        for (const ends of ties) await tx.k(part, 'drawLine', (m) => K.draw.line(m, { points: ends.map(arr) }));
        const tied = q.edgeIds().filter(isTie);
        return tied.every((id) => divides(q, id)) && (await joinAcross(tx, part, tied));
    };
    if (ties.length && (await refusedAsNull(join))) return q.faceIds().filter((id) => !there.has(id));
    tx.rewind(mark);
    return null;
}
/**
 * An outline made no face in the model. So draw it in a model of its own. When it goes around faces in its plane, it gets a hole
 * for them. Otherwise it touches the model at a corner, and is put in beside what is there. Resolves to the faces.
 */
async function drawBeside(/** @type {Tx} */ tx, /** @type {Part} */ part, edit, draw, refusal) {
    const other = part.geometry.newModel(),
        drawn = must(await draw(other), 'Draw');
    if (!drawn.created?.faces?.length) throw new Refusal(refusal);
    const around = aroundWhat(K.query(other), part.q),
        faces = around && (await drawAround(tx, part, edit, draw, around));
    if (faces) return faces;
    const r = await tx.k(part, 'combine', (m) => K.insert(m, { other }), 'insert');
    return r.created.faces;
}
/** A point well inside a face that is flat. Its corners can lie around a hole, so this is the middle of its largest triangle. */
function pointIn(/** @type {ReturnType<typeof K.query>} */ q, faceId) {
    const corners = q.faceTriangles(faceId);
    if (!corners) return null;
    const triangle = new THREE.Triangle(),
        best = { area: -1, point: new V3() };
    for (let i = 0; i < corners.length; i += 9) {
        triangle.setFromPointsAndIndices(
            [0, 3, 6].map((k) => vec(corners.slice(i + k, i + k + 3))),
            0,
            1,
            2,
        );
        const area = triangle.getArea();
        if (area > best.area) Object.assign(best, { area, point: triangle.getMidpoint(new V3()) });
    }
    return best.point;
}
/** Whether any face, or any of some, holds a point. */
const isOnFace = (/** @type {Part['q']} */ q, /** @type {THREE.Vector3} */ point, faceIds = q.faceIds()) =>
    faceIds.some(
        (id) => q.tangentPlane(id, arr(point))?.distance < 1e-6 && q.classifyPointOnFace(id, arr(point)) === 'inside',
    );
/** Whether a face is there already where a shape drawn in a model of its own lies. Its lines can be there without one. */
async function isCovered(/** @type {Part} */ { q, geometry }, draw) {
    const other = geometry.newModel();
    must(await draw(other), 'Draw');
    const drawnQ = K.query(other),
        point = drawnQ.faceIds().length ? pointIn(drawnQ, drawnQ.faceIds()[0]) : null;
    return !point || isOnFace(q, point);
}
/**
 * Workaround 5: a closed outline that touches a solid at one corner returns ok with no face, and so does one whose lines are all
 * there, around an opening. Detect it, take the outline back, and draw the shape beside the solid.
 * A circle that is there already comes back without a face too, its outline divided at new corners. That is taken back.
 */
async function drawShape(/** @type {Tx} */ tx, c, edit, name, draw) {
    const q = c.part.q,
        mark = tx.steps.length,
        r = await tx.k(c.part, edit, draw);
    if (r.created?.faces?.length) return { faces: r.created.faces };
    const isSame = changedNothing(r),
        isNew = !isSame && !!r.created?.halfEdges?.length,
        lines = (r.value?.edgeIds ?? []).map((id) => q.edgeIdOf(id));
    if (!isSame && !isNew) return { faces: [] };
    const again = isNew && lines.length > 0 && boundsFace(q, lines);
    tx.rewind(mark);
    if (again || (isSame && (await isCovered(c.part, draw)))) {
        tx.thereAlready(name);
        return { faces: [] };
    }
    return { faces: await drawBeside(tx, c.part, edit, draw, 'That outline did not make a face.') };
}

/* Loose shapes that come into a model at a place: what a copy brings, and what a move onto a face brings. */

/** A model that is no definition, as a part: here an edit prepares what it will put into the document. */
const partBeside = (/** @type {K.Model} */ model, colors = new Map()) =>
    partFrom(adapter.geometry(), 'beside', model, colors);
/** An edit that is none of the user's, for the steps in such a part. */
const ownTx = () => new Tx('Copy', null, null);

/** Some bodies of a part as a model. They come whole, so that `extract` leaves no corner of a line that stayed behind (workaround 6). */
const extracted = (/** @type {Part} */ part, bodies) =>
    must(K.extract(part.model, { entityIds: bodies.flatMap((b) => [...b.faceIds, ...b.edgeIds]) }), 'Copy').model;
/** The bodies that hold any of some faces, edges and corners. */
const bodiesWith = (/** @type {Part['q']} */ q, /** @type {Set<string>} */ ids) =>
    shapesOf(q).filter((b) => [...b.faceIds, ...b.edgeIds, ...b.vertexIds].some((id) => ids.has(id)));
/**
 * Loose shapes as models of their own, with their paint, because the shapes themselves can change, or go, before all copies are
 * made: one model for all the solids, and one for each other body.
 */
async function piecesOf(/** @type {Part} */ part, faceIds, edgeIds) {
    const ids = new Set([...faceIds, ...edgeIds.map((id) => part.q.edgeIdOf(id))]),
        whole = await isolate(extracted(part, bodiesWith(part.q, ids)), faceIds, edgeIds),
        colors = new Map([...part.colors].filter(([f]) => faceIds.includes(f))),
        q = K.query(whole),
        bodies = shapesOf(q),
        solids = bodies.filter((b) => isAllSolid(q, b)),
        groups = [solids, ...bodies.filter((b) => !solids.includes(b)).map((b) => [b])].filter((some) => some.length),
        pieces = [];
    for (const some of groups) {
        const model =
            groups.length === 1
                ? whole
                : await isolate(
                      part.geometry.copyOf(whole),
                      some.flatMap((b) => b.faceIds),
                      some.flatMap((b) => b.edgeIds),
                  );
        pieces.push({ model, colors, isSolid: some === solids });
    }
    return pieces;
}

/** The plane in which all faces of a model lie, or null. */
function planeOf(/** @type {Part['q']} */ q) {
    const [first] = q.faceIds().map((id) => q.face(id));
    if (!first?.flat || !first.normal) return null;
    const plane = planeOfFace(q, first.id);
    return facesIn(q, plane).length === q.faceIds().length ? plane : null;
}
/** The plane in which a flat face lies. */
const planeOfFace = (/** @type {Part['q']} */ q, faceId) => {
    const { outline, normal } = q.face(faceId);
    return { point: vec(q.position(outline[0])), normal: vec(normal) };
};
const isIn = (/** @type {{ point: THREE.Vector3, normal: THREE.Vector3 }} */ { point, normal }, p) =>
    Math.abs(vec(p).sub(point).dot(normal)) < 1e-6;
/** The faces of a model that lie in a plane. */
const facesIn = (/** @type {Part['q']} */ q, plane, faceIds = q.faceIds()) =>
    faceIds.filter((id) => {
        const { flat, normal, outline } = q.face(id);
        return (
            flat
            && !!normal
            && Math.abs(vec(normal).dot(plane.normal)) > 1 - 1e-9
            && isIn(plane, q.position(outline[0]))
        );
    });

/**
 * Straight edges in chains, each of which one call can draw. A chain ends where it would come to a corner a second time.
 * @returns {{ points: string[], closed: boolean }[]}
 */
function chainsOf(/** @type {Part['q']} */ q, edgeIds) {
    const left = new Set(edgeIds),
        chains = [];
    /** Go on from the last corner of a chain as far as the edges lead. */
    const goOn = (corners) => {
        for (;;) {
            const at = corners.at(-1),
                next = q.vertex(at).edgeIds.find((id) => left.has(id));
            if (!next) return;
            const { start, end } = q.edge(next),
                to = start === at ? end : start;
            left.delete(next);
            corners.push(to);
            if (corners.indexOf(to) < corners.length - 1) return;
        }
    };
    for (const id of left) {
        const { start, end } = q.edge(id),
            corners = [start, end];
        left.delete(id);
        goOn(corners);
        const closed = corners[0] === corners.at(-1);
        if (closed) corners.pop();
        else if (corners.indexOf(corners.at(-1)) === corners.length - 1) goOn(corners.reverse());
        chains.push({ points: corners, closed });
    }
    return chains;
}
/** How one call draws a curved edge again, or null where no verb can: an ellipse, which a circle is once it was stretched. */
function curveOf(/** @type {Part['q']} */ q, edgeId) {
    const curve = q.edgeCurve(edgeId),
        { start, end } = q.edge(edgeId);
    if (curve?.kind !== 'arc') return null;
    if (start !== end) {
        const ends = { start: q.position(start), end: q.position(end), bulge: q.edgePointAt(edgeId, 0.5) };
        return { edit: 'drawArc', draw: (/** @type {K.Model} */ m) => K.draw.arcTwoPoint(m, ends) };
    }
    const { center, radius, normal } = curve,
        points = [center, ...[0, 0.25, 0.5, 0.75].map((t) => q.edgePointAt(edgeId, t))];
    return {
        edit: 'drawCircle',
        // without the face under it, a circle whose normal is the other way makes a second face there
        draw: (/** @type {K.Model} */ m) => {
            const hostQ = K.query(m),
                host = facesIn(hostQ, { point: vec(center), normal: vec(normal) }).find((id) =>
                    points.some((p) => hostQ.classifyPointOnFace(id, p) === 'inside'),
                );
            const on = host ? { normal: hostQ.face(host).normal, hostFaceId: host } : { normal };
            return K.draw.circle(m, { center, radius, ...on });
        },
    };
}
/** @typedef {{ edit: 'drawLine' | 'drawArc' | 'drawCircle', draw: (m: K.Model) => Promise<any> }} Stroke */
/**
 * The calls that draw a piece again, or some of its lines, the outline first, or null where no verb can.
 * @returns {Stroke[] | null}
 */
function strokesOf(/** @type {Part['q']} */ q, ids = q.edgeIds()) {
    const isStraight = (id) => q.edge(id).curve === 'line',
        isOutline = (id) => q.edge(id).faceIds.length === 1,
        strokes = [ids.filter(isOutline), ids.filter((id) => !isOutline(id))].flatMap(
            (some) =>
                /** @type {any[]} */ ([
                    ...chainsOf(q, some.filter(isStraight)).map(({ points, closed }) => {
                        const line = { points: points.map((v) => q.position(v)), closed };
                        return { edit: 'drawLine', draw: (/** @type {K.Model} */ m) => K.draw.line(m, line) };
                    }),
                    ...some.filter((id) => !isStraight(id)).map((id) => curveOf(q, id)),
                ]),
        );
    return strokes.every((stroke) => stroke) ? strokes : null;
}

const boxAround = (points) => new THREE.Box3().setFromPoints(points.map(vec));
/** The edges and faces of a model that can reach into a box. A flat face reaches as far as its lines do, and a curved one further. */
function near(/** @type {Part['q']} */ q, /** @type {THREE.Box3} */ box) {
    const boxes = new Map(q.edgeIds().map((id) => [id, boxAround(q.edgePolyline(id))])),
        wide = box.clone().expandByScalar(1e-6);
    const reach = (faceId) => {
        const around = new THREE.Box3();
        for (const id of linesOf(q, faceId)) around.union(boxes.get(id));
        const corners = q.face(faceId).flat ? [] : (q.faceTriangles(faceId) ?? []);
        for (let i = 0; i < corners.length; i += 3) around.expandByPoint(vec(corners.slice(i, i + 3)));
        return around;
    };
    return {
        edges: [...boxes].flatMap(([id, one]) => (one.intersectsBox(wide) ? [id] : [])),
        faces: q.faceIds().filter((id) => reach(id).intersectsBox(wide)),
    };
}
/** A piece at its place, as a part beside the document. */
async function placed(
    /** @type {Part} */ { geometry },
    { model, colors, isSolid },
    /** @type {THREE.Matrix4} */ matrix,
) {
    const part = partBeside(await bake(geometry.copyOf(model), matrix), colors),
        q = part.q;
    return {
        part,
        q,
        isSolid,
        plane: planeOf(q),
        box: boxOf(q),
        strokes: isSolid ? null : strokesOf(q),
    };
}
/** @typedef {Awaited<ReturnType<typeof placed>>} Placed */
/**
 * Whether a placed piece is to be drawn again, so that it divides what it lies on: each loose line, and a flat piece where
 * anything of the model lies in its plane and touches it.
 */
function isDrawn(/** @type {Part['q']} */ q, /** @type {Placed} */ { q: own, plane, box, strokes }, { edges, faces }) {
    if (!strokes || (own.faceIds().length && !plane)) return false;
    if (!plane) return meets({ edges, faces });
    const level = new Set(facesIn(q, plane)),
        wide = box.clone().expandByScalar(1e-6),
        touches = (id) => {
            const points = q.edgePolyline(id),
                ends = [points[0], points.at(-1)];
            return (
                points.every((p) => isIn(plane, p)) || ends.some((p) => isIn(plane, p) && wide.containsPoint(vec(p)))
            );
        };
    return faces.some((id) => level.has(id)) || edges.some(touches);
}

/** Put a part that was prepared beside the document into one, as it is, with its paint. Resolves to what it brought. */
async function putIn(/** @type {Tx} */ tx, /** @type {Part} */ part, /** @type {Part} */ from, matrix = new M4()) {
    const there = new Set(part.q.faceIds()),
        r = await tx.k(part, 'combine', (m) => K.insert(m, { other: from.model, matrix: kmat(matrix) }), 'insert');
    tx.takeColors(part, there, r, from.colors);
    return { ...r, faces: r.created.faces, edges: [...new Set(r.created.halfEdges.map((id) => part.q.edgeIdOf(id)))] };
}
/**
 * The same for an open piece that meets something. Only a move cuts what it meets, so it comes in far away and is moved from
 * there. After a move that only shifts, the kernel also makes one face of two that lie in one plane, and a line that divided
 * them is gone. So the piece comes in turned half around, and the move turns it back.
 */
async function moveIn(
    /** @type {Tx} */ tx,
    /** @type {Part} */ part,
    /** @type {Pick<Placed, 'part' | 'box'>} */ { part: from, box },
) {
    const all = boxAround(part.q.vertexIds().map((id) => part.q.position(id))).union(box),
        // a power of two is added to a length, and taken away again, with the least rounding
        far = 2 ** Math.ceil(Math.log2(2 * all.getSize(new V3()).length() + 1)),
        turned = (z) => new M4().makeTranslation(0, 0, z).multiply(new M4().makeScale(-1, -1, 1)),
        came = await putIn(tx, part, from, turned(far)),
        entityIds = [...came.faces, ...came.edges],
        back = kmat(turned(-far)),
        r = await tx.k(part, 'transform', (m) => K.transformEntities(m, { entityIds, matrix: back }, { bend: 'fold' })),
        own = new Set(came.faces),
        pieces = r.became.faces.filter(({ from: was }) => was.some((id) => own.has(id))).map(({ face }) => face);
    return { faces: [...new Set([...came.faces, ...pieces])], edges: came.edges };
}

/** The face of a piece in which a point lies, if there is one. */
const faceUnder = (/** @type {Part['q']} */ q, /** @type {THREE.Vector3 | null} */ point) =>
    point && q.faceIds().find((id) => q.classifyPointOnFace(id, arr(point)) === 'inside');
/** The faces of a model that lie in those of a flat piece, each with the one that it lies in. */
const facesOf = (
    /** @type {Part['q']} */ q,
    /** @type {Pick<Placed, 'q' | 'plane' | 'box'>} */ { q: own, plane, box },
) =>
    (plane ? facesIn(q, plane) : []).flatMap((id) => {
        const point = pointIn(q, id),
            under = point && box.distanceToPoint(point) < 1e-6 && faceUnder(own, point);
        return under ? [/** @type {[string, string]} */ ([id, under])] : [];
    });
/** Whether a point lies on a line that can be drawn: a straight one, or an arc. */
function passes(/** @type {Part['q']} */ q, edgeId, /** @type {THREE.Vector3} */ p) {
    const curve = q.edgeCurve(edgeId),
        [from, middle, to] = [0, 0.5, 1].map((t) => vec(q.edgePointAt(edgeId, t)));
    if (curve?.kind !== 'arc') return p.distanceTo(from) + p.distanceTo(to) < from.distanceTo(to) + 1e-9;
    const isOnCircle = Math.abs(p.distanceTo(vec(curve.center)) - curve.radius) < 1e-6;
    return isOnCircle && p.distanceTo(middle) < to.distanceTo(middle) + 1e-6;
}
/** The lines of a model that lie on the outline of a flat piece, or on a line that divides it, and are at no face. */
function bareLines(/** @type {Part['q']} */ q, /** @type {Placed} */ { q: own, plane }) {
    const lines = own.edgeIds().filter((id) => own.edge(id).faceIds.length);
    return q.edgeIds().filter((id) => {
        const middle = q.edge(id).wire && plane && q.edgePointAt(id, 0.5);
        return middle && isIn(plane, middle) && lines.some((line) => passes(own, line, vec(middle)));
    });
}
/**
 * Whether a piece that was drawn is there as a whole: the faces that lie in it have its area, and no line of its outline is left
 * without a face, as one is where the face under it goes on across it. Points beside its lines are not asked for, because
 * another line can run through each of them, and because that takes long with many lines.
 */
function isWhole(/** @type {Part['q']} */ q, /** @type {Placed} */ piece) {
    const { q: own, plane } = piece;
    if (!plane) return true;
    const there = facesOf(q, piece).map(([id]) => id);
    if (areaOf(q, there) < areaOf(own, own.faceIds()) * (1 - 1e-6)) return false;
    return !bareLines(q, piece).length;
}
/** Whether a flat piece shares more than lines with the faces that lie in its plane. */
function liesOnFace(/** @type {Part['q']} */ q, /** @type {Placed} */ { q: own, plane, box }) {
    if (!plane) return false;
    const close = new Set(near(q, box).faces);
    return facesIn(q, plane).some((id) => close.has(id) && own.faceIds().some((face) => share(own, face, q, id)));
}
/** Whether two faces of one plane share more than lines. */
function share(/** @type {Part['q']} */ q, faceId, /** @type {Part['q']} */ other, otherId) {
    const pointsOf = (/** @type {Part['q']} */ of, id) => [
            pointIn(of, id),
            ...linesOf(of, id).flatMap((line) =>
                Array.from({ length: 10 }, (_, i) => vec(of.edgePointAt(line, (i + 0.5) / 10))),
            ),
        ],
        reaches = (/** @type {Part['q']} */ of, id, /** @type {Part['q']} */ to, face) =>
            pointsOf(of, id).some((p) => p && to.classifyPointOnFace(face, arr(p)) === 'inside');
    return reaches(q, faceId, other, otherId) || reaches(other, otherId, q, faceId);
}

/** Draw an outline around what it goes around. Resolves to its faces, or to null when it goes around nothing, or makes none. */
async function drawOutlineAround(/** @type {Tx} */ tx, /** @type {Part} */ part, /** @type {Stroke} */ { edit, draw }) {
    const other = part.geometry.newModel(),
        drawn = must(await draw(other), 'Draw'),
        around = drawn.created.faces.length ? aroundWhat(K.query(other), part.q) : null;
    return around && drawAround(tx, part, edit, draw, around);
}
/** Where a stroke runs along a line that is there and then goes on, the rest divides nothing, until it is drawn by itself. */
async function drawBare(/** @type {Tx} */ tx, /** @type {Part} */ part, /** @type {Placed} */ piece) {
    for (const id of bareLines(part.q, piece)) {
        const [start, end] = placeOf(part.q, id).map(arr);
        if (!end) continue;
        await tx.k(part, 'erase', (m) => K.erase(m, { entityIds: [id] }));
        await tx.k(part, 'drawLine', (m) => K.draw.line(m, { points: [start, end] }));
    }
}
/** The lines of a flat piece that are not there yet, or only in part. */
function missingOf(/** @type {Part['q']} */ q, /** @type {Placed} */ { q: own, plane }) {
    const there = [...new Set(facesIn(q, plane).flatMap((id) => linesOf(q, id)))],
        places = there.map((id) => placeOf(q, id)),
        corners = there.flatMap((id) => [q.edge(id).start, q.edge(id).end].map((v) => vec(q.position(v))));
    return own.edgeIds().filter((id) => {
        const [from, to] = placeOf(own, id);
        if (!to) return isNewTo(places, [from]);
        const on = corners.filter((p) => p.distanceTo(from) + p.distanceTo(to) < from.distanceTo(to) + 1e-9),
            stops = [from, ...on, to].sort((a, b) => a.distanceTo(from) - b.distanceTo(from));
        return stops.some((p, i) => i && p.distanceTo(stops[i - 1]) > 1e-6 && isNewTo(places, [stops[i - 1], p]));
    });
}
/**
 * Divide the faces on which a flat piece lies as it is divided: only the lines are drawn that are missing there. Resolves to
 * whether all of it is there then, which it is not where it reaches beyond these faces.
 */
async function divideAs(/** @type {Tx} */ tx, /** @type {Part} */ part, /** @type {Placed} */ piece) {
    for (const { edit, draw } of strokesOf(piece.q, missingOf(part.q, piece)) ?? []) await tx.k(part, edit, draw);
    await drawBare(tx, part, piece);
    if (!isWhole(part.q, piece) || missingOf(part.q, piece).length) return false;
    paintAs(tx, part, piece);
    return true;
}
/**
 * Draw a piece where it lands, or around what lies there. Resolves to whether all of it is there then. What comes in is what was
 * copied and nothing else, so the faces go again that the kernel made in its holes, or between its lines and others.
 */
async function drawPiece(/** @type {Tx} */ tx, /** @type {Part} */ part, /** @type {Placed} */ piece, isAround) {
    const q = part.q,
        [outline, ...more] = piece.strokes,
        first = isAround ? await drawOutlineAround(tx, part, outline) : [],
        made = new Set(first);
    if (!first) return false;
    for (const { edit, draw } of isAround ? more : piece.strokes) {
        const r = await tx.k(part, edit, draw);
        if (changedNothing(r)) tx.rewind(tx.steps.length - 1);
        for (const { face, from } of r.became.faces) if (from.every((id) => made.has(id))) made.add(face);
    }
    await drawBare(tx, part, piece);
    const extra = [...made].filter((id) => q.kindOf(id) && !faceUnder(piece.q, pointIn(q, id)));
    if (extra.length) await tx.k(part, 'erase', (m) => K.erase(m, { entityIds: extra }));
    return isWhole(q, piece);
}
/** Give the faces that lie in a flat piece its paint. */
function paintAs(
    /** @type {Tx} */ tx,
    /** @type {Part} */ part,
    /** @type {Placed} */ { part: { q, colors }, ...piece },
) {
    const painted = new Map(facesOf(part.q, { ...piece, q }).filter(([, own]) => colors.has(own)));
    if (painted.size)
        tx.setColors(part, (map) => {
            for (const [id, own] of painted) map.set(id, colors.get(own));
        });
}
const UNDIVIDED =
    'The kernel could not divide the face on which that would lie, so nothing was changed. Put it where it touches no other shape at a single point.';
/**
 * Draw a piece on what is there, or else around it. What only touches a corner is put in beside. Put in on a face, it would lie
 * there a second time, and a push of it would add to a solid instead of cutting it. So it is refused there.
 */
async function drawOnce(/** @type {Tx} */ tx, /** @type {Part} */ part, /** @type {Placed} */ piece) {
    const mark = tx.steps.length;
    for (const isAround of [false, true]) {
        if (await drawPiece(tx, part, piece, isAround)) {
            paintAs(tx, part, piece);
            return;
        }
        tx.rewind(mark);
    }
    if (liesOnFace(part.q, piece)) throw new Refusal(UNDIVIDED);
    await putIn(tx, part, piece.part);
}
/** The bodies that lie in the plane of a flat piece as a whole, and that it can touch. */
function flatBeside(/** @type {Part['q']} */ q, { plane }, { edges, faces }) {
    const close = new Set([...edges, ...faces]);
    return q
        .bodies()
        .filter((b) => [...b.edgeIds, ...b.faceIds].some((id) => close.has(id)) && isLevelBody(q, plane, b));
}
const isLevelBody = (/** @type {Part['q']} */ q, plane, body) =>
    body.edgeIds.every((id) => q.edgePolyline(id).every((p) => isIn(plane, p)))
    && body.faceIds.every((id) => q.face(id).flat);
/**
 * Draw a piece where it lands, and see to it that flat shapes still show the side that they showed. The kernel turns all loose
 * faces of one plane to the same side when it draws there, whatever the direction of the lines. Where that is the wrong side,
 * the shapes that the piece touches are drawn on with it in a model that is turned over, and come back from there.
 */
async function drawOn(/** @type {Tx} */ tx, /** @type {Part} */ part, /** @type {Placed} */ piece, close) {
    const { q } = part,
        { plane } = piece,
        mark = tx.steps.length,
        beside = plane ? flatBeside(q, piece, close) : [],
        faces = beside.flatMap((b) => b.faceIds),
        edges = beside.flatMap((b) => b.edgeIds),
        front = vec(faces.length ? q.face(faces[0]).normal : (plane?.normal.toArray() ?? [0, 0, 0]));
    await drawOnce(tx, part, piece);
    const isTurned = facesOf(q, piece).some(
        ([id]) => vec(q.face(id).normal).dot(front) < 0 && isLevelBody(q, plane, q.bodyOf(id)),
    );
    if (!isTurned) return;
    tx.rewind(mark);
    const over = halfTurn(plane),
        model = await bake(await isolate(copyOf(part), faces, edges), over),
        own = partBeside(model, new Map([...part.colors].filter(([id]) => faces.includes(id))));
    await drawOnce(ownTx(), own, await placed(part, { ...piece.part, model: piece.part.model, isSolid: false }, over));
    await bake(own.model, over);
    await eraseLoose(tx, part, faces, edges);
    await putIn(tx, part, own);
}
/** Half a turn around a line of a plane, which turns the plane over. */
function halfTurn({ point, normal }) {
    const line = across(normal)[0],
        turn = new M4().makeRotationAxis(line, Math.PI),
        shift = point.clone().sub(point.clone().applyMatrix4(turn));
    return turn.setPosition(shift);
}

/** The faces of a placed piece in the model, and its lines that are on no face of it. What they were cut into counts. */
function foundOf(/** @type {Part['q']} */ q, /** @type {Placed} */ piece) {
    const { q: pieceQ } = piece,
        lines = pieceQ
            .edgeIds()
            .filter((id) => !pieceQ.edge(id).faceIds.length)
            .map((id) => placeOf(pieceQ, id)),
        isOn = (p, [from, to]) => p.distanceTo(from) + p.distanceTo(to) < from.distanceTo(to) + 1e-9,
        liesIn = (/** @type {THREE.Vector3[]} */ [a, b], /** @type {any} */ line) =>
            b && line[1] ? isOn(a, line) && isOn(b, line) : !b && !line[1] && a.distanceTo(line[0]) < 1e-6;
    return {
        faces: facesOf(q, piece).map(([id]) => id),
        edges: lines.length ? q.edgeIds().filter((id) => lines.some((line) => liesIn(placeOf(q, id), line))) : [],
    };
}
/*
 * An opening in a solid, or what stands out of one, as a closed solid of its own: its block. The faces that a user takes for a
 * window are only the sides of a hole. A copy of them cuts nothing, and without them the wall is open. The block can be cut out
 * of another solid, or be put back into the hole.
 */

/**
 * A plane in which some faces of a solid end: the lines there, each of which has one face beyond, and the `ties`, the lines that
 * are missing to close them, as at the threshold of a door.
 * @typedef {{ point: THREE.Vector3, normal: THREE.Vector3, lines: string[], ties: THREE.Vector3[][] }} Rim
 */
/**
 * The parts that some faces make of solids, without whole solids: each as its faces, which hang together, and the faces of its
 * solid. One flat face alone is no such part, because a shape that is only drawn on a solid has nothing to cut with.
 */
function partsOfSolids(/** @type {Part['q']} */ q, faceIds) {
    return facesInSolids(q, faceIds).filter(({ faces }) => faces.length > 1 || !q.face(faces[0]).flat);
}
/** The same, with flat faces that are alone. */
function facesInSolids(/** @type {Part['q']} */ q, faceIds) {
    const chosen = new Set(faceIds),
        found = [];
    for (const solid of chosen.size ? solidsOf(q) : []) {
        const own = new Set(solid.filter((id) => chosen.has(id)));
        if (own.size === solid.length) continue;
        for (const id of own) {
            const faces = facesFrom(q, [id], (f) => own.has(f));
            for (const f of faces) own.delete(f);
            found.push({ faces, solid: new Set(solid) });
        }
    }
    return found;
}
/** The plane of a flat face, or null. */
function planeUnder(/** @type {Part['q']} */ q, faceId) {
    const { flat, normal, outline } = q.face(faceId);
    return flat && normal ? { point: vec(q.position(outline[0])), normal: vec(normal) } : null;
}
/**
 * The planes in which some faces end, or null where a face beyond them is not flat. At a line of the `cuts` they end in the plane
 * that it has there, whatever the face beyond it.
 */
function rimsOf(
    /** @type {Part['q']} */ q,
    /** @type {string[]} */ faces,
    /** @type {Set<string>} */ solid,
    /** @type {Map<string, Rim>} */ cuts = new Map(),
) {
    const own = new Set(faces),
        rims = /** @type {Rim[]} */ ([]);
    for (const id of new Set(faces.flatMap((f) => linesOf(q, f)))) {
        const there = q.edge(id).faceIds.filter((f) => solid.has(f)),
            beyond = there.filter((f) => !own.has(f));
        // where two of the faces meet they do not end, also when another opening touches them along that line
        if (!beyond.length || there.length - beyond.length === 2) continue;
        const plane = there.length === 2 ? (cuts.get(id) ?? planeUnder(q, beyond[0])) : null;
        if (!plane) return null;
        const { point, normal } = plane,
            rim = rims.find((r) => Math.abs(r.normal.dot(normal)) > 1 - 1e-9 && isIn(r, arr(point)));
        if (rim) rim.lines.push(id);
        else rims.push({ point, normal, lines: [id], ties: [] });
    }
    return rims;
}
/**
 * Some faces of a solid, apart where a line between two of them lies in a plane in which they end. So a window comes apart from
 * the sill at its foot, whose top goes on into the wall, and each of the two can be closed there. A plane in which some of the
 * faces lie themselves parts nothing: it is the ground under a step.
 */
function apartAtRims(/** @type {Part['q']} */ q, /** @type {string[]} */ faces, /** @type {Rim[]} */ rims) {
    const left = new Set(faces),
        cuts = /** @type {Map<string, Rim>} */ (new Map()),
        some = /** @type {string[][]} */ ([]),
        planes = rims.filter((rim) => !facesIn(q, rim, faces).length);
    for (const id of new Set(faces.flatMap((f) => linesOf(q, f)))) {
        const points = q.edgePolyline(id),
            rim = planes.find((r) => !r.lines.includes(id) && points.every((p) => isIn(r, p)));
        if (rim) cuts.set(id, rim);
    }
    for (const id of left) {
        const found = facesFrom(q, [id], (f) => left.has(f), cuts);
        for (const f of found) left.delete(f);
        some.push(found);
    }
    return { cuts, some };
}
/** The corners at which some lines end and do not go on. */
function endsOf(/** @type {Part['q']} */ q, edgeIds) {
    const ends = new Set();
    for (const id of edgeIds) for (const v of [q.edge(id).start, q.edge(id).end]) if (!ends.delete(v)) ends.add(v);
    return [...ends];
}
/**
 * Give the rims that are open the lines that close them. Such a line lies in two of the planes, so it goes between the only two
 * corners where the lines of both end. False where that is not so, as at the end of a wall, where three planes meet.
 */
function tieRims(/** @type {Part['q']} */ q, /** @type {Rim[]} */ rims) {
    const at = /** @type {Map<string, Rim[]>} */ (new Map()),
        pairs = /** @type {{ two: Rim[], corners: string[] }[]} */ ([]);
    for (const rim of rims) for (const corner of endsOf(q, rim.lines)) at.set(corner, [...(at.get(corner) ?? []), rim]);
    for (const [corner, two] of at) {
        const pair = pairs.find((p) => p.two.every((rim, i) => rim === two[i]));
        if (two.length !== 2) return false;
        if (pair) pair.corners.push(corner);
        else pairs.push({ two, corners: [corner] });
    }
    for (const { two, corners } of pairs) for (const rim of two) rim.ties.push(corners.map((v) => vec(q.position(v))));
    return pairs.every(({ corners }) => corners.length === 2);
}
/** Some flat faces with straight lines, closed: the kernel fills a ring when one of its lines is drawn again. */
async function filledRims(/** @type {Part} */ part, faces, /** @type {Rim[]} */ rims) {
    const model = await isolate(extracted(part, bodiesWith(part.q, new Set(faces))), faces),
        q = K.query(model),
        draw = async (points) => must(await K.draw.line(model, { points }), 'Draw');
    for (const ends of new Set(rims.flatMap(({ ties }) => ties))) await draw(ends.map(arr));
    for (const id of q.edgeIds())
        if (q.edge(id)?.faceIds.length === 1) await draw([q.position(q.edge(id).start), q.position(q.edge(id).end)]);
    return model;
}
/** How far some points lie from a plane, along its normal, when all that do not lie in it lie equally far. Null when not. */
function depthFrom(/** @type {Rim} */ { point, normal }, /** @type {THREE.Vector3[]} */ points) {
    const depths = points.map((p) => p.clone().sub(point).dot(normal)).filter((d) => Math.abs(d) > 1e-6);
    return depths.length && depths.every((d) => Math.abs(d - depths[0]) < 1e-6) ? depths[0] : null;
}
/**
 * Some faces with curves, closed. The kernel does not fill a ring with an arc as it does a straight one, so the ring is drawn
 * alone, and pushed as deep as the faces go. Null where they are no such push.
 */
async function pushedRim(/** @type {Part} */ { q, geometry }, faces, /** @type {Rim[]} */ rims) {
    const points = faces.flatMap((f) => linesOf(q, f)).flatMap((id) => q.edgePolyline(id).map(vec));
    for (const rim of rims) {
        const depth = depthFrom(rim, points),
            strokes = depth && strokesOf(q, rim.lines);
        if (!strokes) continue;
        const model = geometry.newModel(),
            ownQ = K.query(model);
        for (const { draw } of strokes) must(await draw(model), 'Draw');
        for (const ends of rim.ties) must(await K.draw.line(model, { points: ends.map(arr) }), 'Draw');
        const faceIds = ownQ.faceIds();
        if (faceIds.length !== 1) continue;
        const distance = depth * Math.sign(vec(ownQ.face(faceIds[0]).normal).dot(rim.normal));
        must(await K.offset(model, { mode: 'push', faceIds, distance }), 'Push/Pull');
        return model;
    }
    return null;
}
/** A point on a face, well inside it. */
function pointOn(/** @type {Part['q']} */ q, faceId) {
    const point = pointIn(q, faceId);
    return point && !q.face(faceId).flat ? vec(q.tangentPlane(faceId, arr(point))?.point ?? point) : point;
}
const areaOf = (/** @type {Part['q']} */ q, faceIds) => (faceIds.length && q.massProperties({ faceIds })?.area) || 0;
/**
 * Whether a closed solid, whose sides lie on some faces of a solid as `under` tells, is all air there, or all solid. Null where
 * it is some of each, and where something of that solid lies inside it. Null too for what is solid and ends at a face that is
 * there: that is no piece that stands out, but the solid itself without this face, such as the walls of a house without its roof.
 */
function isAirIn(
    /** @type {Part['q']} */ q,
    /** @type {{ faces: string[], solid: Set<string> }} */ { faces, solid },
    /** @type {Part['q']} */ blockQ,
    /** @type {Map<string, string>} */ under,
) {
    const own = new Set(faces),
        close = near(q, boxOf(blockQ)),
        isOther = (ids) => ids.some((f) => solid.has(f)) && !ids.some((f) => own.has(f)),
        lines = close.edges.filter((id) => isOther(q.edge(id).faceIds)),
        others = close.faces.filter((id) => isOther([id])),
        points = [
            ...lines.map((id) => q.edgePointAt(id, 0.5)),
            ...others.flatMap((id) => pointOn(q, id)?.toArray() ?? []),
        ],
        middle = pointInside(blockQ, blockQ.faceIds());
    if (!middle || points.some((p) => blockQ.classifyPointInBody(p) === 'in')) return null;
    const isAir = q.classifyPointInBody(middle, [...solid]) !== 'in',
        isTurned = ([side, face]) => vec(blockQ.face(side).normal).dot(vec(q.face(face).normal)) < 0;
    if ([...under].some((pair) => blockQ.face(pair[0]).flat && isTurned(pair) !== isAir)) return null;
    return !isAir && others.some((id) => isOnSolids(q, id, [{ q: blockQ, wide: wideBoxOf(blockQ) }])) ? null : isAir;
}
/** The faces of a block that lie on those that it was made from, each with that face. The others close it. */
function sidesOf(/** @type {Part['q']} */ q, faces, /** @type {Part['q']} */ blockQ) {
    const sides = new Map();
    for (const id of blockQ.faceIds()) {
        const point = pointOn(blockQ, id),
            under = point && faces.find((face) => isOnFace(q, point, [face]));
        if (under) sides.set(id, under);
    }
    return sides;
}
const boxOf = (/** @type {Part['q']} */ q) => boxAround(q.edgeIds().flatMap((id) => q.edgePolyline(id)));
/** A box that holds all of a model. A curve goes a little beyond the points of its polyline. */
const wideBoxOf = (/** @type {Part['q']} */ q) => {
    const box = boxOf(q);
    return box.expandByScalar(box.getSize(new V3()).length() / 10);
};
/**
 * The closed solid that some faces of a solid bound, which end in the `rims`, or null where they bound none. Its `sides` are as
 * large as these faces, and all others lie in the planes in which these end.
 */
async function closedOf(
    /** @type {Part} */ part,
    /** @type {{ faces: string[], solid: Set<string> }} */ { faces, solid },
    /** @type {Rim[] | null} */ rims,
) {
    const q = part.q,
        lines = [...new Set(faces.flatMap((f) => linesOf(q, f)))];
    if (!rims?.length || !tieRims(q, rims)) return null;
    const isStraight = faces.every((id) => q.face(id).flat) && lines.every((id) => q.edge(id).curve === 'line'),
        model = await refusedAsNull(() => (isStraight ? filledRims : pushedRim)(part, faces, rims)),
        blockQ = model && K.query(model);
    if (!blockQ || shapesOf(blockQ).length !== 1 || !isAllSolid(blockQ, shapesOf(blockQ)[0])) return null;
    const under = sidesOf(q, faces, blockQ),
        sides = [...under.keys()],
        ends = new Set(rims.flatMap((rim) => facesIn(blockQ, rim))),
        isClosed = blockQ.faceIds().every((id) => under.has(id) || ends.has(id)),
        area = areaOf(q, faces),
        isOpening = isAirIn(q, { faces, solid }, blockQ, under);
    if (isOpening === null || !isClosed || Math.abs(areaOf(blockQ, sides) - area) > 1e-6 * area) return null;
    // a side that goes through an end, as of a block that comes out of a recess: `validate` does not see that
    const isThrough = ([from, to]) => isOnFace(blockQ, from.clone().add(to).multiplyScalar(0.5), [...ends]);
    if (faces.some((id) => rims.some((rim) => crossings(q, id, rim).some(isThrough)))) return null;
    if (K.validate(model).problems.length) return null;
    const painted = sides.filter((id) => part.colors.has(under.get(id)));
    return {
        isOpening,
        sides,
        model,
        colors: new Map(painted.map((id) => [id, part.colors.get(under.get(id))])),
    };
}
/** The lines along which a plane crosses a flat face with straight sides, each as its ends. */
function crossings(/** @type {Part['q']} */ q, faceId, /** @type {Rim} */ rim) {
    const own = planeUnder(q, faceId),
        along = own?.normal.clone().cross(rim.normal),
        lines = linesOf(q, faceId);
    if (!along || along.length() < 1e-6 || lines.some((id) => q.edge(id).curve !== 'line')) return [];
    const points = lines
        .flatMap((id) => {
            const [a, b] = placeOf(q, id),
                [from, to] = [a, b].map((p) => p.clone().sub(rim.point).dot(rim.normal));
            if (Math.abs(from) < 1e-6 || Math.abs(to) < 1e-6) return [a, b].filter((p) => isIn(rim, arr(p)));
            return from * to < 0 ? [a.clone().lerp(b, from / (from - to))] : [];
        })
        .sort((a, b) => a.dot(along) - b.dot(along));
    return points.slice(1).flatMap((to, i) => {
        const from = points[i],
            middle = from.clone().add(to).multiplyScalar(0.5),
            isInside = from.distanceTo(to) > 1e-6 && isOnFace(q, middle, [faceId]);
        return isInside && !lines.some((id) => passes(q, id, middle)) ? [[from, to]] : [];
    });
}
/** More lines than these are no window with a sill, and would take long. */
const MOST_CROSSINGS = 40;
/**
 * Some faces of a solid, divided where they go through a plane in which they end: the kernel makes one face of the bottom of a window
 * and the top of its sill. Resolves to them in a copy of the solid, or to null where there is nothing to divide.
 */
async function dividedAtRims(
    /** @type {Part} */ part,
    /** @type {{ faces: string[], solid: Set<string> }} */ { faces, solid },
    /** @type {Rim[]} */ rims,
) {
    const lines = faces.flatMap((id) => rims.flatMap((rim) => crossings(part.q, id, rim)));
    if (!lines.length || lines.length > MOST_CROSSINGS) return null;
    const copy = partBeside(copyOf(part), new Map(part.colors)),
        tx = ownTx(),
        [own, all] = [new Set(faces), new Set(solid)];
    for (const ends of lines) {
        const r = await tx.k(copy, 'drawLine', (m) => K.draw.line(m, { points: ends.map(arr) }));
        for (const { face, from } of r.became.faces)
            for (const some of [own, all]) if (from.some((id) => some.has(id))) some.add(face);
    }
    const isThere = (id) => copy.q.kindOf(id) === 'face';
    return { part: copy, faces: [...own].filter(isThere), solid: new Set([...all].filter(isThere)) };
}
/**
 * The block of some faces of a solid: the closed solids that they bound, or null where they bound none. An opening and what stands
 * out beside it, such as a window and its sill, hang together, and are one solid each.
 */
async function blockOf(
    /** @type {Part} */ part,
    /** @type {{ faces: string[], solid: Set<string> }} */ { faces, solid },
) {
    const q = part.q,
        lines = [...new Set(faces.flatMap((f) => linesOf(q, f)))],
        rims = rimsOf(q, faces, solid);
    if (!rims?.length) return null;
    const whole = await closedOf(part, { faces, solid }, rims);
    if (whole) return { faces, lines, solids: [whole] };
    const parted = (await refusedAsNull(() => dividedAtRims(part, { faces, solid }, rims))) ?? { part, faces, solid },
        { cuts, some } = apartAtRims(parted.part.q, parted.faces, rims),
        solids = [];
    for (const own of cuts.size ? some : []) {
        const these = { faces: own, solid: parted.solid },
            one = await closedOf(parted.part, these, rimsOf(parted.part.q, own, parted.solid, cuts));
        if (!one) return null;
        solids.push(one);
    }
    return solids.length ? { faces, lines, solids } : null;
}
/** @typedef {NonNullable<Awaited<ReturnType<typeof blockOf>>>} Block */
/** The blocks of some parts of solids, without those that have none. */
async function blocksOf(/** @type {Part} */ part, /** @type {ReturnType<typeof partsOfSolids>} */ some) {
    const blocks = [];
    for (const one of some) {
        const block = await blockOf(part, one);
        if (block) blocks.push(block);
    }
    return blocks;
}
/** Unite the solid of some blocks with a part, or cut it out. No two of the blocks may meet. */
async function combineBlocks(
    /** @type {Tx} */ tx,
    /** @type {Part} */ part,
    /** @type {{ model: K.Model, colors: Map<string, string> }[]} */ blocks,
    /** @type {'unite' | 'subtract'} */ kind,
) {
    const copies = blocks.map(({ model, colors }) => partBeside(part.geometry.copyOf(model), colors)),
        { model, colors } = await joined(copies),
        { q } = part,
        before = linesBeside(q),
        r = await combined(tx, part, model, kind, 'Copy', colors);
    await eraseMarks(tx, part, before);
    return r;
}

/** Some parts as one. They are joined in pairs, because a step takes the longer, the more the model holds. */
async function joined(/** @type {Part[]} */ parts) {
    let left = parts;
    while (left.length > 1) {
        for (let i = 1; i < left.length; i += 2) await putIn(ownTx(), left[i - 1], left[i]);
        left = left.filter((_, i) => i % 2 === 0);
    }
    return left[0];
}
const meets = ({ edges, faces }) => edges.length + faces.length > 0;
/** How many kernel steps of an edit changed a part. */
const stepsOn = (/** @type {Tx} */ tx, /** @type {Part} */ part) =>
    tx.steps.filter((step) => step.part === part).length;

/** Loose shapes to copy, as `piecesOf` gives them, where each opening, and each part that stands out, comes with its block. */
async function piecesToCopy(/** @type {Part} */ part, faces, edges) {
    const blocks = await blocksOf(part, partsOfSolids(part.q, faces)),
        own = new Set(blocks.flatMap((block) => [...block.faces, ...block.lines])),
        [otherFaces, otherEdges] = [faces, edges.map((id) => part.q.edgeIdOf(id))].map((ids) =>
            ids.filter((id) => !own.has(id)),
        ),
        pieces = otherFaces.length + otherEdges.length ? await piecesOf(part, otherFaces, otherEdges) : [];
    for (const block of blocks) {
        const [piece] = await piecesOf(part, block.faces, []);
        pieces.push({ ...piece, block });
    }
    return pieces;
}
/** The block of a piece at a place to which the piece is copied, the `copy`-th. */
async function placedBlock(/** @type {Part} */ { geometry }, piece, /** @type {THREE.Matrix4} */ matrix, copy) {
    const solids = [],
        box = new THREE.Box3();
    for (const { model, colors, sides, isOpening } of /** @type {Block} */ (piece.block).solids) {
        const placedModel = await bake(geometry.copyOf(model), matrix),
            q = K.query(placedModel);
        solids.push({
            model: placedModel,
            q,
            colors,
            sides,
            isOpening,
            spots: spotsOn(q),
            wide: wideBoxOf(q),
            box: boxOf(q),
        });
        box.union(boxOf(q));
    }
    return { piece, copy, solids, box };
}
/** @typedef {Awaited<ReturnType<typeof placedBlock>>} PlacedBlock */
/** @typedef {PlacedBlock['solids'][number]} PlacedSolid */
/** A point on each face of the solids of a model, the direction in which the face looks there, and a box around its lines. */
const spotsOn = (/** @type {Part['q']} */ q) =>
    solidsOf(q).flatMap((faces) =>
        faces.flatMap((id) => {
            const point = pointOn(q, id),
                box = boxAround(linesOf(q, id).flatMap((e) => q.edgePolyline(e))).expandByScalar(1e-6);
            return point ? [{ id, point, normal: vec(q.tangentPlane(id, arr(point)).normal), box }] : [];
        }),
    );
/** @typedef {ReturnType<typeof spotsOn>[number]} Spot */
/** The faces of a model, given by their `spots`, that have a place in common with a side of a placed solid, given by its own. */
function facesOnSide(
    /** @type {Part['q']} */ q,
    /** @type {Spot[]} */ spots,
    /** @type {PlacedSolid} */ solid,
    /** @type {Spot} */ side,
) {
    const turn = solid.isOpening ? -1 : 1, // the sides of an opening look into the solid around it
        // a point can lie on the edge of a face that is square to its own
        isAt = (/** @type {Part['q']} */ ownQ, id, /** @type {Spot} */ { point, normal }) =>
            isOnFace(ownQ, point, [id]) && vec(ownQ.tangentPlane(id, arr(point)).normal).dot(normal) * turn > 0.9,
        isOn = (/** @type {Spot} */ spot) =>
            (solid.wide.containsPoint(spot.point) && isAt(solid.q, side.id, spot))
            || (spot.box.containsPoint(side.point) && isAt(q, spot.id, side));
    return spots.filter(isOn).map(({ id }) => id);
}
/** Whether a face lies as a whole on some placed solids, or on the one face of them that is named. */
function isOnSolids(
    /** @type {Part['q']} */ q,
    faceId,
    /** @type {Pick<PlacedSolid, 'q' | 'wide'>[]} */ solids,
    faceIds = undefined,
) {
    const points = linesOf(q, faceId).flatMap((id) => [0, 0.5, 1].map((t) => vec(q.edgePointAt(id, t))));
    return points.every((p) =>
        solids.some(
            (solid) =>
                solid.wide.containsPoint(p)
                && (isOnFace(solid.q, p, faceIds)
                    || (faceIds ?? solid.q.faceIds()).some((f) =>
                        linesOf(solid.q, f).some((e) => passes(solid.q, e, p)),
                    )),
        ),
    );
}
/** Whether all that a block is copied for is there already: faces that fill each of its sides, and go no further. */
const isBlockThere = (/** @type {Part['q']} */ q, /** @type {PlacedBlock} */ { solids }, /** @type {Spot[]} */ spots) =>
    solids.every((solid) =>
        solid.sides.every((id) => {
            const side = solid.spots.find((spot) => spot.id === id),
                faces = side ? facesOnSide(q, spots, solid, side) : [],
                area = areaOf(solid.q, [id]);
            return (
                Math.abs(areaOf(q, faces) - area) < 1e-6 * area
                && faces.every((face) => isOnSolids(q, face, [solid], [id]))
            );
        }),
    );
/** Some blocks in as few lots as it takes, so that no two of a lot meet: one step takes a whole lot. */
function lotsOf(/** @type {PlacedBlock[]} */ blocks) {
    const lots = /** @type {PlacedBlock[][]} */ ([]);
    for (const block of blocks) {
        const fits = (b) => !b.box.intersectsBox(block.box),
            lot = lots.find((some) => some.every(fits));
        if (lot) lot.push(block);
        else lots.push([block]);
    }
    return lots;
}
/**
 * Cut the openings of a lot into the solids on which they land, and join what stands out with them. Resolves to the blocks for
 * which that cannot be: in the air, or where the kernel refuses it. Such a block alone is taken back, as a whole.
 */
async function bringLot(/** @type {Tx} */ tx, /** @type {Part} */ part, /** @type {PlacedBlock[]} */ lot) {
    const q = part.q,
        mark = tx.steps.length,
        before = spotsOn(q),
        solids = lot.flatMap((block) => block.solids);
    const bring = async () => {
        for (const isOpening of [true, false]) {
            const some = solids.filter((solid) => solid.isOpening === isOpening),
                most = solidsOf(q).length,
                volume = volumeIn(q);
            if (!some.length) continue;
            await combineBlocks(tx, part, some, isOpening ? 'subtract' : 'unite');
            if (Math.abs(volumeIn(q) - volume) < 1e-9 * volume) return false;
            // what stands out and touches no solid would be one of its own
            if (!isOpening && solidsOf(q).length > most) return false;
        }
        return solids.every(cameIn(q, before));
    };
    if (await refusedAsNull(bring)) return [];
    tx.rewind(mark);
    if (lot.length === 1) return lot;
    const left = [];
    for (const block of lot) left.push(...(await bringLot(tx, part, [block])));
    return left;
}
/**
 * Tells of a placed solid whether it came into a model: its middle is air now, or solid, and a face on it is new, or reaches
 * elsewhere than `before`. A face that only touches it stays as it was.
 */
function cameIn(/** @type {Part['q']} */ q, /** @type {Spot[]} */ before) {
    const old = new Map(before.map((spot) => [spot.id, spot])),
        isFar = (/** @type {THREE.Vector3} */ a, /** @type {THREE.Vector3} */ b) => a.distanceTo(b) > 1e-6,
        isNew = (/** @type {Spot} */ { id, box }) => {
            const was = old.get(id)?.box;
            return !was || isFar(was.min, box.min) || isFar(was.max, box.max);
        },
        spots = spotsOn(q),
        faces = spots.map(({ id }) => id),
        changed = spots.filter(isNew);
    return (/** @type {PlacedSolid} */ solid) => {
        const middle = pointInside(solid.q, solid.q.faceIds());
        return (
            (!middle || (q.classifyPointInBody(middle, faces) === 'in') !== solid.isOpening)
            && solid.spots.some((side) => facesOnSide(q, changed, solid, side).length)
        );
    };
}
/**
 * The faces on some blocks: those that lie on one as a whole, and the larger ones. `there` names the faces before the blocks came:
 * one of these can only be a side of them.
 */
function facesOnBlocks(
    /** @type {Part['q']} */ q,
    /** @type {PlacedBlock[]} */ blocks,
    /** @type {Set<string>} */ there,
) {
    const spots = blocks.length ? spotsOn(q) : [],
        whole = /** @type {Set<string>} */ (new Set()),
        larger = /** @type {Set<string>} */ (new Set());
    for (const { solids } of blocks) {
        const facesOf = (/** @type {PlacedSolid} */ solid, /** @type {Spot} */ side) =>
                facesOnSide(q, spots, solid, side).filter((id) => solid.sides.includes(side.id) || !there.has(id)),
            faces = solids.flatMap((solid) => solid.spots.flatMap((side) => facesOf(solid, side)));
        for (const id of faces) (isOnSolids(q, id, solids) ? whole : larger).add(id);
    }
    return { whole, larger };
}
/**
 * The faces of some blocks in the model that they came into. Where a copy runs into another opening, its own faces are no opening,
 * so those of the whole are found.
 */
async function facesBrought(
    /** @type {Part} */ part,
    /** @type {PlacedBlock[]} */ blocks,
    /** @type {Set<string>} */ there,
) {
    const q = part.q,
        { whole, larger } = facesOnBlocks(q, blocks, there),
        solids = blocks.flatMap((block) => [...block.solids, .../** @type {Block} */ (block.piece.block).solids]),
        ends = solids.flatMap(endsOn),
        hasOpening = solids.some(({ isOpening }) => isOpening);
    for (const { faces, solid } of facesInSolids(q, [...whole, ...larger])) {
        const rims = rimsOf(q, faces, solid);
        if (!faces.some((id) => larger.has(id)) && rims?.length && tieRims(q, rims)) continue;
        const corners = [...new Set([...solid].flatMap((id) => q.face(id).outline))].map((v) => vec(q.position(v))),
            isBeyond = (id) =>
                ends.some((plane) => facesIn(q, plane, [id]).length) || (hasOpening && isOutside(q, id, corners)),
            all = facesFrom(q, faces, (id) => solid.has(id) && !isBeyond(id));
        if (await blockOf(part, { faces: all, solid })) for (const id of all) whole.add(id);
    }
    return [...whole];
}
/** The planes in which the sides of a closed solid end. */
function endsOn({ model, sides }) {
    const q = K.query(model);
    return q.faceIds().flatMap((id) => (sides.includes(id) ? [] : (planeUnder(q, id) ?? [])));
}
/** Whether all of a solid, given by its corners, lies behind one of its flat faces. No side of an opening is such a face. */
function isOutside(/** @type {Part['q']} */ q, faceId, /** @type {THREE.Vector3[]} */ corners) {
    const plane = planeUnder(q, faceId);
    return !!plane && corners.every((p) => p.clone().sub(plane.point).dot(plane.normal) < 1e-6);
}
/**
 * Bring the openings among some pieces into a part once for each matrix, and what stands out. Resolves to the blocks that are
 * `left` to come as open shapes, and to a function that finds the faces of the others with their lines.
 */
async function bringBlocks(/** @type {Tx} */ tx, /** @type {Part} */ part, pieces, matrices, tooMany) {
    const q = part.q,
        there = new Set(q.faceIds()),
        spots = pieces.length ? spotsOn(q) : [],
        same = /** @type {PlacedBlock[]} */ ([]),
        left = /** @type {PlacedBlock[]} */ ([]),
        waiting = /** @type {PlacedBlock[]} */ ([]);
    for (const [copy, matrix] of matrices.entries())
        for (const piece of pieces) {
            const block = await placedBlock(part, piece, matrix, copy);
            if (isBlockThere(q, block, spots)) same.push(block);
            else if (meets(near(q, block.box))) waiting.push(block);
            else left.push(block);
        }
    const before = stepsOn(tx, part),
        lots = lotsOf(waiting);
    for (const [i, lot] of lots.entries()) {
        left.push(...(await bringLot(tx, part, lot)));
        const room = Math.floor((part.geometry.undoable(part.id) * (i + 1)) / (stepsOn(tx, part) - before || 1));
        if (lots.length > room) throw tooMany(lots[room][0].copy);
    }
    const find = async () => {
        const faces = await facesBrought(part, [...same, ...waiting.filter((b) => !left.includes(b))], there);
        return { faces, edges: faces.flatMap((id) => linesOf(q, id)) };
    };
    return { left, find };
}
/**
 * How many of some copies fit into what undo can take back, after the steps that were `taken`. Each piece that is to be drawn
 * counts as many steps as it took in the first copy that drew it, by `needs`. Before that it counts the fewest that it can need,
 * because a line that is there already needs none. With more lines than undo takes back a piece never fits. So a count that is
 * too large is refused before most of it is drawn, which takes long.
 */
function fitting(
    /** @type {Part} */ part,
    /** @type {Placed[][]} */ copies,
    /** @type {Map<number, number>} */ needs,
    taken,
) {
    const limit = part.geometry.undoable(part.id),
        stepsOf = (/** @type {Placed} */ piece, i) => {
            if (piece.isSolid || !isDrawn(part.q, piece, near(part.q, piece.box))) return 0;
            const { length } = piece.strokes;
            return needs.get(i) ?? (length > limit ? length : Math.min(length, 2));
        };
    let steps = taken;
    const last = copies.findIndex((pieces) => {
        for (const [i, piece] of pieces.entries()) steps += stepsOf(piece, i);
        return steps > limit;
    });
    return last < 0 ? copies.length : last;
}
/**
 * Bring loose shapes into a part once for each matrix. A solid stays one of its own, as one does that is moved there. A flat
 * piece, or a line, that lands on something is drawn there again (workaround 17). Any other open shape that meets something is
 * moved there, which cuts what it meets. What meets nothing waits, and all of it comes in with one step. A piece with a block
 * comes first, and cuts a solid or joins it, so that what stands in an opening is not cut with it.
 * Resolves to functions that find what came, once the edit is through. `tooMany` makes the refusal when this takes more steps
 * than undo can take back, from how many copies fit.
 */
async function bringIn(/** @type {Tx} */ tx, /** @type {Part} */ part, pieces, matrices, tooMany) {
    const copies = /** @type {Placed[][]} */ ([]),
        [blocks, others] = [true, false].map((has) => pieces.filter((piece) => !!piece.block === has)),
        { left, find } = await bringBlocks(tx, part, blocks, matrices, tooMany),
        finds = /** @type {(() => any)[]} */ ([find]);
    let waiting = /** @type {Placed[]} */ ([]);
    for (const [i, matrix] of matrices.entries()) {
        const copy = [];
        for (const piece of [...others, ...left.filter((b) => b.copy === i).map((b) => b.piece)])
            copy.push(await placed(part, piece, matrix));
        copies.push(copy);
    }
    const needs = new Map(),
        taken = () => stepsOn(tx, part),
        refuseTooMany = (done) => {
            const fit = done + fitting(part, copies.slice(done), needs, taken());
            if (fit < copies.length) throw tooMany(fit);
        };
    refuseTooMany(0);
    const there = (ids) => ids.filter((id) => part.q.kindOf(id));
    const letIn = async () => {
        if (!waiting.length) return;
        const { faces, edges } = await putIn(tx, part, await joined(waiting.map((piece) => piece.part)));
        const lines = edges.filter((id) => part.q.edge(id).wire);
        waiting = [];
        finds.push(() => ({ faces: there(faces), edges: there(lines) }));
    };
    const bringOpen = async (/** @type {Placed} */ piece, i) => {
        if (waiting.some(({ box }) => box.intersectsBox(piece.box))) await letIn();
        const neighbors = near(part.q, piece.box);
        if (!meets(neighbors)) waiting.push(piece);
        else if (isDrawn(part.q, piece, neighbors)) {
            const before = tx.steps.length;
            await drawOn(tx, part, piece, neighbors);
            if (!needs.has(i)) needs.set(i, tx.steps.length - before);
            finds.push(() => foundOf(part.q, piece));
        } else {
            const { faces } = await moveIn(tx, part, piece);
            finds.push(() => ({ faces: there(faces), edges: [] }));
        }
    };
    for (const [i, copy] of copies.entries()) {
        const known = needs.size;
        for (const [k, piece] of copy.entries()) {
            if (piece.isSolid) waiting.push(piece);
            else await bringOpen(piece, k);
        }
        if (taken() > part.geometry.undoable(part.id)) throw tooMany(i);
        if (needs.size > known) refuseTooMany(i + 1);
    }
    await letIn();
    return finds;
}

/**
 * Move loose shapes of which all faces are chosen, where one of them lands on something that a copy would be drawn on. They are
 * taken out, and come in like a copy, because a face that is moved onto another one lies there twice (workaround 17). A line
 * that hangs on them and is not chosen follows with that end alone. A loose line alone divides where it is moved, so the
 * kernel moves it, and it stays a line of its own on an edge. Resolves to the functions that find the shapes, or to null
 * with nothing changed: then the kernel can move them.
 */
async function bringAlong(/** @type {Tx} */ tx, /** @type {Part} */ part, ids, /** @type {THREE.Matrix4} */ matrix) {
    const q = part.q,
        named = new Set(ids.map((id) => q.edgeIdOf(id) ?? id)),
        bodies = bodiesWith(q, named),
        open = bodies.filter((b) => b.faceIds.length && !isAllSolid(q, b)),
        isHanging = (id) => !named.has(id) && !q.edge(id).faceIds.length,
        isChosen = (b) =>
            b.faceIds.every((id) => named.has(id)) && !(b.faceIds.length ? [] : b.edgeIds).some(isHanging);
    if (!open.length || !bodies.every(isChosen)) return null;
    const facesAll = (some) => some.flatMap((b) => b.faceIds),
        linesAll = (some) => some.flatMap((b) => b.edgeIds).filter((id) => !isHanging(id)),
        own = new Set(bodies.flatMap((b) => [...b.faceIds, ...b.edgeIds]));
    if (!(await landsOn(part, await piecesOf(part, facesAll(open), linesAll(open)), matrix, own))) return null;
    const [faces, lines] = [facesAll(bodies), linesAll(bodies)],
        pieces = await piecesOf(part, faces, lines),
        joints = jointsOf(q, lines, bodies.flatMap((b) => b.edgeIds).filter(isHanging));
    await eraseLoose(tx, part, faces, lines);
    // two hanging lines in a row became one (workaround 12), which has no corner to move
    if (!joints.every((id) => q.kindOf(id))) throw new Refusal(HANGING);
    if (joints.length)
        await tx.k(part, 'transform', (m) =>
            K.transformEntities(m, { entityIds: joints, matrix: kmat(matrix) }, { bend: 'fold' }),
        );
    return bringIn(tx, part, pieces, [matrix], () => new Refusal(TOO_MANY_LINES));
}
const HANGING =
    'Two lines that go straight on from each other hang on a corner of that, and would become one. Select them too, and move all of it.';
/** The corners where some lines meet any of others. */
function jointsOf(/** @type {Part['q']} */ q, lines, others) {
    const corners = (some) => new Set(some.flatMap((id) => [q.edge(id).start, q.edge(id).end])),
        here = corners(lines);
    return [...corners(others)].filter((id) => here.has(id));
}
/** Whether any of some open pieces comes to a place where it is to be drawn on something other than the shapes in `own`. */
async function landsOn(
    /** @type {Part} */ part,
    pieces,
    /** @type {THREE.Matrix4} */ matrix,
    /** @type {Set<string>} */ own,
) {
    const others = (ids) => ids.filter((id) => !own.has(id));
    for (const piece of pieces) {
        const there = await placed(part, piece, matrix),
            { faces, edges } = near(part.q, there.box);
        if (isDrawn(part.q, there, { faces: others(faces), edges: others(edges) })) return true;
    }
    return false;
}

/** Whether a face lies in the plane of a flat face. */
function inPlaneOf(/** @type {Part['q']} */ q, face, faceId) {
    const normal = vec(face.normal),
        from = vec(q.position(face.outline[0])),
        g = q.face(faceId);
    return (
        g.flat
        && !!g.normal
        && Math.abs(vec(g.normal).dot(normal)) > 1 - 1e-9
        && g.outline.every((v) => Math.abs(vec(q.position(v)).sub(from).dot(normal)) < 1e-6)
    );
}
/** The faces on the other side of some edges of a face. */
const facesOver = (/** @type {Part['q']} */ q, faceId, edgeIds) =>
    [...new Set(edgeIds.flatMap((id) => q.edge(id).faceIds))].filter((id) => id !== faceId);
/**
 * Where a straight edge, given by its place, lies on the line through a point: from where to where along it. Null when it does not.
 * @returns {[number, number] | null}
 */
function spanOn(/** @type {THREE.Vector3[]} */ place, point, along) {
    const ends = place.map((p) => p.clone().sub(point));
    if (ends.length < 2 || ends.some((p) => p.clone().cross(along).length() > 1e-6)) return null;
    const [a, b] = ends.map((p) => p.dot(along));
    return [Math.min(a, b), Math.max(a, b)];
}
/** Whether the line in the place `here` lies on none of those in `places`. */
function isNewTo(/** @type {THREE.Vector3[][]} */ places, /** @type {THREE.Vector3[]} */ here) {
    const [a, b = a] = here,
        middle = a.clone().lerp(b, 0.5);
    return !places.some(
        ([c, d = c]) => middle.distanceTo(c) + middle.distanceTo(d) < c.distanceTo(d) + (d === c ? 1e-6 : 1e-9),
    );
}
const overlap = (/** @type {number[]} */ [a, b], /** @type {number[]} */ [c, d]) => [Math.max(a, c), Math.min(b, d)];
/** Whether two edges lie on each other for some length, or for all of it where one is curved. */
function liesAlong(/** @type {THREE.Vector3[]} */ [from, to], /** @type {THREE.Vector3[]} */ other) {
    if (!to) return isMadeOf([from], [other]);
    const length = to.distanceTo(from),
        span = spanOn(other, from, to.clone().sub(from).normalize());
    if (!span) return false;
    const [low, high] = overlap([0, length], span);
    return high - low > 1e-6;
}
/** The faces at the edges of a face, and also those whose edges only lie on one that no other face has. */
function facesAt(/** @type {Part['q']} */ q, faceId) {
    const lines = linesOf(q, faceId),
        alone = lines.filter((id) => q.edge(id).faceIds.length === 1).map((id) => placeOf(q, id)),
        others = alone.length ? q.edgeIds().filter((id) => !lines.includes(id)) : [],
        along = others.filter((id) => {
            const place = placeOf(q, id);
            return alone.some((own) => liesAlong(own, place));
        });
    return facesOver(q, faceId, [...lines, ...along]);
}
/** How many solids a model may have once an open face is pushed: the new one is one with each that has a wall beside it. */
function solidsAfter(/** @type {Part['q']} */ q, faceId, distance) {
    const f = q.face(faceId),
        up = vec(f.normal).multiplyScalar(Math.sign(distance)),
        from = vec(q.position(f.outline[0])),
        rises = (v) => vec(q.position(v)).sub(from).dot(up) > 1e-6,
        isWall = (g) => (!g.flat || Math.abs(vec(g.normal).dot(up)) < 1e-6) && g.outline.some(rises),
        solids = solidsOf(q),
        walls = solids.length ? facesAt(q, faceId).filter((id) => isWall(q.face(id))) : [];
    return solids.filter((solid) => !walls.some((id) => solid.includes(id))).length + 1;
}
/** The face that a face became a part of in an edit, or itself. `named` picks the ids in a line of the answer that can name it. */
const partOf = (r, faceId, named = (/** @type {any} */ b) => b.from) =>
    r.became.faces.find((b) => b.kind !== 'removed' && b.face !== faceId && named(b)?.includes(faceId))?.face ?? faceId;
/** Whether a pushed face is in a closed part, and became one with the solids beside it, so that there are no more than `most`. */
function isSolidAt(/** @type {Part['q']} */ q, faceId, most = Infinity) {
    const body = q.kindOf(faceId) === 'face' ? q.bodyOf(faceId) : null;
    return !!body && closedFaces(q, body).has(faceId) && (most === Infinity || solidsOf(q).length <= most);
}

/** What `work` resolves to, or null when the kernel refuses it: then there is another way to try. */
const refusedAsNull = (work) =>
    work().catch((e) => {
        if (e instanceof Refusal) return null;
        throw e;
    });

/** A solid that stands on a square around a point, `length` along a direction. */
async function pinAt(/** @type {Part} */ { geometry }, at, along, length, reach) {
    const model = geometry.newModel(),
        [u, v] = across(along).map((d) => d.multiplyScalar(reach)),
        corners = [u.clone().add(v), u.clone().sub(v), u.clone().add(v).negate(), v.clone().sub(u)];
    must(
        await K.draw.rectangle(model, { corners: /** @type {any} */ (corners.map((c) => arr(c.add(at)))) }),
        'Push/Pull',
    );
    const q = K.query(model),
        [faceId] = q.faceIds(),
        distance = vec(q.face(faceId).normal).dot(along) * length;
    must(await K.offset(model, { mode: 'push', faceIds: [faceId], distance }), 'Push/Pull');
    return model;
}
/**
 * The lines at the corners of a face along which two walls only touch, each as its lower end and its length: two straight
 * edges lie on each other there.
 */
function touchingLines(/** @type {Part['q']} */ q, corners, along) {
    return corners.flatMap((corner) => {
        const spans = q
            .edgeIds()
            .map((id) => spanOn(placeOf(q, id), corner, along))
            .filter((span) => span !== null);
        return spans
            .flatMap((span, i) => spans.slice(i + 1).map((other) => overlap(span, other)))
            .filter(([low, high]) => high - low > 1e-6)
            .map(([low, high]) => ({ at: corner.clone().addScaledVector(along, low), length: high - low }));
    });
}
/** The kernel's own ways to push a face. */
const offsetBy =
    (/** @type {'push' | 'wall'} */ mode) =>
    async (/** @type {Tx} */ tx, /** @type {Part} */ part, faceId, distance, most = Infinity) => {
        const r = await tx.k(part, 'pushFace', (m) => K.offset(m, { mode, faceIds: [faceId], distance })),
            isKept = part.q.kindOf(faceId) === 'face',
            face = isKept && mode === 'push' ? faceId : partOf(r, faceId);
        // `wall` leaves the face as the bottom, and the new top has its paint too
        if (isKept && face !== faceId && part.colors.has(faceId)) tx.setColors(part, (map) => map.delete(faceId));
        return { face, raised: !!r.created?.faces?.length, solid: isSolidAt(part.q, face, most) };
    };
/**
 * The pins that join what only touches along a line at the corners of a pushed face. Of each also what stands out of the
 * model and of the solid that comes in.
 */
async function pinsFor(/** @type {Part} */ part, face, corners, distance, box) {
    const q = K.query(box),
        along = vec(face.normal).multiplyScalar(Math.sign(distance)),
        reach = Math.min(...q.edgeIds().map((id) => q.edgeLength(id))) / 100,
        pins = [];
    for (const { at, length } of touchingLines(part.q, corners, along)) {
        const pin = await pinAt(part, at, along, length, reach),
            outside = pin.clone();
        const cuts = [];
        for (const other of [part.model.clone(), box]) cuts.push(await K.subtract(outside, { other }));
        if (cuts.every((r) => r.ok)) pins.push({ pin, outside }); // refused when nothing stands out: then no pin is needed
    }
    return pins;
}
/**
 * Push a copy of a face alone, and put the solid that it makes in the place of an open face, or on a face of a solid.
 * `unite` refuses a model without a solid, and there `insert` takes the solid in.
 * Workaround 13: `unite` leaves the solid apart, or loses it, where it fills the corner between two solids that touch only
 * along a line. So a thin pin joins those two first, and what stands out of it is cut off again.
 */
async function pushApart(/** @type {Tx} */ tx, /** @type {Part} */ part, faceId, distance, most = Infinity) {
    const q = part.q,
        color = part.colors.get(faceId),
        f = q.face(faceId),
        corners = f.outline.map((v) => vec(q.position(v))),
        { model: box } = must(K.extract(part.model, { entityIds: [faceId] }), 'Push/Pull'),
        [copy] = K.query(box).faceIds();
    must(await K.offset(box, { mode: 'push', faceIds: [copy], distance }), 'Push/Pull');
    if (!isSolidAt(q, faceId)) await eraseLoose(tx, part, [faceId], []);
    const mark = tx.steps.length,
        own = new Map(color ? [[copy, color]] : []);
    /** Resolves to the pushed face. */
    const take = async (/** @type {'unite' | 'insert'} */ verb, other, colors) => {
        const there = new Set(q.faceIds()),
            r = await tx.k(
                part,
                'combine',
                (m) => (verb === 'unite' ? K.unite(m, { other }) : K.insert(m, { other })),
                verb,
            );
        tx.takeColors(part, there, r, colors);
        return !there.has(copy) && q.kindOf(copy) === 'face' ? copy : partOf(r, copy, (b) => b.fromOther ?? b.from);
    };
    const pinned = async () => {
        const pins = await pinsFor(part, f, corners, distance, box);
        for (const { pin } of pins) await take('unite', pin, new Map());
        const face = await take('unite', box, own);
        for (const { outside } of pins)
            await tx.k(part, 'combine', (m) => K.subtract(m, { other: outside }), 'subtract');
        return face;
    };
    for (const way of solidsOf(q).length ? [() => take('unite', box, own), pinned] : []) {
        const face = await refusedAsNull(() => keepLines(tx, part, way));
        if (face && isSolidAt(q, face, most)) return { face, raised: true, solid: true };
        tx.rewind(mark);
    }
    const face = await take('insert', box, own);
    return { face, raised: true, solid: isSolidAt(q, face) };
}
/** The ways to push a face. Each resolves to the `face` that moved, whether new walls were `raised`, and whether it is part of a `solid`. */
const PUSHES = { push: offsetBy('push'), wall: offsetBy('wall'), apart: pushApart };
/**
 * The names of the ways to push an open face, the likeliest first, by what it has at its edges: solids, and open faces in its
 * plane or not.
 * Workaround 1: the kernel's mode `push` makes no bottom where an open face stays at an edge, and its mode `wall`, which does,
 * is refused where a solid stands at one.
 */
function waysToPush(/** @type {Part['q']} */ q, solid, faceId) {
    const f = q.face(faceId),
        beside = facesOver(q, faceId, linesOf(q, faceId)),
        open = beside.filter((g) => !solid.has(g));
    if (!f.flat) return ['push'];
    if (!open.length) return ['push', 'apart'];
    if (open.length < beside.length) return ['apart', 'push'];
    return open.some((g) => inPlaneOf(q, f, g)) ? ['wall', 'apart', 'push'] : ['push', 'wall', 'apart'];
}
const volumeIn = (/** @type {ReturnType<typeof K.query>} */ q) => q.massProperties()?.volume ?? 0;
/** The most that a push of a flat face into its solid takes out: the face times the depth. Infinity when a face beside it leans. */
function mostTaken(/** @type {Part['q']} */ q, faceId, distance) {
    const f = q.face(faceId),
        isUpright = (id) => {
            const g = q.face(id);
            const turn = g.flat && g.normal ? vec(g.normal).dot(vec(f.normal)) : 0.5;
            return Math.abs(turn - Math.round(turn)) < 1e-9;
        };
    if (!f.flat || distance >= 0 || !facesOver(q, faceId, linesOf(q, faceId)).every(isUpright)) return Infinity;
    return q.massProperties({ faceIds: [faceId] }).area * -distance * (1 + 1e-6);
}
/** Cut out of the model what a push of a copy of a face makes. */
async function cutApart(/** @type {Tx} */ tx, /** @type {Part} */ part, faceId, distance) {
    const { model: box } = must(K.extract(part.model, { entityIds: [faceId] }), 'Push/Pull');
    must(await K.offset(box, { mode: 'push', faceIds: K.query(box).faceIds(), distance }), 'Push/Pull');
    const there = new Set(part.q.faceIds()),
        r = await keepLines(tx, part, () => tx.k(part, 'combine', (m) => K.subtract(m, { other: box }), 'subtract'));
    tx.takeColors(part, there, r, new Map());
    return { face: partOf(r, faceId), raised: true, solid: true };
}
/**
 * Push a face of a solid. Outward, that makes no new solid.
 * Workaround 13: a push too leaves what fills a corner apart, so then the same is made as a solid of its own.
 * Workaround 15: the kernel's cutter reaches beyond the wall, and cuts into a narrower solid that stands at the back of it.
 * So when more is gone than the face times the depth, the same is cut out as a solid of its own.
 */
async function pushSolid(/** @type {Tx} */ tx, /** @type {Part} */ part, faceId, distance) {
    const q = part.q,
        mark = tx.steps.length,
        most = q.face(faceId).flat && distance > 0 ? solidsOf(q).length : Infinity,
        isMore = () => most < Infinity && solidsOf(q).length > most;
    const limit = mostTaken(q, faceId, distance),
        volume = limit < Infinity ? volumeIn(q) : 0,
        plain = () => PUSHES.push(tx, part, faceId, distance),
        pushed = await plain();
    if (limit < Infinity && volume - volumeIn(q) > limit) {
        tx.rewind(mark);
        return cutApart(tx, part, faceId, distance);
    }
    if (!isMore()) return pushed;
    tx.rewind(mark);
    const joined = await refusedAsNull(() => pushApart(tx, part, faceId, distance, most));
    if (joined?.solid && !isMore()) return joined;
    tx.rewind(mark);
    return plain();
}
/** Push a face in the first of its ways that gives a solid. Resolves to the `face` that moved, and to whether the shape is `open`. */
async function pushOneWay(/** @type {Tx} */ tx, /** @type {Part} */ part, faceId, distance) {
    const q = part.q,
        body = q.bodyOf(faceId),
        was = body && closedFaces(q, body),
        mark = tx.steps.length;
    if (!was || was.has(faceId)) {
        const { face, solid } = was
            ? await pushSolid(tx, part, faceId, distance)
            : await PUSHES.push(tx, part, faceId, distance);
        return { face, open: !solid && !!q.bodyOf(face) }; // a face can be gone, as the bottom of a hole that goes through
    }
    const most = solidsAfter(q, faceId, distance);
    for (const way of waysToPush(q, was, faceId)) {
        const made = await refusedAsNull(() => PUSHES[way](tx, part, faceId, distance, most));
        if (made?.solid || (made && !made.raised && q.kindOf(made.face))) return { face: made.face, open: false };
        tx.rewind(mark);
    }
    return { face: (await PUSHES.push(tx, part, faceId, distance)).face, open: true };
}
/** Erase lines that only divide planes, each of which becomes one face. False, and nothing erased, when the kernel takes more. */
async function joinAcross(/** @type {Tx} */ tx, /** @type {Part} */ part, edgeIds) {
    const q = part.q,
        mark = tx.steps.length,
        free = new Set(edgeIds),
        found = new Set();
    let expected = q.counts().faceCount;
    for (const id of free) {
        const faces = facesAcross(q, id, free).filter((f) => !found.has(f));
        for (const f of faces) found.add(f);
        expected -= Math.max(0, faces.length - 1);
    }
    const erased = await refusedAsNull(() => tx.k(part, 'erase', (m) => K.erase(m, { entityIds: edgeIds })));
    if (erased && q.counts().faceCount === expected) return true;
    tx.rewind(mark);
    return false;
}
/**
 * The line between two faces at one height goes. The kernel sees to it, but leaves a curved one, at the top and at the bottom
 * (workaround 14). So those are erased that lie where a curved edge of the face was, or where it is now, with the straight
 * ones between the same two faces.
 */
async function joinLevel(/** @type {Tx} */ tx, /** @type {Part} */ part, face, middles) {
    const q = part.q;
    const isLeft = (id) => {
        const [middle, end] = placeOf(q, id);
        return !end && middles.some((p) => p.distanceTo(middle) < 1e-6) && divides(q, id);
    };
    let whole = face;
    for (const id of q.edgeIds().filter(isLeft)) {
        const faces = q.edge(id)?.faceIds ?? [];
        if (faces.length < 2) continue;
        const between = linesOf(q, faces[0]).filter((line) => q.edge(line).faceIds.includes(faces[1]));
        if ((await joinAcross(tx, part, between)) && faces.includes(whole))
            whole = faces.find((f) => q.kindOf(f) === 'face') ?? whole;
    }
    return whole;
}
/** The straight lines of the shapes that hold more than a solid, each as its place, and which of them are loose. */
function linesBeside(/** @type {Part['q']} */ q) {
    const ids = q.bodies().flatMap((b) => (isAllSolid(q, b) ? [] : b.edgeIds)),
        placesOf = (/** @type {string[]} */ some) =>
            some.filter((id) => q.edge(id).curve === 'line').map((id) => placeOf(q, id));
    return { all: placesOf(ids), loose: placesOf(ids.filter((id) => q.edge(id).wire)) };
}
/**
 * Workaround 15: a push that cuts down to an open face leaves the end of the kernel's cutter on it, as lines. So each straight
 * line goes that now divides open faces and lies on none of the lines `before`. Not by its id: one that the cut crossed is in
 * parts with new ids, and becomes whole again. Of a loose line there the cutter takes a part away, so that is drawn again.
 */
async function eraseMarks(
    /** @type {Tx} */ tx,
    /** @type {Part} */ part,
    /** @type {ReturnType<typeof linesBeside>} */ before,
) {
    if (!before.all.length) return;
    const q = part.q;
    const marks = q.bodies().flatMap((body) => {
        const solid = isAllSolid(q, body) ? null : closedFaces(q, body),
            isMark = (id) =>
                q.edge(id).curve === 'line'
                && q.edge(id).faceIds.every((f) => !solid?.has(f))
                && divides(q, id)
                && isNewTo(before.all, placeOf(q, id));
        return solid ? body.edgeIds.filter(isMark) : [];
    });
    if (!marks.length || !(await joinAcross(tx, part, marks))) return;
    const there = q.edgeIds().map((id) => placeOf(q, id));
    for (const place of before.loose.filter((line) => !isMadeOf(line, there))) {
        const left = q.edgeIds().filter((id) => q.edge(id).wire && liesAlong(placeOf(q, id), place));
        await eraseLoose(tx, part, [], left);
        await tx.k(part, 'drawLine', (m) => K.draw.line(m, { points: place.map(arr) }));
    }
}
/**
 * Push a face so that it becomes one solid with the solids beside it, and leaves the open faces beside it in place (ADR-0050).
 * A push that only stretches the walls of an open shape is right as it is, and when no way gives a solid, the kernel's plain push stays.
 * The preview and the edit both call this, each with a part of its own, so what is shown is what is made.
 */
async function pushFace(/** @type {Tx} */ tx, /** @type {Part} */ part, faceId, distance) {
    const q = part.q,
        f = q.face(faceId),
        color = part.colors.get(faceId),
        lines = linesBeside(q),
        curved = f.flat ? linesOf(q, faceId).filter((id) => q.edge(id).curve !== 'line') : [],
        middles = curved.flatMap((id) => {
            const [middle] = placeOf(q, id);
            return [middle, middle.clone().addScaledVector(vec(f.normal), distance)];
        });
    const pushed = await pushOneWay(tx, part, faceId, distance),
        face = middles.length && !pushed.open ? await joinLevel(tx, part, pushed.face, middles) : pushed.face;
    await eraseMarks(tx, part, lines);
    // the face at the same height that it became one with can have given its own color
    if (color && q.kindOf(face) === 'face' && part.colors.get(face) !== color)
        tx.setColors(part, (map) => map.set(face, color));
    return { face, open: pushed.open };
}
/**
 * Where a push takes a face that lies deeper or higher than all that is beside it, as a raised floor does: a point inside it, and
 * its corners. Null for any other. A face that was drawn on a wall is pushed through to make an opening, so that needs no word.
 */
function endOf(/** @type {Part['q']} */ q, faceId, distance) {
    const f = q.face(faceId);
    if (!f.flat || facesOver(q, faceId, linesOf(q, faceId)).some((id) => inPlaneOf(q, f, id))) return null;
    const at = (/** @type {THREE.Vector3} */ p) => p.addScaledVector(vec(f.normal), distance),
        point = pointIn(q, faceId);
    return point && { point: at(point), corners: f.outline.map((v) => at(vec(q.position(v)))) };
}
/** Whether a push left nothing but the outline of its face there. Without the outline the whole part went, and nothing is open. */
const isOpening = (
    /** @type {Part['q']} */ q,
    /** @type {NonNullable<ReturnType<typeof endOf>>} */ { point, corners },
) => !isOnFace(q, point) && corners.every((p) => q.vertexIds().some((v) => p.distanceTo(vec(q.position(v))) < 1e-6));
/** What a push would make, as a part of its own. Throws the refusal that the push would meet. */
async function previewPush(/** @type {{ part: Part }} */ { part }, faceId, distance) {
    const copy = partFrom(adapter.geometry(), part.id, copyOf(part), part.colors);
    await pushFace(new Tx('Push/Pull', null, null), copy, faceId, distance);
    return copy;
}

const STRETCHED = 'This group is stretched, so';
/** Whether a push in a stretched group moves a face straight out, and so by the distance shown. */
function pushesStraight(c, face) {
    if (!face.flat) return false;
    const n = vec(face.normal);
    return (
        n
            .clone()
            .transformDirection(c.matrix)
            .dot(n.applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(c.matrix)))
        > 1 - 1e-9
    );
}
function warnUnevenInset(tx, c, face) {
    if (face.flat && !scalesEvenly(c.matrix, across(vec(face.normal))))
        tx.warn(`${STRETCHED} the offset is not the same on every side. Measure it with Tape.`);
}
/** Whether local points lie in the plane of a face, if that is there. */
function liesOn(/** @type {Part['q']} */ q, faceId, points) {
    const f = faceId && q.face(faceId);
    return (
        !f?.flat
        || points.every(
            (p) =>
                Math.abs(
                    vec(p)
                        .sub(vec(q.position(f.outline[0])))
                        .dot(vec(f.normal)),
                ) < 1e-6,
        )
    );
}

/**
 * Whether edges are the whole outer outline of one face.
 * @param {Part['q']} q
 */
function boundsFace(q, edgeIds) {
    const ends = edgeIds.flatMap((id) => {
        const e = q.edge(id);
        return e ? [e.start, e.end] : [];
    });
    return (q.edge(edgeIds[0])?.faceIds || []).some((f) => {
        const { outline, edgeIds: around } = q.face(f),
            ring = new Set(outline),
            own = new Set(around.map((e) => q.edgeIdOf(e)));
        return ring.size === edgeIds.length && ends.every((v) => ring.has(v)) && edgeIds.every((id) => own.has(id));
    });
}

/** The flat faces beside the solids of a model. */
function flatOnes(/** @type {Part['q']} */ q) {
    return shapesOf(q).flatMap((b) => {
        const closed = closedFaces(q, b);
        return b.faceIds.filter((id) => !closed.has(id) && q.face(id).flat && q.face(id).normal);
    });
}
/** The area of the flat faces beside the solids of a model. */
function flatArea(/** @type {Part['q']} */ q) {
    const faceIds = flatOnes(q);
    return faceIds.length ? q.massProperties({ faceIds }).area : 0;
}
/** The lines at which the flat faces beside the solids end, and which lie along another line that is not the same one. */
function doubleLines(/** @type {Part['q']} */ q) {
    const ends = flatOnes(q).flatMap((id) => linesOf(q, id).filter((line) => q.edge(line).faceIds.length === 1)),
        all = ends.length ? q.edgeIds().map((id) => ({ id, place: [placeOf(q, id)] })) : [],
        isDouble = (line, here) => all.some(({ id, place }) => id !== line && !isNewTo(place, here));
    return ends.filter((line) => isDouble(line, placeOf(q, line)));
}
/** What lies double in a plane: the length of the `doubleLines` there, and how many lines have the same two ends as another one. */
function doublesIn(/** @type {Part['q']} */ q, plane) {
    const endsOf = (id) => [q.edge(id).start, q.edge(id).end].map((v) => q.position(v)),
        isThere = (id) => endsOf(id).every((p) => isIn(plane, p)),
        nameOf = (p) => p.map((x) => x.toFixed(6)).join(),
        ends = q
            .edgeIds()
            .filter(isThere)
            .map((id) => endsOf(id).map(nameOf).sort().join(' ')),
        double = doubleLines(q).filter(isThere);
    return { length: double.reduce((sum, id) => sum + q.edgeLength(id), 0), twins: ends.length - new Set(ends).size };
}
/**
 * The flat faces beside the solids that end at a double line, apart from those in `known`: for each plane the sets of faces that
 * lines connect there.
 * @returns {string[][][]}
 */
function endingBeside(/** @type {Part['q']} */ q, /** @type {Set<string>} */ known) {
    const open = new Set(flatOnes(q)),
        levels = [];
    for (const first of new Set(doubleLines(q).flatMap((id) => (known.has(id) ? [] : q.edge(id).faceIds)))) {
        if (!open.delete(first)) continue; // it is in an earlier set
        const inPlane = new Set(facesIn(q, planeOfFace(q, first))),
            besideOf = (id) => linesOf(q, id).flatMap((line) => q.edge(line).faceIds),
            set = new Set([first]);
        for (const id of set) // it grows while it is read
            for (const beside of besideOf(id).filter((face) => inPlane.has(face) && open.delete(face))) set.add(beside);
        const level = levels.find(({ faces }) => faces.has(first)) ?? { faces: inPlane, sets: [] };
        if (!level.sets.length) levels.push(level);
        level.sets.push([...set]);
    }
    return levels.map(({ sets }) => sets);
}
/**
 * Lines that divide some flat faces so that no part has a hole with corners on one of `lines` in `other`: from two corners of each
 * to corners around it, if possible across no loose line, which that would divide too. A hole to which no two lines are free is
 * left out.
 */
function linesToHoles(
    /** @type {Part['q']} */ q,
    /** @type {string[]} */ faces,
    /** @type {Part['q']} */ other,
    /** @type {string[]} */ lines,
) {
    const found = [],
        cornersOf = (ring) => [...new Set(ring)].map((v) => vec(q.position(v))),
        isForIt = (corners) => corners.length > 1 && corners.some((p) => lines.some((id) => passes(other, id, p))),
        sideOf = (a, b, p, normal) => Math.sign(b.clone().sub(a).cross(p.clone().sub(a)).dot(normal)),
        crosses = (/** @type {THREE.Vector3[]} */ [a, b], /** @type {THREE.Vector3[]} */ [c, d], normal) =>
            sideOf(a, b, c, normal) * sideOf(a, b, d, normal) < 0
            && sideOf(c, d, a, normal) * sideOf(c, d, b, normal) < 0,
        isFree = (faceId, line, normal) =>
            !found.some((other) => crosses(line, other, normal))
            && Array.from({ length: 19 }, (_, i) => arr(line[0].clone().lerp(line[1], (i + 1) / 20))).every(
                (p) => q.classifyPointOnFace(faceId, p) === 'inside',
            ),
        loose = q.edgeIds().flatMap((id) => (q.edge(id).wire && q.edge(id).curve === 'line' ? [placeOf(q, id)] : []));
    for (const faceId of faces) {
        const { outline, holes } = q.face(faceId),
            normal = vec(q.face(faceId).normal),
            isAcross = (line) => loose.some((other) => crosses(line, other, normal)),
            reached = cornersOf(outline);
        for (const corners of holes.map(cornersOf).filter(isForIt)) {
            const ways = corners
                    .flatMap((from) => reached.map((to) => /** @type {const} */ ([from, to])))
                    .map((line) => ({ line, last: Number(isAcross(line)), length: line[0].distanceTo(line[1]) }))
                    .sort((a, b) => a.last - b.last || a.length - b.length)
                    .map(({ line }) => line),
                one = ways.find((line) => isFree(faceId, line, normal)),
                second = one && ways.find((line) => line[0] !== one[0] && isFree(faceId, line, normal));
            if (second) found.push(one, second);
            reached.push(...corners);
        }
    }
    return found;
}
/** Draw lines on flat faces, from corners of their holes. The kernel fills a hole to which a line goes, and that face goes again. */
async function drawToHoles(/** @type {Tx} */ tx, /** @type {Part} */ part, /** @type {string[]} */ faces, lines) {
    const q = part.q,
        there = new Set(q.faceIds()),
        ring = (corners) => [...new Set(corners)].sort().join(),
        holes = new Set(lines.length ? faces.flatMap((id) => q.face(id).holes.map(ring)) : []),
        ids = await drawLines(tx, part, lines),
        filled = q.faceIds().filter((id) => !there.has(id) && holes.has(ring(q.face(id).outline)));
    if (filled.length) await tx.k(part, 'erase', (m) => K.erase(m, { entityIds: filled }));
    return ids;
}
/** Draw lines. Resolves to their ids. */
async function drawLines(/** @type {Tx} */ tx, /** @type {Part} */ part, /** @type {THREE.Vector3[][]} */ lines) {
    const q = part.q,
        ids = [];
    for (const line of lines) {
        const r = await tx.k(part, 'drawLine', (m) => K.draw.line(m, { points: line.map(arr) })),
            made = new Set(r.created.halfEdges.map((id) => q.edgeIdOf(id))), // the two parts of a line where it ends are among them
            isIt = (id) => line.every((p) => placeOf(q, id).some((end) => end.distanceTo(p) < 1e-6));
        ids.push(...[...made].filter(isIt));
    }
    return ids;
}
/** How far a flat face is moved to be joined, in meters: a power of two, so that it comes back to where it was without rounding. */
const LIFT = 2 ** -10;
/** The steps of an edit after which nothing more is joined. One of more than 144 would take older ones out of Undo. */
const MOST_STEPS = 96;
/**
 * Workaround 20: `unite` leaves a flat face beside the solids as it is. So where it ends at the new solid, two lines lie in one
 * place, and a line that is drawn across the face can divide nothing. The kernel joins a face to what it meets when it moves. So
 * it goes a little away from its plane, and back. It is not shifted but stretched, from a plane beside it: after a shift the
 * kernel makes one face of two that a line divides. `known` names the lines that lay on others before the edit: what could not
 * be joined then is not tried again.
 */
async function joinFlat(/** @type {Tx} */ tx, /** @type {Part} */ part, /** @type {Set<string>} */ known) {
    const join = async (/** @type {string[][]} */ sets, /** @type {Lift} */ way) => {
        if ((await liftedAndBack(tx, part, sets.flat(), way)) || sets.length < 2) return;
        const half = Math.ceil(sets.length / 2); // one that cannot be joined must not keep back the others
        await join(sets.slice(0, half), way);
        await join(sets.slice(half), way);
    };
    // plain twice, because where a solid goes through another flat face it has lines only when something was joined
    for (const way of /** @type {Lift[]} */ (['plain', 'plain', 'holes', 'halves']))
        for (const sets of endingBeside(part.q, known)) await join(sets, way);
}
/**
 * What is done to some flat faces while they are away. Nothing is joined around a hole with corners, unless lines divide the face
 * there ('holes'). Nothing is joined to a line beside which another one has the same two ends either, as the arc and the straight
 * side of a half disc have, unless both are divided in the middle ('halves').
 * @typedef {'plain' | 'holes' | 'halves'} Lift
 */
/**
 * Move flat faces a little away from their plane, and back. That is taken back where it changed the shape, or where something was
 * divided for it and no fewer lines lie on each other in the plane. No face may go, but one can be divided: the kernel then
 * joins other flat faces that meet the new solid too, or draws the lines on the solid to which the next try joins them.
 * Resolves to whether it worked.
 */
async function liftedAndBack(
    /** @type {Tx} */ tx,
    /** @type {Part} */ part,
    /** @type {string[]} */ faces,
    /** @type {Lift} */ way,
) {
    const q = part.q,
        mark = tx.steps.length,
        plane = planeOfFace(q, faces[0]),
        { cuts, halves } = dividedFor(q, faces, way),
        isPlain = way === 'plain',
        there = new Set(q.faceIds()),
        measure = () => [volumeIn(q), flatArea(q)],
        before = measure(),
        was = isPlain ? null : doublesIn(q, plane),
        isBetter = ({ length, twins }) => twins <= was.twins && length < was.length - 1e-6,
        divided = async (/** @type {THREE.Vector3} */ by) => [
            ...(await drawToHoles(
                tx,
                part,
                faces,
                cuts.map((line) => line.map((p) => p.clone().add(by))),
            )),
            ...(await halved(tx, part, halves)),
        ],
        isJoined = async (moving, bend, lift) => {
            const by = plane.normal.clone().multiplyScalar(lift),
                stretch = (entityIds, times, imprint) => {
                    const matrix = kmat(stretchedFrom(plane.point.clone().sub(by), plane.normal, times));
                    return tx.k(part, 'transform', (m) =>
                        K.transformEntities(m, { entityIds, matrix }, { bend, imprint }),
                    );
                },
                isDone = await refusedAsNull(async () => {
                    await stretch(moving, 2, false);
                    const lines = await divided(by),
                        parts = there.has(moving[0]) ? q.faceIds().filter((id) => !there.has(id)) : [];
                    await stretch([...moving, ...parts], 0.5, true);
                    const ids = lines.filter((id) => q.kindOf(id));
                    if (ids.length) await tx.k(part, 'erase', (m) => K.erase(m, { entityIds: ids }));
                    return true;
                }),
                isSame =
                    isDone
                    && [...there].every((id) => q.kindOf(id))
                    && measure().every((value, i) => Math.abs(value - before[i]) <= before[i] * 1e-9);
            if (isSame && (isPlain || isBetter(doublesIn(q, plane)))) return true;
            tx.rewind(mark);
            return false;
        };
    const lines = cuts.length + halves.length;
    if ((!lines && !isPlain) || mark + lines > MOST_STEPS) return false;
    for (const [ids, bend] of waysToLift(q, faces, plane, way))
        for (const lift of isPlain ? [LIFT] : [-LIFT, LIFT]) if (await isJoined(ids, bend, lift)) return true;
    return false;
}
/** What is divided for a way to join some flat faces: lines to draw to their holes, and lines to divide in the middle. */
function dividedFor(/** @type {Part['q']} */ q, /** @type {string[]} */ faces, /** @type {Lift} */ way) {
    const loose = way === 'plain' ? [] : looseLines(q, faces);
    return way === 'holes' ? { cuts: linesToHoles(q, faces, q, loose), halves: [] } : { cuts: [], halves: loose };
}
/**
 * What moves with some flat faces, and how the faces beside that follow. Where all in the plane moves that shares a corner with
 * them, no upright face has to bend, so every other corner stays exactly where it is. A sloping face can have to, and a round one
 * cannot: beside that only the corners move that no solid has.
 */
function waysToLift(
    /** @type {Part['q']} */ q,
    /** @type {string[]} */ faces,
    /** @type {{ point: THREE.Vector3, normal: THREE.Vector3 }} */ plane,
    /** @type {Lift} */ way,
) {
    const cornersOf = (id) => [q.face(id).outline, ...q.face(id).holes].flat(),
        corners = new Set(faces.flatMap(cornersOf)),
        level = facesIn(q, plane).filter((id) => cornersOf(id).some((v) => corners.has(v))),
        isOwn = (v) => q.vertex(v).edgeIds.every((e) => q.edge(e).faceIds.every((f) => faces.includes(f))),
        own = [...corners].filter(isOwn);
    return way === 'halves'
        ? [
              [faces, 'twist'],
              [own, 'twist'],
          ]
        : [
              [level, 'fold'],
              [level, 'twist'],
              [own, 'twist'],
          ];
}
/** The lines of some flat faces that lie along another line and are not the same one, with the lines along which they lie. */
function looseLines(/** @type {Part['q']} */ q, /** @type {string[]} */ faces) {
    const all = q.edgeIds().map((id) => /** @type {const} */ ([id, placeOf(q, id)])),
        own = new Set(faces.flatMap((id) => linesOf(q, id))),
        isAlong = (place, id) => own.has(id) && q.edge(id).faceIds.length === 1 && !isNewTo([place], placeOf(q, id)),
        found = all.filter(([id, place]) => [...own].some((line) => line !== id && isAlong(place, line)));
    return [
        ...new Set(
            found.flatMap(([id, place]) => [id, ...[...own].filter((line) => line !== id && isAlong(place, line))]),
        ),
    ];
}
/** Divide lines in the middle, each by a short line on a flat face beside it. Resolves to the ids of those. */
async function halved(/** @type {Tx} */ tx, /** @type {Part} */ part, /** @type {string[]} */ lines) {
    const q = part.q,
        short = [];
    for (const id of lines) {
        // one that is divided here can take another one of them with it
        const face = q.kindOf(id) && q.edge(id).faceIds.find((f) => q.face(f).flat),
            line = face && shortLine(q, face, vec(q.edgePointAt(id, 0.5)));
        if (line) short.push(...(await drawLines(tx, part, [line])));
    }
    return short;
}
/** A line of a millimeter from a point on the outline of a flat face to one inside it. Null in a corner that is too narrow. */
function shortLine(/** @type {Part['q']} */ q, faceId, /** @type {THREE.Vector3} */ at) {
    const [x, y] = across(vec(q.face(faceId).normal)),
        inside = Array.from({ length: 16 }, (_, i) => ((i + 0.5) * Math.PI) / 8)
            .map((turn) =>
                at
                    .clone()
                    .addScaledVector(x, Math.cos(turn) * 0.001)
                    .addScaledVector(y, Math.sin(turn) * 0.001),
            )
            .find((p) => q.classifyPointOnFace(faceId, arr(p)) === 'inside');
    return inside ? [at, inside] : null;
}
/** What moves each point `by` times as far from a plane. */
function stretchedFrom(/** @type {THREE.Vector3} */ point, /** @type {THREE.Vector3} */ normal, by) {
    const [x, y, z] = arr(normal),
        k = by - 1,
        d = -k * point.dot(normal);
    return new M4().set(
        ...[1 + k * x * x, k * x * y, k * x * z, d * x],
        ...[k * x * y, 1 + k * y * y, k * y * z, d * y],
        ...[k * x * z, k * y * z, 1 + k * z * z, d * z],
        ...[0, 0, 0, 1],
    );
}
/** Those of them that lie in a plane with a face of `other`, where the two can meet. */
function facesOnto(/** @type {Part['q']} */ q, /** @type {Part['q']} */ other) {
    const boxOf = (/** @type {Part['q']} */ of, id) =>
        boxAround(linesOf(of, id).flatMap((e) => of.edgePolyline(e))).expandByScalar(1e-6);
    return flatOnes(q).filter((id) => {
        const box = boxOf(q, id);
        return facesIn(other, planeOfFace(q, id)).some((face) => boxOf(other, face).intersectsBox(box));
    });
}
/** Erase the flat faces beside the solids that lie on a side of a solid in `other`, as the piece of a floor below it does. */
async function eraseBelow(/** @type {Tx} */ tx, /** @type {Part} */ part, /** @type {Part['q']} */ other) {
    const q = part.q,
        solid = new Set(solidsOf(other).flat()),
        isBelow = (id) => {
            const point = pointIn(q, id),
                sides = facesIn(other, planeOfFace(q, id)).filter((face) => solid.has(face));
            return !!point && sides.some((face) => other.classifyPointOnFace(face, arr(point)) === 'inside');
        };
    await eraseLoose(tx, part, facesOnto(q, other).filter(isBelow), []);
}
/** The lines of the faces in some planes, each as its place. */
function linesIn(/** @type {Part['q']} */ q, planes) {
    const faces = new Set(planes.flatMap((plane) => facesIn(q, plane))),
        lines = new Set([...faces].flatMap((id) => linesOf(q, id)));
    return [...lines].map((id) => placeOf(q, id));
}
/**
 * Cut the place of some solids of `of` out of a model, with the piece of each flat face on which they stand.
 * Workaround 21: where the floor and the bottom of a solid lie in one plane, the kernel can put a corner of the floor in the
 * wrong place, when a line there is divided more than twice. So each straight line there has to lie on one that was there, or on
 * one of the solids. If one does not, they cut with bottoms that reach a little through the floor, which must cut no more out of
 * the solids of the model. If that does not help either, every second one cuts first, so that the others meet shorter lines.
 */
async function cutPlace(
    /** @type {Tx} */ tx,
    /** @type {Part} */ part,
    /** @type {Part} */ of,
    /** @type {string[][]} */ solids = solidsOf(of.q),
) {
    const q = part.q,
        from = partBeside(await isolate(copyOf(of), solids.flat(), []), new Map()),
        planes = facesOnto(q, from.q).map((id) => planeOfFace(q, id)),
        known = [q, from.q].flatMap((each) => linesIn(each, planes)),
        mark = tx.steps.length,
        cut = async (/** @type {K.Model} */ other) => {
            tx.rewind(mark);
            await tx.k(part, 'combine', (m) => K.subtract(m, { other }), 'subtract');
            return linesIn(q, planes).every((line) => !line[1] || !isNewTo(known, line));
        },
        cutDeeper = async () => {
            const left = volumeIn(q),
                deeper = copyOf(from);
            for (const id of new Set(planes.flatMap((plane) => facesIn(from.q, plane))))
                must(await K.offset(deeper, { mode: 'push', faceIds: [id], distance: DEEPER }), 'Union');
            return (await cut(deeper)) && Math.abs(volumeIn(q) - left) <= slackOf(from.q)[0];
        };
    if ((await cut(from.model)) || (await cutDeeper())) return eraseBelow(tx, part, from.q);
    if (solids.length < 2) throw new Refusal(ON_A_FACE);
    tx.rewind(mark);
    for (const rest of [0, 1])
        await cutPlace(
            tx,
            part,
            of,
            solids.filter((_, i) => i % 2 === rest),
        );
}
const DEEPER = 0.001;
/** What tells whether two states of a model have the same shape: how many faces, and where its lines are. */
const shapeOf = (/** @type {Part['q']} */ q) =>
    `${q.faceIds().length} ${q
        .edgeIds()
        .map((id) =>
            placeOf(q, id)
                .map((p) => arr(p).map((v) => Math.round(v * 1e6)))
                .sort()
                .join(),
        )
        .sort()
        .join(' ')}`;
/**
 * Workaround 19: where a solid stands on a flat face beside the other one, such as the floor inside walls, `unite` refuses, or
 * leaves that face below the solid, because two faces would lie on each other. So what the first one fills already is cut out
 * of the second one, and the place of the rest out of the flat faces of the first, and then it fills that place. That must lose
 * neither volume nor any part of the flat faces. Where two flat faces would lie on each other, the one that is there stays, and
 * is divided as the other one was. Resolves to whether anything changed.
 */
async function uniteOnFaces(/** @type {Tx} */ tx, /** @type {Part} */ part, /** @type {Part} */ from, unite) {
    const q = part.q,
        was = shapeOf(q),
        known = new Set(doubleLines(q)),
        isInside = await cutPlace(ownTx(), from, part).then(
            () => false,
            (e) => {
                if (e instanceof Refusal && e.error?.code === 'geometry.nothing-left') return true;
                throw e;
            },
        );
    if (!isInside && facesOnto(q, from.q).length) await cutPlace(tx, part, from);
    const flat = new Set(flatOnes(q)),
        isDouble = (id) =>
            facesIn(q, planeOfFace(from.q, id)).some((face) => flat.has(face) && share(from.q, id, q, face)),
        double = facesOnto(from.q, q).filter(isDouble),
        pieces = double.length ? await piecesOf(from, double, []) : [];
    if (double.length) await eraseLoose(ownTx(), from, double, []);
    const wanted = [volumeIn(q) + (isInside ? 0 : volumeIn(from.q)), flatArea(q) + flatArea(from.q)],
        slack = slackOf(from.q),
        helpers = [...(await linesForJoin(tx, part, from.q)), ...(await linesForJoin(ownTx(), from, q))];
    await unite(from);
    if ([volumeIn, flatArea].some((of, i) => Math.abs(of(q) - wanted[i]) > slack[i])) throw new Refusal(ON_A_FACE);
    await joinFlat(tx, part, known);
    const entityIds = helpers.filter((id) => q.kindOf(id));
    if (entityIds.length) await tx.k(part, 'erase', (m) => K.erase(m, { entityIds }));
    for (const piece of pieces) {
        const mark = tx.steps.length;
        if (await divideAs(tx, part, await placed(part, piece, new M4()))) continue;
        tx.rewind(mark);
        await bringIn(tx, part, [piece], [new M4()], () => new Refusal(TOO_MANY_LINES));
    }
    if (pieces.length) await joinFlat(tx, part, known);
    return shapeOf(q) !== was;
}
/** By how much the volume and the flat area of a model can differ from a sum, as the kernel joins points that lie a micrometer apart. */
const slackOf = (/** @type {Part['q']} */ q) =>
    [q.massProperties().area, q.edgeIds().reduce((sum, id) => sum + q.edgeLength(id), 0)].map((size) => size * 2e-6);
/** Draw the lines without which the flat faces of a model are not joined around the solids of `other`. Resolves to their ids. */
async function linesForJoin(/** @type {Tx} */ tx, /** @type {Part} */ part, /** @type {Part['q']} */ other) {
    const flat = flatOnes(part.q),
        lines = linesToHoles(part.q, flat, other, other.edgeIds());
    return drawToHoles(tx, part, flat, lines.slice(0, Math.max(0, MOST_STEPS / 2 - tx.steps.length)));
}
const ON_A_FACE =
    'The bottom of one solid would lie on a flat face beside the other, such as the floor of a room, so nothing was changed. Erase that face, try again, then draw it again.';
/** Say what can help where the kernel refuses a step of `uniteOnFaces`. The user did not ask for that step. */
function refuseOnFace(e) {
    throw e instanceof Refusal && e.error ? new Refusal(ON_A_FACE, e.error) : e;
}
/** A point inside a solid: halfway between a flat face and the next face behind it. Null for a solid without a flat face. */
function pointInside(/** @type {Part['q']} */ q, faces) {
    for (const id of faces) {
        const { flat, normal } = q.face(id),
            point = flat && pointIn(q, id);
        if (!point) continue;
        const inward = vec(normal).negate(),
            behind = q.pickFace(arr(point.clone().addScaledVector(inward, 1e-6)), arr(inward));
        if (behind) return arr(vec(behind.point).add(point).multiplyScalar(0.5));
    }
    return null;
}
/**
 * Whether `unite` lost a solid of `other`. It can do so without a word where that one fills a corner between two solids that
 * touch only along a line (workaround 13). Then no face comes from it, and it does not lie inside what is there either.
 * `there` names the faces before.
 */
function isLost(/** @type {Part['q']} */ q, /** @type {Part['q']} */ other, there, r) {
    const came = new Set(r.became.faces.flatMap(({ from, fromOther = from }) => fromOther)),
        isHere = (id) => came.has(id) || (!there.has(id) && !!q.kindOf(id)),
        missing = solidsOf(other).filter((faces) => !faces.some(isHere)),
        points = missing.map((faces) => pointInside(other, faces)).filter((point) => point !== null);
    if (!points.length) return false;
    const solids = solidsOf(q).flat();
    return points.some((point) => q.classifyPointInBody(point, solids) !== 'in');
}
/**
 * Workaround 22: in a model without an open face, `unite` and `subtract` drop every line that has no face, wherever it is. So
 * such a model gets a small face far away from everything as long as `combine` runs.
 */
async function keepLines(/** @type {Tx} */ tx, /** @type {Part} */ part, combine) {
    const q = part.q,
        isAtRisk =
            q.edgeIds().some((id) => q.edge(id).wire)
            && q.bodies().every((b) => closedFaces(q, b).size === b.faceIds.length);
    if (!isAtRisk) return combine();
    const sheet = part.geometry.newModel(),
        { max } = boxOf(q),
        [x, y, z] = arr(max.addScalar(2 * boxOf(q).getSize(new V3()).length())),
        side = 0.1,
        corners = [
            [x, y, z],
            [x + side, y, z],
            [x + side, y + side, z],
            [x, y + side, z],
        ];
    must(await K.draw.rectangle(sheet, { corners: /** @type {any} */ (corners) }), 'Draw');
    const { faces, edges } = await putIn(tx, part, partBeside(sheet)),
        r = await combine();
    await tx.k(part, 'erase', (m) => K.erase(m, { entityIds: [...faces, ...edges] }));
    return r;
}
/**
 * Make one of two solids. `name` is that of the second, and `colors` holds the paint that it brings, if it keeps any. Resolves to
 * whether anything changed.
 */
async function combined(
    /** @type {Tx} */ tx,
    /** @type {Part} */ part,
    /** @type {K.Model} */ other,
    /** @type {'unite' | 'subtract' | 'intersect'} */ kind,
    name,
    /** @type {Map<string, string> | null} */ colors = null,
) {
    const q = part.q,
        from = partBeside(part.geometry.copyOf(other), colors ?? new Map()),
        isOnFaces =
            kind === 'unite'
            && [q, from.q].every((of) => solidsOf(of).length)
            && !!(facesOnto(q, from.q).length || facesOnto(from.q, q).length);
    let there = new Set(),
        r = null;
    const combine = { unite: K.unite, subtract: K.subtract, intersect: K.intersect }[kind];
    const take = async (/** @type {Part} */ one) => {
        const step = () => tx.k(part, 'combine', (m) => combine(m, { other: one.model }), kind);
        there = new Set(q.faceIds());
        r = await (kind === 'intersect' ? step() : keepLines(tx, part, step)); // an intersection keeps only what both have
        if (colors) tx.takeColors(part, there, r, one.colors);
        return !changedNothing(r);
    };
    const copy = () => partBeside(part.geometry.copyOf(other), new Map(from.colors)),
        isChanged = isOnFaces ? await uniteOnFaces(tx, part, copy(), take).catch(refuseOnFace) : await take(from);
    if (kind === 'unite' && isLost(q, from.q, there, r))
        throw new Refusal(
            `“${name}” fills a corner between two solids that touch only along a line. The kernel cannot join it there, so nothing was changed.`,
        );
    return isChanged;
}

/** Why a Boolean that changed nothing is refused: `a` and `b` are the names of the groups. The second would be gone without a trace. */
const NOTHING_COMBINED = {
    unite: (a, b) => `“${b}” adds nothing to “${a}”, because it lies inside it.`,
    subtract: (a, b) => `“${b}” cuts nothing out of “${a}”, because they do not overlap.`,
    intersect: (a, b) => `“${a}” lies inside “${b}”, so they share all of it.`,
};

/** Erase faces and lines, so that a plane from which a drawn shape is gone is one face again, with the paint that it had. */
async function eraseNamed(/** @type {Tx} */ tx, /** @type {Part} */ part, ids) {
    const { q, colors } = part,
        { ids: these, merged } = toErase(q, ids);
    await eraseWhole(q, these, (them) => tx.k(part, 'erase', (m) => K.erase(m, { entityIds: them })));
    if (!merged.length) return;
    // the one face can have the id of a shape that was drawn on it, and with it the color of this shape
    tx.setColors(part, (map) => {
        for (const { faces, around } of merged)
            for (const id of faces.filter((face) => around && q.kindOf(face))) {
                if (colors.has(around)) map.set(id, colors.get(around));
                else map.delete(id);
            }
    });
}
/**
 * The blocks of the openings that someone deletes, and of what stands out: all their faces are named, or all the lines of these,
 * and so is each line where they end.
 */
async function blocksNamed(/** @type {Part} */ part, ids) {
    const q = part.q,
        named = new Set(ids.map((id) => q.edgeIdOf(id) ?? id)),
        beside = [...named].flatMap((id) => (q.kindOf(id) === 'face' ? [id] : (q.edge(id)?.faceIds ?? []))),
        faces = [...new Set(beside)].filter((id) => named.has(id) || linesOf(q, id).every((e) => named.has(e))),
        isOutlined = ({ faces: own }) =>
            own.every((f) =>
                linesOf(q, f).every((e) => named.has(e) || q.edge(e).faceIds.every((g) => own.includes(g))),
            );
    return blocksOf(part, partsOfSolids(q, faces).filter(isOutlined));
}
/** The faces at the edges of some blocks, and the lines of these faces that are none of the blocks' own. */
function pastBlocks(/** @type {Part['q']} */ q, /** @type {Block[]} */ blocks) {
    const own = new Set(blocks.flatMap(({ faces, lines }) => [...faces, ...lines])),
        edges = [...own].flatMap((id) => q.edge(id)?.faceIds ?? []),
        faces = [...new Set(edges)].filter((id) => !own.has(id));
    return { faces, lines: [...new Set(faces.flatMap((id) => linesOf(q, id)))].filter((id) => !own.has(id)) };
}
/** Draw those of some lines again that went with what was closed: the kernel makes one face of all that touches there. */
async function drawLost(/** @type {Tx} */ tx, /** @type {Part} */ part, lines) {
    const q = part.q,
        gone = lines.filter(({ id, middle }) => !q.kindOf(id) && !q.edgeIds().some((e) => passes(q, e, middle)));
    for (const { edit, draw } of gone.flatMap(({ strokes }) => strokes ?? [])) await tx.k(part, edit, draw);
}
/**
 * The lines that are left of the outlines of some blocks, between two faces of one plane. The kernel can have divided them anew.
 * They come in one list for each outline, because one call of `erase` for the arches on both sides of a wall takes the wall too.
 */
function outlinesLeft(/** @type {Part['q']} */ q, /** @type {Block[]} */ blocks) {
    const outlines = blocks
            .flatMap(({ solids }) => solids)
            .map(({ model }) => {
                const ownQ = K.query(model);
                return { ownQ, box: wideBoxOf(ownQ) };
            }),
        isOn = (/** @type {THREE.Vector3} */ p) =>
            outlines.some(({ ownQ, box }) => box.containsPoint(p) && ownQ.edgeIds().some((id) => passes(ownQ, id, p))),
        isLeft = (id) => [0.5, 0, 1].every((t) => isOn(vec(q.edgePointAt(id, t)))) && divides(q, id);
    return byShape(q, q.edgeIds().filter(isLeft));
}
/** Fill some openings, and cut off what stands out. False, with nothing changed, when the solids are not as they were without them. */
async function closeBlocks(/** @type {Tx} */ tx, /** @type {Part} */ part, /** @type {Block[]} */ blocks) {
    const q = part.q,
        mark = tx.steps.length,
        solids = solidsOf(q).length,
        volume = volumeIn(q),
        all = blocks.flatMap((block) => block.solids),
        sizes = all.map(({ model, isOpening }) => volumeIn(K.query(model)) * (isOpening ? 1 : -1)),
        expected = sizes.reduce((sum, size) => sum + size, volume),
        past = pastBlocks(q, blocks),
        points = past.faces.flatMap((id) => pointOn(q, id) ?? []),
        lines = past.lines.map((id) => ({
            id,
            middle: vec(q.edgePointAt(id, 0.5)),
            strokes: strokesOf(q, [id]),
        }));
    const close = async () => {
        for (const isOpening of [true, false]) {
            const some = all.filter((solid) => solid.isOpening === isOpening);
            if (some.length) await combineBlocks(tx, part, some, isOpening ? 'unite' : 'subtract');
        }
        for (const left of outlinesLeft(q, blocks)) await eraseNamed(tx, part, left);
        await drawLost(tx, part, lines);
        return (
            solidsOf(q).length === solids
            && Math.abs(volumeIn(q) - expected) < 1e-6 * Math.min(...sizes.map(Math.abs)) + 1e-9 * volume
            && points.every((p) => isOnFace(q, p))
        );
    };
    if (await refusedAsNull(close)) return true;
    tx.rewind(mark);
    return false;
}
/**
 * Erase what someone deletes. An opening of which all is named is filled, and what stands out of a solid is cut off, so that the
 * solid is as if it had never been there. What cannot be closed like that is erased as it is, and leaves the solid open.
 */
async function eraseParts(/** @type {Tx} */ tx, /** @type {Part} */ part, ids) {
    const q = part.q,
        mark = tx.steps.length,
        blocks = await blocksNamed(part, ids),
        idsOf = (some) => new Set(some.flatMap(({ faces, lines }) => [...faces, ...lines])),
        own = idsOf(blocks),
        others = ids.filter((id) => !own.has(q.edgeIdOf(id) ?? id)),
        open = [];
    if (blocks.length && others.length) await eraseNamed(tx, part, others);
    const isClosed = blocks.length > 1 && (await closeBlocks(tx, part, blocks));
    for (const block of isClosed ? [] : blocks) if (!(await closeBlocks(tx, part, [block]))) open.push(block);
    if (open.length === blocks.length) {
        tx.rewind(mark);
        await eraseNamed(tx, part, ids);
    } else if (open.length)
        await eraseNamed(
            tx,
            part,
            [...idsOf(open)].filter((id) => q.kindOf(id)),
        );
}

/** A matrix of the world, in the frame of an edit context. */
const inPart = (c, /** @type {THREE.Matrix4} */ world) => ctxInv(c).multiply(world).multiply(c.matrix);
/** All that some functions of `bringIn` find. */
async function foundBy(finds) {
    const found = [];
    for (const find of finds) found.push(await find());
    return { faces: [...new Set(found.flatMap((f) => f.faces))], edges: [...new Set(found.flatMap((f) => f.edges))] };
}
/** Have the copies selected, so that they can be moved on, or made a group. Copied groups alone leave the selection as it is. */
async function selectCopies(/** @type {Tx} */ tx, finds, insts) {
    const { faces, edges } = await foundBy(finds);
    tx.selects = { faces, edges, insts };
    return { faces };
}
/**
 * Copy groups, and loose faces and edges, to a place. Resolves to the new instances with the `bases` that a count places
 * again, and to the `loose` shapes as they were, because the copy can have changed them.
 */
async function copied(/** @type {Tx} */ tx, c, ids, insts, world) {
    const q = c.part.q,
        bases = insts.map((inst) => ({ defId: inst.defId, matrix: inst.matrix.clone() })),
        made = bases.map((b) => addInstance(tx, b.defId, world.clone().multiply(b.matrix)));
    if (!ids.length) return { made, bases };
    const [faces, edges] = ['face', 'edge'].map((kind) => ids.filter((id) => q.kindOf(id) === kind));
    if (!faces.length && !edges.length) throw new Refusal('Select faces or edges to copy.');
    const pieces = await piecesToCopy(c.part, faces, edges),
        finds = await bringIn(tx, c.part, pieces, [inPart(c, world)], () => new Refusal(TOO_MANY_LINES));
    if (!tx.steps.length) tx.thereAlready('Copy');
    return { made, bases, loose: { pieces, world, finds }, ...(await selectCopies(tx, finds, made)) };
}
const TOO_MANY_LINES =
    'That has too many lines to be drawn again on what lies there. Take a part of it, or make it a group with G first.';

const ops = {
    /** A line through world points. Resolves to { faces, halfEdgeIds }. */
    line(inside, points, closed = false) {
        return transact('Line', inside, async (tx, c) => {
            const r = await tx.draw(c.part, 'drawLine', 'Line', (m) =>
                K.draw.line(m, { points: points.map((p) => toLocal(c, p)), closed }),
            );
            return { faces: r.created?.faces || [], halfEdgeIds: r.value?.halfEdgeIds || [] };
        });
    },
    /** A closed chain that made no face (corner contact): take its edges back and draw it beside. One drawn around a face that was there is left. */
    closeChain(inside, points, halfEdgeIds) {
        return transact(
            'Line',
            inside,
            async (tx, c) => {
                const q = c.part.q,
                    edges = [...new Set(halfEdgeIds.map((e) => q.edgeIdOf(e)).filter(Boolean))];
                if (boundsFace(q, edges)) {
                    tx.note('That face is there already.');
                    return;
                }
                const ids = edges.filter((e) => q.edge(e)?.wire),
                    local = points.map((p) => toLocal(c, p));
                if (ids.length) await tx.k(c.part, 'erase', (m) => K.erase(m, { entityIds: ids }));
                const faces = await drawBeside(
                    tx,
                    c.part,
                    'drawLine',
                    (m) => K.draw.line(m, { points: local, closed: true }),
                    'That outline is not flat, so it made no face.',
                );
                return { faces };
            },
            { ids: halfEdgeIds.slice(-1) },
        ); // the line that closed it: the ones before can have been split since
    },
    /** A rectangle through world points, meant to lie on a face if `hostFaceId` names one. */
    rectangle(inside, corners, hostFaceId = null) {
        return transact('Rectangle', inside, (tx, c) => {
            const local = corners.map((p) => toLocal(c, p));
            if (isStretched(c) && !liesOn(c.part.q, hostFaceId, local))
                tx.warn(`${STRETCHED} this rectangle does not lie on the face. Undo, then draw it with Line.`);
            return drawShape(tx, c, 'drawRectangle', 'Rectangle', (m) => K.draw.rectangle(m, { corners: local }));
        });
    },
    circle(inside, center, radius, normal, hostFaceId = null) {
        return transact('Circle', inside, (tx, c) => {
            if (isStretched(c))
                throw new Refusal(
                    `${STRETCHED} a circle in it would become an ellipse. Leave the group and draw it there.`,
                );
            const inv = ctxInv(c);
            const n = arr(normal.clone().transformDirection(inv));
            const params = { center: toLocal(c, center), radius: localLength(c, radius, null), normal: n };
            if (hostFaceId && c.part.q.kindOf(hostFaceId) === 'face') params.hostFaceId = hostFaceId;
            const bare = { center: params.center, radius: params.radius, normal: n };
            return drawShape(tx, c, 'drawCircle', 'Circle', (m) =>
                K.draw.circle(m, m === c.part.model ? params : bare),
            );
        });
    },
    arc(inside, start, end, bulge) {
        return transact('Arc', inside, async (tx, c) => {
            if (isStretched(c))
                throw new Refusal(`${STRETCHED} an arc in it would not be round. Leave the group and draw it there.`);
            const r = await tx.draw(c.part, 'drawArc', 'Arc', (m) =>
                K.draw.arcTwoPoint(m, { start: toLocal(c, start), end: toLocal(c, end), bulge: toLocal(c, bulge) }),
            );
            return { faces: r.created?.faces || [] };
        });
    },
    /**
     * Push or pull a face by a distance in the context's frame. That can be a function, called when the push runs:
     * a typed distance depends on the edits before it. It must answer the same when the push runs again.
     */
    push(inside, faceId, distance, opts = {}) {
        return transact(
            'Push/Pull',
            inside,
            async (tx, c) => {
                const q = c.part.q;
                const f = q.face(faceId),
                    straight = !isStretched(c) || pushesStraight(c, f);
                const by = typeof distance === 'function' ? distance() : distance;
                const end = endOf(q, faceId, by),
                    known = new Set(doubleLines(q));
                const { face, open } = await pushFace(tx, c.part, faceId, by);
                await joinFlat(tx, c.part, known);
                if (end && !q.kindOf(face) && isOpening(q, end))
                    tx.note(
                        'The face came out on the other side, so an opening is left. Draw a shape over it to close it.',
                    );
                if (open)
                    tx.warn(
                        `The faces beside it stayed joined to it, so this is not a closed solid. ${
                            c.inst
                                ? 'Undo, erase the faces and lines beside it, then push it again.'
                                : 'Undo, make this face a group with G, then push it inside the group.'
                        }`,
                    );
                if (!straight)
                    tx.warn(
                        `${STRETCHED} the face moved at a slant, and not by the distance shown. Measure it with Tape.`,
                    );
                return { ids: q.kindOf(face) === 'face' ? [face] : [] };
            },
            { ...opts, faces: [faceId] },
        );
    },
    /** Offset a face's outline inside it (negative: outside), leaving one ring. */
    inset(inside, faceId, distance, opts = {}) {
        return transact(
            'Offset',
            inside,
            async (tx, c) => {
                warnUnevenInset(tx, c, c.part.q.face(faceId));
                const r = await tx.k(c.part, 'insetFace', (m) =>
                    K.offset(m, { mode: 'inset', faceIds: [faceId], distance }, { miters: false }),
                );
                const ids = (r.value?.ids || []).filter((id) => c.part.q.kindOf(id) === 'face');
                return { ids };
            },
            { ...opts, faces: [faceId] },
        );
    },
    /**
     * Move, rotate or scale by a world matrix, or a function that gives it, as for `push`. `target` is { ids } (faces,
     * edges, vertices of the context) and/or { insts }. With `copy` these stay, and a copy of each comes there.
     */
    transform(inside, label, target, by, { copy = false, id = undefined, replaces = null } = {}) {
        const ids = target.ids || [],
            insts = target.insts || [];
        return transact(
            label,
            inside,
            async (tx, c) => {
                const world = typeof by === 'function' ? by() : by;
                if (copy) return copied(tx, c, ids, insts, world);
                for (const inst of insts) {
                    const before = inst.matrix.clone(),
                        after = world.clone().multiply(inst.matrix);
                    tx.app(
                        () => {
                            inst.matrix.copy(after);
                        },
                        () => {
                            inst.matrix.copy(before);
                        },
                    );
                }
                const finds = ids.length ? await bringAlong(tx, c.part, ids, inPart(c, world)) : null;
                if (finds) tx.selects = { ...(await foundBy(finds)), insts, instead: true };
                else if (ids.length)
                    await tx.k(c.part, 'transform', (m) =>
                        K.transformEntities(m, { entityIds: ids, matrix: kmat(inPart(c, world)) }, { bend: 'fold' }),
                    );
                return { made: [] };
            },
            { id, replaces, ids, insts },
        );
    },
    /**
     * Make `count` copies in all after the copy that one of the steps in `opts.follows` made, each placed by `matrixAt(k)`, k
     * from 1. Copied groups are placed anew. A loose copy is joined with what lies there, so it stays, and the others are added.
     */
    arrayCopies(inside, label, count, matrixAt, opts) {
        return transact(
            label,
            inside,
            async (tx, c) => {
                const { made: previous, bases, loose } = tx.follows.value;
                for (const inst of previous) removeInstance(tx, inst);
                const made = [],
                    places = Array.from({ length: count }, (_, i) => matrixAt(i + 1));
                for (const world of places)
                    for (const b of bases) made.push(addInstance(tx, b.defId, world.clone().multiply(b.matrix)));
                if (!loose) return { made, bases };
                tx.isLooseCount = true;
                const isThere = (world) => world.elements.every((v, i) => Math.abs(v - loose.world.elements[i]) < 1e-9),
                    finds = await bringIn(
                        tx,
                        c.part,
                        loose.pieces,
                        places.filter((world) => !isThere(world)).map((world) => inPart(c, world)),
                        (fit) =>
                            new Refusal(
                                `That is more than one undo could take back. ${fit + 1} ${fit ? 'copies fit' : 'copy fits'} here: type a smaller count.`,
                            ),
                    );
                if (!tx.steps.length && count > 1) tx.thereAlready('Copy');
                return { made, bases, loose, ...(await selectCopies(tx, [...loose.finds, ...finds], made)) };
            },
            opts,
        );
    },
    erase(inside, ids, insts = []) {
        return transact(
            'Erase',
            inside,
            async (tx, c) => {
                for (const inst of insts) removeInstance(tx, inst);
                if (!ids.length) return;
                await eraseParts(tx, c.part, ids);
            },
            { ids, insts },
        );
    },
    /** Paint faces and whole groups with a color, written #rrggbb, or with none. */
    paint(inside, faceIds, color, insts = []) {
        return transact(
            'Paint',
            inside,
            async (tx, c) => {
                if (color && !/^#[0-9a-f]{6}$/i.test(color))
                    throw new Refusal('Paint is a color written as #rrggbb, or nothing.');
                const set = (part, ids) =>
                    tx.setColors(part, (map) => {
                        for (const id of ids) {
                            if (color) map.set(id, color);
                            else map.delete(id);
                        }
                    });
                if (faceIds.length) set(c.part, faceIds);
                for (const inst of insts) {
                    const p = defOf(inst).part;
                    set(p, p.q.faceIds());
                }
            },
            { faces: faceIds, insts },
        );
    },
    /** Make a group of faces and edges, and select it. */
    makeGroup(inside, faces = [], edges = []) {
        return transact(
            'Make group',
            inside,
            async (tx, c) => {
                const why = whyNoGroup(c.inst, faces, edges);
                if (why) throw new Refusal(why);
                const inst = await groupFrom(tx, c, faces, edges, 'Group');
                tx.selects = { insts: [inst] };
                return { inst };
            },
            { faces, ids: edges },
        );
    },
    makeUnique(inside, inst) {
        return transact(
            'Make unique',
            inside,
            async (tx) => {
                const d = defOf(inst);
                if (doc.insts.filter((i) => i.defId === d.id).length < 2) {
                    tx.note('This group is already unique.');
                    return;
                }
                const nd = addDef(tx, uniqueName(d.name), copyOf(d.part), new Map(d.part.colors));
                const old = inst.defId;
                tx.app(
                    () => {
                        inst.defId = nd.id;
                    },
                    () => {
                        inst.defId = old;
                    },
                );
            },
            { insts: [inst] },
        );
    },
    rename(inside, inst, name) {
        return transact(
            'Rename group',
            inside,
            async (tx) => {
                const d = defOf(inst),
                    old = d.name;
                const short = shortened(name, LIMITS.nameLength, (code, _level, data) =>
                    tx.note(say({ code, data, kernel: undefined })),
                );
                if (short && short !== old)
                    tx.app(
                        () => {
                            d.name = short;
                        },
                        () => {
                            d.name = old;
                        },
                    );
            },
            { insts: [inst] },
        );
    },
    /**
     * The user left a group. When nothing is left in it, nobody can see it or click it, so it is removed with its copies
     * (BUG-22). Undo leads back into it, so that the next undo is seen: the one of the edit that emptied it.
     * `edited` answers which group the user is in when the turn comes, because this one can have been entered again.
     */
    removeIfEmpty(inside, inst, edited) {
        const empty = () => {
            const n = defOf(inst).part.q.counts();
            return !n.faceCount && !n.edgeCount;
        };
        return transact(
            'Remove empty group',
            inside,
            async (tx) => {
                const { name } = defOf(inst),
                    copies = doc.insts.filter((i) => i.defId === inst.defId);
                tx.leadsInto = inst;
                for (const i of copies) removeInstance(tx, i);
                tx.note(
                    `“${name}” was empty, so ${copies.length > 1 ? `its ${copies.length} copies were` : 'it was'} removed.`,
                );
                if (history.redo.some((t) => t.label !== tx.label)) tx.note(REDO_LOST);
            },
            { when: () => doc.insts.includes(inst) && edited()?.defId !== inst.defId && empty() },
        );
    },
    /** Explode: unite the group's solids into the model, with the flat pieces and lines that are in the group. */
    explode(inside, inst) {
        return transact(
            'Explode group',
            inside,
            async (tx) => {
                const d = defOf(inst),
                    from = partBeside(d.part.geometry.copyOf(d.part.model), d.part.colors),
                    { model: other, q } = from;
                // a file of a version before 0.1.1 can hold points that nobody sees, in the group and in the model
                await erasePoints(q, async (ids) => must(await K.erase(other, { entityIds: ids }), 'Erase'));
                if (!solidsOf(q).length) throw new Refusal('Only groups that hold a closed solid can be exploded.');
                await bake(other, inst.matrix);
                const root = doc.root;
                // before the first step in the model, which ends what can be redone
                if (shapesOf(root.q).length && !solidsOf(root.q).length)
                    throw new Refusal(
                        'Explode unites the group with the model, and the model holds no closed solid for that. Group or erase its loose faces and lines first.',
                    );
                await erasePoints(root.q, (ids) => tx.k(root, 'erase', (m) => K.erase(m, { entityIds: ids })));
                if (!root.q.bodies().length) {
                    await putIn(tx, root, from); // `unite` refuses an empty model
                } else {
                    if (!(await combined(tx, root, other, 'unite', d.name, d.part.colors)))
                        throw new Refusal(
                            `Nothing changed: “${d.name}” lies inside the model, so it adds nothing to it.`,
                        );
                }
                removeInstance(tx, inst);
                tx.selects = {};
            },
            { insts: [inst] },
        );
    },
    /** unite | subtract | intersect: the second group acts on the first, which keeps the result. */
    boolean(inside, kind, a, b) {
        const label = { unite: 'Union', subtract: 'Subtract', intersect: 'Intersect' }[kind];
        return transact(
            label,
            inside,
            async (tx) => {
                const names = [a, b].map((i) => defOf(i).name);
                if (a.defId === b.defId || doc.insts.some((i) => i !== a && i.defId === a.defId)) {
                    const d = defOf(a);
                    const nd = addDef(tx, uniqueName(d.name), copyOf(d.part), new Map(d.part.colors));
                    const old = a.defId;
                    tx.app(
                        () => {
                            a.defId = nd.id;
                        },
                        () => {
                            a.defId = old;
                        },
                    );
                }
                const other = await bake(
                    defOf(b).part.model.clone(),
                    new M4().copy(a.matrix).invert().multiply(b.matrix),
                );
                if (!(await combined(tx, defOf(a).part, other, kind, names[1])))
                    throw new Refusal(`Nothing changed: ${NOTHING_COMBINED[kind](...names)}`);
                removeInstance(tx, b);
                tx.selects = { insts: [a] };
            },
            { insts: [a, b] },
        );
    },
    followMe(inside, path, profileFaceId) {
        return transact(
            'Follow Me',
            inside,
            async (tx, c) => {
                const swept = await followMeSolid(c.part, path, profileFaceId),
                    q = c.part.q,
                    body = q.bodyOf(profileFaceId),
                    isOwn = !body || !closedFaces(q, body).has(profileFaceId);
                const faces = isOwn
                    ? await putBeside(tx, c.part, swept, profileFaceId)
                    : await joinSwept(tx, c.part, swept, path, profileFaceId);
                tx.selects = { faces };
                if (isStretched(c))
                    tx.warn(`${STRETCHED} the profile can change its size at a corner. Measure it with Tape.`);
                return { faces };
            },
            { faces: [profileFaceId], ids: path },
        );
    },
    /**
     * Replace the whole document, as one undoable step ("New" and "Open"), set the units it was saved with, and say `notes`.
     * `by` is what brings the model, for `doc.by`, and `also` adds steps to the transaction. `fits` is asked before anything
     * changes, and throws a refusal when the model cannot take the place of the open one: the page cannot show it. Every
     * caller has to give it, because nothing else notices such a model in time.
     */
    replaceDocument(
        inside,
        label,
        next,
        /**
         * @type {{ fits: (next: { root: Part, defs: Map<string, Def>, insts: any[] }) => void, units?: any,
         *     notes?: string[], by?: string, also?: (tx: Tx) => void }}
         */
        { fits, units = null, notes = [], by = label.toLowerCase(), also = () => {} },
    ) {
        return transact(
            label,
            inside,
            async (tx) => {
                fits(next);
                let there = { ...next, id: ++modelCount, by, units: units ?? doc.units }; // the model that is not open now
                const swap = () => {
                    const here = { ...doc };
                    Object.assign(doc, there);
                    there = here;
                };
                tx.left = true;
                tx.documents = [doc.id, there.id];
                // the model that goes is stored first, in its own units
                tx.app(() => {
                    tell('replacing', { tx });
                    swap();
                }, swap);
                for (const text of notes) tx.note(text);
                also(tx);
            },
            { whole: true },
        );
    },
};

/** Why no group is made of these faces and edges, or null. */
function whyNoGroup(inside, faces, edges) {
    if (inside) return 'Groups inside groups are not supported. Leave this group first.';
    return faces.length || edges.length ? null : 'Select faces or edges to group first.';
}

/* ── Follow Me: a profile swept along a flat, straight-edged path (workaround 2) ── */

/**
 * Order straight edges into one chain of local points. Returns { points, closed } or throws.
 * @param {Part} part
 */
function chainPath(part, edgeIds) {
    const q = part.q;
    const edges = [...new Set(edgeIds.map((e) => q.edgeIdOf(e)))].map((id) => ({ id, e: q.edge(id) }));
    if (!edges.length) throw new Refusal('Select the path first: edges, or a face for its outline.');
    if (edges.some((x) => x.e.curve !== 'line'))
        throw new Refusal('Follow Me follows straight edges only; this path has a curved edge.');
    const at = new Map();
    for (const x of edges)
        for (const v of [x.e.start, x.e.end]) {
            if (!at.has(v)) at.set(v, []);
            at.get(v).push(x);
        }
    if ([...at.values()].some((l) => l.length > 2)) throw new Refusal('The path branches. Select one run of edges.');
    const ends = [...at].filter(([, l]) => l.length === 1).map(([v]) => v);
    if (ends.length !== 0 && ends.length !== 2)
        throw new Refusal('The path is in several pieces. Select one connected run of edges.');
    const closed = ends.length === 0;
    let v = closed ? edges[0].e.start : ends[0];
    const order = [v],
        used = new Set();
    for (;;) {
        const next = at.get(v).find((x) => !used.has(x.id));
        if (!next) break;
        used.add(next.id);
        v = next.e.start === v ? next.e.end : next.e.start;
        order.push(v);
    }
    if (used.size !== edges.length)
        throw new Refusal('The path is in several pieces. Select one connected run of edges.');
    if (closed) order.pop();
    return { points: order.map((id) => vec(q.position(id))), closed };
}

/**
 * Remove points that lie on a straight run. Workaround 2: of a closed path also those that are less than a micrometer beside it,
 * which `sweep` would refuse.
 */
function dropCollinear(points, closed) {
    const out = points.slice();
    for (let changed = true; changed; ) {
        changed = false;
        for (let i = 0; i < out.length && out.length > (closed ? 3 : 2); i++) {
            if (!closed && (i === 0 || i === out.length - 1)) continue;
            const a = out[(i - 1 + out.length) % out.length],
                b = out[i],
                c2 = out[(i + 1) % out.length];
            const d1 = b.clone().sub(a),
                d2 = c2.clone().sub(b);
            const straight = 1e-9 * Math.max(1e-9, d1.length() * d2.length()),
                nearly = closed ? 1e-6 * a.distanceTo(c2) : 0;
            if (d1.clone().cross(d2).length() <= Math.max(straight, nearly) && d1.dot(d2) > 0) {
                out.splice(i, 1);
                changed = true;
                break;
            }
        }
    }
    return out;
}

/** The points of a flat path moved to the left of its direction, where `normal` is up, and along `normal`, with its corners. */
function offsetPath(pts, closed, normal, side, height) {
    const n = pts.length;
    const perpOf = (i) => normal.clone().cross(pts[(i + 1) % n].clone().sub(pts[i]).normalize());
    return pts.map((p, i) => {
        const prev = closed ? (i - 1 + n) % n : i - 1,
            next = i;
        const hasPrev = closed || i > 0,
            hasNext = closed || i < n - 1;
        let shift;
        if (hasPrev && hasNext) {
            const p1 = perpOf(prev),
                p2 = perpOf(next);
            const bis = p1.clone().add(p2);
            const k = 1 + p1.dot(p2);
            if (k < 1e-6) throw new Refusal('The path doubles back on itself.');
            shift = bis.multiplyScalar(side / k);
        } else shift = perpOf(hasNext ? next : prev).multiplyScalar(side);
        return p.clone().add(shift).addScaledVector(normal, height);
    });
}

const SQUARE = Math.cos(Math.PI / 180); // Follow Me takes a profile within one degree of square to its path (BUG-16)
const NOT_SQUARE =
    'The profile is not square to the path. Draw it square to the edge of the path that is nearest to it.';
const NOT_JOINED =
    'Follow Me could not join what it makes to the solid that the profile is on. Draw the profile a little off the solid, then Follow Me makes a solid of its own.';
const TOO_TIGHT =
    'The profile does not fit around this path, because the solid would run into itself. Draw the profile smaller, or nearer to the path.';

const TOO_STRAIGHT =
    'Follow Me cannot go round this path, because one of its corners is almost straight. Draw that side as one straight line, or bend it more.';

/** The normal of the plane of a path, which must be flat. A straight path lies in many planes, and any will do. */
function pathNormal(pts, closed, size) {
    const normal = new V3(),
        from = pts.map((p) => p.clone().sub(pts[0]));
    if (closed)
        from.forEach((p, i) =>
            normal.add(
                from
                    .at(i - 1)
                    .clone()
                    .cross(p),
            ),
        );
    else if (pts.length > 2) normal.crossVectors(from[1], pts[2].clone().sub(pts[1]));
    else {
        const d = from[1].clone().normalize();
        normal.crossVectors(d, Math.abs(d.z) < 0.9 ? AXES[2] : AXES[0]);
    }
    normal.normalize();
    if (from.some((p) => Math.abs(p.dot(normal)) > 1e-6 * size))
        throw new Refusal('Follow Me needs a flat path; these edges do not lie in one plane.');
    return normal;
}

/**
 * Where a profile stands on a path: the run `i` that is nearest to `mean`, then most square to `facing`, and the point `foot` of
 * it that is nearest. The path in `pts` is turned round if it has to be, because `sweep` has the profile look along it.
 */
function standsOn(pts, closed, size, mean, facing) {
    const n = pts.length,
        near = 1e-7 * size;
    const runs = (closed ? pts : pts.slice(1)).map((_, i) => {
        const a = pts[i],
            d = pts[(i + 1) % n].clone().sub(a);
        const foot = a.clone().addScaledVector(d, clamp(mean.clone().sub(a).dot(d) / d.lengthSq(), 0, 1));
        return { i, foot, dist: foot.distanceTo(mean), along: d.normalize().dot(facing) };
    });
    const dist = Math.min(...runs.map((r) => r.dist)) + near;
    const { i, foot, along } = runs
        .filter((r) => r.dist <= dist)
        .reduce((best, r) => (Math.abs(r.along) > Math.abs(best.along) ? r : best));
    if (Math.abs(along) < SQUARE) throw new Refusal(NOT_SQUARE);
    return along > 0
        ? { pts, i, foot, along }
        : { pts: pts.slice().reverse(), i: (2 * n - 2 - i) % n, foot, along: -along };
}

/**
 * Whether a profile runs into itself on its way, or touches itself: at a corner, where one of its sides would have to run back, or
 * beside another run of the path that is no neighbor. In the plane of the path, it takes the strip of each run between `low` and
 * `high`, the paths of its two sides. No final check sees the second: the kernel calls such a solid valid, and its volume counts
 * the shared place twice.
 */
function meetsItself(low, high, dirs, closed, normal, least) {
    if (
        [low, high].some((lane) =>
            dirs.some((d, i) => lane[(i + 1) % lane.length].clone().sub(lane[i]).dot(d) <= least),
        )
    )
        return true;
    const n = low.length,
        strips = low.slice(0, closed ? n : -1).map((p, i) => [p, low[(i + 1) % n], high[(i + 1) % n], high[i]]);
    const clear = (a, b) =>
        [a, b].some((strip) =>
            strip.some((p, k) => {
                const across = normal
                        .clone()
                        .cross(strip[(k + 1) % 4].clone().sub(p))
                        .normalize(),
                    [s, t] = [a, b].map((c) => c.map((at) => at.dot(across)));
                return Math.max(...s) + least < Math.min(...t) || Math.max(...t) + least < Math.min(...s);
            }),
        );
    return strips.some((a, i) =>
        strips.some((b, j) => j > i + 1 && !(closed && i === 0 && j === n - 1) && !clear(a, b)),
    );
}

/** The corners of a flat face, and points between them on every edge, which tell a curve or a groove from its mirror image. */
function outlinePoints(/** @type {Part['q']} */ q, faceId) {
    const f = q.face(faceId),
        points = f.outline.map((v) => q.position(v));
    for (const id of new Set(f.edgeIds.map((e) => q.edgeIdOf(e))))
        for (const t of [0.25, 0.5, 0.75]) points.push(q.edgePointAt(id, t));
    return points.map(vec);
}

/**
 * Whether the solid of Follow Me holds the outline of the profile, where it was drawn and along its edge of the path. Each
 * lane is a point of the outline and the two ends of the line that it runs along that edge, from corner to corner. Near a
 * corner, the next edge can cover the drawn place, so only what lies outside is wrong there. Where the corner cuts the lane
 * off before that place, nothing is wrong either, if the profile is `abreast` of the edge and not past its end.
 */
function holdsProfile(/** @type {K.Model} */ model, lanes, abreast) {
    const q = K.query(model),
        at = (p) => q.classifyPointInBody(arr(p));
    return lanes.every(([p, a, b]) => {
        const d = b.clone().sub(a),
            drawn = p.clone().sub(a).dot(d) / d.lengthSq();
        return (
            ((abreast && (drawn < 0 || drawn > 1)) || ['on', 'in'].includes(at(p)))
            && at(a.clone().lerp(b, 0.5)) === 'on'
        );
    });
}

/** Whether the solid of Follow Me has its right volume: the area of the profile times the length of the path through its centroid. */
function hasSweptVolume(/** @type {K.Model} */ model, area, through, closed) {
    const length = through.reduce((sum, p, i) => sum + (i || closed ? p.distanceTo(through.at(i - 1)) : 0), 0);
    const volume = K.query(model).massProperties()?.volume ?? NaN;
    return Math.abs(volume - area * length) <= 1e-6 * area * length;
}

/**
 * Workaround 2: after a bend of less than about 0.08 degrees, `sweep` still looks along the run before it, which leaves the last
 * end as much off square. So the points of that end go along the last run until it is square.
 */
async function squareEnd(/** @type {K.Model} */ model, run) {
    const [before, corner, end] = run.slice(-3);
    const along = end.clone().sub(corner).normalize(),
        q = K.query(model);
    if (along.dot(corner.clone().sub(before).normalize()) < SQUARE) return;
    const isEnd = ({ flat, normal, outline }) =>
        flat
        && along.dot(vec(normal)) > SQUARE
        && outline.every((v) => Math.abs(vec(q.position(v)).sub(end).dot(vec(normal))) < 1e-7);
    const id = q.faceIds().find((f) => isEnd(q.face(f)));
    const off = id ? along.clone().projectOnPlane(vec(q.face(id).normal)) : new V3();
    if (off.length() < 1e-9) return;
    const [x, y, z] = AXES.map((axis, i) => axis.clone().addScaledVector(along, -off.getComponent(i)));
    const matrix = new M4().makeBasis(x, y, z).setPosition(along.clone().multiplyScalar(off.dot(end)));
    must(
        await K.transformEntities(model, { entityIds: [id], matrix: kmat(matrix) }, { bend: 'fold', imprint: false }),
        'Follow Me',
    );
}

/**
 * The solid of a profile, alone in its model, swept along `path`, which goes through the point `mean` of the profile. `sweep` starts
 * at the end that is nearest to the profile, or on the run of a closed path. So the profile goes to the first point, or with `run`, the
 * number of its run of a closed path, to the middle of that. `turn` makes it square to its run, and takes that run of an open path to
 * the first. The path is drawn `aside`, off its plane, where it touches nothing, because a path that touches the outline adds a corner
 * to it.
 */
async function sweptAlong(/** @type {K.Model} */ model, profileFaceId, mean, path, run, turn, aside) {
    const closed = run !== null,
        start = closed ? path[run].clone().lerp(path[(run + 1) % path.length], 0.5) : path[0];
    const back = new M4().makeTranslation(mean.clone().negate()),
        there = new M4().makeTranslation(start).multiply(turn).multiply(back);
    must(await K.move(model, { matrix: kmat(there) }), 'Move');
    const points = path.map((p) => arr(p.clone().add(aside))),
        line = must(await K.draw.line(model, { points, closed }), 'Path');
    if (closed) must(await K.erase(model, { entityIds: line.created.faces }), 'Path');
    const swept = await K.sweep(model, { profileFaceId, pathEdgeIds: line.value.halfEdgeIds }, { position: 'keep' });
    // the one path of straight edges that it cannot take: a closed one with a bend of less than about 0.08 degrees
    if (swept.error?.code === 'path-curve-kind') throw new Refusal(TOO_STRAIGHT);
    must(swept, 'Follow Me');
    if (!closed && path.length > 2) await squareEnd(model, path);
    return model;
}

/**
 * The solid a profile makes along a path, as a new model in the part's frame, where the profile was drawn.
 * @param {Part} part
 */
async function followMeSolid(part, pathEdgeIds, profileFaceId) {
    const q = part.q,
        pf = q.face(profileFaceId);
    if (!pf) throw new Refusal('Click a face to use as the profile.');
    if (!pf.flat) throw new Refusal('The profile must be a flat face.');
    if (pf.holes.length)
        throw new Refusal(
            'Follow Me takes no profile with a hole yet. Follow the outline alone, then draw the hole on the end of what that made, and follow the same path to cut it out. Along a closed path, follow both, and subtract one group from the other.',
        );
    const { points, closed } = chainPath(part, pathEdgeIds),
        drawn = dropCollinear(points, closed),
        n = drawn.length;
    if (closed && n < 3) throw new Refusal('The path is too short to follow.');

    // read the profile alone: in the part, the path can add a corner to its outline
    const alone = await isolate(part.model.clone(), [profileFaceId]),
        outline = outlinePoints(K.query(alone), profileFaceId),
        mean = outline.reduce((sum, p) => sum.add(p), new V3()).divideScalar(outline.length);
    const size = Math.max(...drawn.map((p) => p.distanceTo(drawn[0]))),
        least = 1e-6 * size;
    const normal = pathNormal(drawn, closed, size),
        { pts, ...best } = standsOn(drawn, closed, size, mean, vec(pf.normal));

    const dirs = pts.slice(0, closed ? n : -1).map((p, i) => pts[(i + 1) % n].clone().sub(p).normalize());
    const frames = dirs.map((d) => new M4().makeBasis(d, normal.clone().cross(d), normal));
    /** The path that a point of the profile follows. */
    const pathOf = (p) => {
        const away = p.clone().sub(best.foot);
        return offsetPath(pts, closed, normal, away.dot(normal.clone().cross(dirs[best.i])), away.dot(normal));
    };
    const lanes = outline.map(pathOf),
        path = pathOf(mean);
    const flat = alone.clone();
    must(await K.move(flat, { matrix: kmat(frames[best.i].clone().setPosition(best.foot).invert()) }), 'Move');
    const { min, max } = K.query(flat).bounds(),
        sides = [min[1], max[1]].map((side) => offsetPath(pts, closed, normal, side, 0));
    if (meetsItself(sides[0], sides[1], dirs, closed, normal, least)) throw new Refusal(TOO_TIGHT);

    // a profile up to a degree off square is swept square to its run, and then tested where it was drawn
    const square = new THREE.Quaternion().setFromUnitVectors(vec(pf.normal), dirs[best.i]),
        first = closed ? new M4() : frames[0].clone().multiply(frames[best.i].clone().transpose()),
        turn = first.multiply(new M4().makeRotationFromQuaternion(square)),
        aside = normal.clone().multiplyScalar(3 * Math.max(...outline.map((p) => p.distanceTo(mean))));
    const result = await sweptAlong(alone, profileFaceId, mean, path, closed ? best.i : null, turn, aside);
    if (K.validate(result).problems?.length)
        throw new Refusal('Follow Me could not make a clean solid along this path.');

    // The kernel's `ok` is no proof (KA-1, BUG-3): look where the solid is, and how large. What cannot be tested is refused too.
    const abreast = Math.abs(mean.clone().sub(best.foot).dot(dirs[best.i])) <= least;
    if (
        !holdsProfile(
            result,
            outline.map((p, k) => [p, lanes[k][best.i], lanes[k][(best.i + 1) % n]]),
            abreast,
        )
    ) {
        throw new Refusal(
            best.along < 1 - 1e-12
                ? NOT_SQUARE
                : 'Follow Me would turn or move this profile, so it made nothing. Draw the profile at the path or beside it, not past its end.',
        );
    }
    const whole = q.massProperties({ faceIds: [profileFaceId] });
    if (!hasSweptVolume(result, whole?.area, pathOf(vec(whole?.areaCentroid ?? [NaN, NaN, NaN])), closed)) {
        throw new Refusal(
            'Follow Me would get a corner of this path wrong, so it made nothing. Draw the profile smaller, or nearer to the path.',
        );
    }
    return result;
}

/** Put what Follow Me made in the place of a profile that is a face of its own, as a solid beside what is there. Resolves to its faces. */
async function putBeside(/** @type {Tx} */ tx, /** @type {Part} */ part, /** @type {K.Model} */ swept, profileFaceId) {
    await eraseLoose(tx, part, [profileFaceId], []);
    const r = await tx.k(part, 'combine', (m) => K.insert(m, { other: swept }), 'insert');
    return r.created.faces;
}
/**
 * Whether what Follow Me made from a face of a solid goes out of that solid, and not into it: it lies just in front of the
 * face, and not just behind it. Asked at the first point where the answer is clear, because one on the outline lies on both.
 */
function goesOutward(/** @type {Part['q']} */ q, /** @type {K.Model} */ swept, faceId) {
    const sweptQ = K.query(swept),
        step = vec(q.face(faceId).normal).multiplyScalar(1e-4),
        points = outlinePoints(q, faceId),
        isIn = (/** @type {THREE.Vector3} */ p) => sweptQ.classifyPointInBody(arr(p)) === 'in';
    for (const [i, a] of points.entries())
        for (const b of points.slice(i + 1)) {
            const middle = a.clone().lerp(b, 0.5);
            if (isIn(middle.clone().add(step))) return true;
            if (isIn(middle.clone().sub(step))) return false;
        }
    return true;
}
/**
 * Make what Follow Me swept from a face of a solid a part of that solid, or cut it out of it where the path goes into the
 * solid. The kernel's answer is no proof, so the result is looked at. Nothing is selected then, so it resolves to no faces.
 * Workaround 16: `unite` leaves the solid apart when a line goes through it from the face that it stands on, as the path of a
 * straight pipe does. So the loose lines of the path are taken away, and drawn again at the end.
 */
async function joinSwept(
    /** @type {Tx} */ tx,
    /** @type {Part} */ part,
    /** @type {K.Model} */ swept,
    path,
    profileFaceId,
) {
    const q = part.q,
        loose = [...new Set(path.map((id) => q.edgeIdOf(id)))].filter((id) => q.edge(id).wire),
        places = loose.map((id) => placeOf(q, id)),
        solids = solidsOf(q).length,
        volume = volumeIn(q),
        most = volumeIn(K.query(swept)),
        adds = goesOutward(q, swept, profileFaceId);
    if (loose.length) await eraseLoose(tx, part, [], loose);
    const isChanged = await refusedAsNull(() =>
        combined(tx, part, swept, adds ? 'unite' : 'subtract', 'What Follow Me makes', new Map()),
    );
    if (!isChanged) throw new Refusal(NOT_JOINED);
    const change = (volumeIn(q) - volume) * (adds ? 1 : -1),
        // a groove can cut a solid in two, as a push through it can
        isRight = change > 1e-6 * most && change < (1 + 1e-6) * most && !(adds && solidsOf(q).length > solids);
    if (!isRight) throw new Refusal(NOT_JOINED);
    for (const ends of places) await tx.k(part, 'drawLine', (m) => K.draw.line(m, { points: ends.map(arr) }));
    if (K.validate(part.model).problems.length) throw new Refusal(NOT_JOINED);
    return [];
}

/* ───────────────────────────── 6. Display ───────────────────────────── */

/* What the page does when the core tells that an edit is over, in this order: the session follows, the view is drawn, the
   status line says the words, autosave (section 12) notes the change, and the test hook checks the document. */

const { state, selection, clearSelection, select, selectionEmpty, ctx } = createSession({ doc, contextIn, onDocument });
/**
 * The operations, asked for in the group that is edited now.
 * @type {{ [Name in keyof typeof ops]:
 *     (typeof ops)[Name] extends (inside: any, ...rest: infer Rest) => infer Made ? (...rest: Rest) => Made : never }}
 */
const edit = /** @type {any} */ (
    Object.fromEntries(Object.entries(ops).map(([name, run]) => [name, (...rest) => run(ctx().inst, ...rest)]))
);
/** `left`: the state that the tools worked on is gone. `shown`: the document was drawn, whole or with a part missing. */
const onShow = { left() {}, shown(/** @type {boolean} */ _whole) {} };
let shownIn = null; // the group that was edited at the last drawing
/**
 * Show what the document holds after an edit, undo or redo, or in another edit context. Nothing that goes wrong here
 * changes the outcome of the edit (API-20): every error is reported, and `onShow.shown` hears whether there was none.
 * `left`: the tools' state is over, as `onShow.left` says. So it is when the group that was shown last is no longer edited.
 * `built`: what is drawn for this document is there: `refuseUnshown` has just built it, or has refused another document
 * and left this one. So it is not built again, which could fail too, for example when memory is short.
 */
function show(left = false, built = false) {
    left ||= state.editInst !== shownIn;
    shownIn = state.editInst;
    const failed = [];
    for (const step of [clearPreview, () => syncView({ built }), ...(left ? [onShow.left] : [])]) {
        try {
            failed.push(.../** @type {any} */ (step() ?? []));
        } catch (e) {
            failed.push(e);
        }
    }
    for (const e of failed) reportError(e);
    onShow.shown(!failed.length);
}

/** What the user is told of a document that the display fails on. `name` says which: it can be a file or a stored model. */
const notShown = (name) => `${name} was not opened: it could not be shown.`;
/**
 * Draws a document in place of the open one and puts that back, before anything else knows of it. So one that the
 * display fails on is refused like one that cannot be read: it has touched neither the model, the undo list, the
 * units, the selection, the tools nor the browser's storage. Whoever calls this draws again afterwards.
 */
function refuseUnshown(next, name) {
    const open = { ...doc },
        was = { faces: [...selection.faces], edges: [...selection.edges], insts: [...selection.insts] };
    Object.assign(doc, next);
    try {
        clearPreview();
        syncView({ strict: true });
    } catch (e) {
        console.error(e);
        throw new Refusal(notShown(name));
    } finally {
        Object.assign(doc, open);
        select(was);
    }
}

onDocument('ended', ({ drawn, left, built }) => {
    if (drawn) show(left, built);
});
onDocument('ended', ({ words, error }) => setStatus(words, error));

const viewEl = $('#view');
const canvas = document.createElement('canvas');
canvas.tabIndex = 0;
viewEl.prepend(canvas);
/** @type {THREE.WebGLRenderer} */
let renderer = null; // made when the application starts, where a failure can be told
function makeRenderer() {
    // three.js gives no reason when WebGL 2 is missing, so look first. It takes the same context, because these are its settings too.
    if (!canvas.getContext('webgl2')) throw startFailure('start.unsupported', 'The browser gave no WebGL 2 context.');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    // after the listeners of three.js, which ask the browser for the context back, and make everything on the graphics card anew
    canvas.addEventListener('webglcontextlost', () =>
        showNotice(
            'view',
            'The browser has stopped drawing the model. Nothing is lost, and the view comes back by itself. If it does not, save a file and reload the page.',
            [['Save a file', commands.save]],
        ),
    );
    canvas.addEventListener('webglcontextrestored', () => {
        showNotice('view', '');
        requestRender();
    });
    new ResizeObserver(resize).observe(viewEl);
    watchDensity();
}
/** A screen with another density changes no size on the page, so nothing else tells of it. */
function watchDensity() {
    matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener(
        'change',
        () => {
            watchDensity();
            resize();
        },
        { once: true },
    );
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xe8ecef);
const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 4000);
camera.matrixAutoUpdate = false;

const sky = new THREE.HemisphereLight(0xffffff, 0xdcdcdc, 2.4); // with the sun, a white face that looks up is just below full white
sky.position.copy(AXES[2]); // three.js takes Y for up
scene.add(sky);
const sun = new THREE.DirectionalLight(0xffffff, 0.7);
const SUN_DIR = new V3(-0.42, -0.62, 1).normalize();
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
sun.shadow.radius = 2; // about as soft as in three.js 0.181, which ignored it for its soft shadows
scene.add(sun, sun.target);

const ground = new THREE.Mesh(
    new THREE.CircleGeometry(1, 72),
    new THREE.MeshBasicMaterial({ color: 0xdcdfd6, depthWrite: false }),
);
ground.renderOrder = -3;
ground.frustumCulled = false;
const groundShadow = new THREE.Mesh(
    new THREE.CircleGeometry(1, 72),
    new THREE.ShadowMaterial({ opacity: 0.2, depthWrite: false }),
);
groundShadow.receiveShadow = true;
groundShadow.renderOrder = -2;
groundShadow.frustumCulled = false;
scene.add(ground, groundShadow);

const AXIS_LENGTH = 2000; // meters, to either side
const axes = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true }));
axes.frustumCulled = false;
scene.add(axes);
{
    // the axes: red X, green Y, blue Z; the negative halves paler. cutAxes gives each half its two ends
    const col = [];
    for (const color of AXIS_COLORS) {
        const c1 = new THREE.Color(color),
            c2 = c1.clone().lerp(new THREE.Color(0xe8ecef), 0.6);
        for (const c of [c1, c1, c2, c2]) col.push(c.r, c.g, c.b);
    }
    axes.geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(col.length), 3));
    axes.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
}
/** The part of a ray from the origin that is inside every plane, as the distances where it begins and ends: equal when there is none. */
function insidePlanes(planes, along, length) {
    let from = 0,
        to = length;
    for (const { normal, constant } of planes) {
        const turn = normal.dot(along);
        if (turn > 0) from = Math.max(from, -constant / turn);
        else if (turn < 0) to = Math.min(to, -constant / turn);
        else if (constant < 0) to = 0;
    }
    return from < to ? [from, to] : [0, 0];
}
/** Ends each half of each axis a little outside the view. A browser may not draw a line at all that ends behind the eye or far outside the view. */
function cutAxes() {
    const wider = new M4().makeScale(0.9, 0.9, 1).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
    const { planes } = new THREE.Frustum().setFromProjectionMatrix(wider),
        at = axes.geometry.attributes.position;
    AXES.forEach((axis, i) =>
        [1, -1].forEach((way, half) => {
            const along = axis.clone().multiplyScalar(way);
            insidePlanes(planes, along, AXIS_LENGTH).forEach((t, end) =>
                at.setXYZ(4 * i + 2 * half + end, along.x * t, along.y * t, along.z * t),
            );
        }),
    );
    at.needsUpdate = true;
}

const lineMats = [];
const lineMat = (o) => {
    const m = new LineMaterial({ worldUnits: false, ...o });
    lineMats.push(m);
    return m;
};
/**
 * The mark of a selected face: dots in two tones, a core and a casing around it, with the paint visible between them (#432).
 * They are fixed on the screen, so they are as large on a steep face as on one seen square. Rows and dots are 5 CSS pixels
 * apart, so a strip 4 wide still shows some. `density` is the pixels to a CSS pixel. A whole number of pixels from row to
 * row makes every dot look the same.
 */
const DOTS = {
    uniforms: { density: { value: 1 } },
    vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
        uniform float density;
        const vec3 CORE = vec3(11, 59, 168) / 255.0, CASING = vec3(1); // as the screen shows them, without a conversion
        void main() {
            float row = floor(5.0 * density + 0.5), two = 2.0 * row; // every second row is shifted by half a step
            vec2 at = floor(gl_FragCoord.xy);
            float from = min(distance(mod(at, two), vec2(row)), distance(mod(at + row, two), vec2(row))) / density;
            float soft = 0.5 / density;
            float covered = 1.0 - smoothstep(1.8 - soft, 1.8 + soft, from);
            if (covered == 0.0) discard;
            gl_FragColor = vec4(mix(CORE, CASING, smoothstep(1.0 - soft, 1.0 + soft, from)), covered);
        }`,
};
const faceOpts = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
const mats = {
    front: new THREE.MeshLambertMaterial({
        vertexColors: true,
        side: THREE.FrontSide,
        shadowSide: THREE.DoubleSide,
        ...faceOpts,
    }),
    back: new THREE.MeshLambertMaterial({ color: 0x8fa2bc, side: THREE.BackSide, ...faceOpts }),
    frontFade: new THREE.MeshLambertMaterial({
        vertexColors: true,
        side: THREE.FrontSide,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
    }),
    backFade: new THREE.MeshLambertMaterial({
        color: 0x8fa2bc,
        side: THREE.BackSide,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
    }),
    edge: lineMat({ color: 0x1c1c21, linewidth: 1.5 }),
    edgeFade: lineMat({ color: 0x1c1c21, linewidth: 1, transparent: true, opacity: 0.22, depthWrite: false }),
    selFace: new THREE.ShaderMaterial({
        ...DOTS,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
    }),
    hoverFace: new THREE.MeshBasicMaterial({
        color: 0xe8813a,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
    }),
    selEdge: lineMat({ color: 0x1d5bea, linewidth: 3.2, depthTest: false, transparent: true }), // so it is drawn after the dots
    overlay: lineMat({ vertexColors: true, linewidth: 1.8, depthTest: false, transparent: true }),
};

/** Geometry buffers of one part, from one tessellation frame, with what snapping reads. */
function buildGeo(part, frame = null) {
    frame ??= K.tessellate(part.model).frame({ curvature: false, faceDebug: false });
    let count = 0;
    for (const f of frame.faces) count += f.triangleVertexCount;
    const pos = new Float32Array(count * 3),
        nor = new Float32Array(count * 3),
        col = new Float32Array(count * 3);
    const ranges = new Map(),
        tint = new THREE.Color();
    let o = 0;
    for (const f of frame.faces) {
        const n = f.triangleVertexCount * 3;
        pos.set(f.positions.subarray(0, n), o);
        nor.set(f.normals.subarray(0, n), o);
        const c = part.colors.get(f.face.id);
        if (c) tint.set(c);
        else tint.setRGB(1, 1, 1);
        for (let i = 0; i < n; i += 3) {
            col[o + i] = tint.r;
            col[o + i + 1] = tint.g;
            col[o + i + 2] = tint.b;
        }
        ranges.set(f.face.id, [o, n]);
        o += n;
    }
    const faces = new THREE.BufferGeometry();
    faces.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    faces.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    faces.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const seg = [],
        edges = new Map(),
        box = new THREE.Box3();
    for (const e of frame.edges) {
        const p = e.points;
        for (let i = 0; i < p.length; i += 3) box.expandByPoint(new V3(p[i], p[i + 1], p[i + 2]));
        edges.set(e.id, { id: e.id, pts: p, curved: !!e.curved, soft: !!e.soft, startId: e.startId, endId: e.endId });
        if (e.soft) continue;
        for (let i = 0; i + 5 < p.length; i += 3) seg.push(p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4], p[i + 5]);
    }
    for (let i = 0; i < pos.length; i += 3) box.expandByPoint(new V3(pos[i], pos[i + 1], pos[i + 2]));
    let lines = null;
    if (seg.length) {
        lines = new LineSegmentsGeometry();
        lines.setPositions(seg);
    }
    return {
        faces,
        lines,
        pos,
        ranges,
        edges,
        box,
        count,
        serial: ++buildGeo.serial,
        dispose() {
            faces.dispose();
            lines?.dispose();
        },
    };
}
buildGeo.serial = 0;

/**
 * Points snapping reads, in the part's frame: corners, midpoints, centers, edge polylines.
 * @param {Part} part
 */
function localSnap(part) {
    const g = part.geo;
    if (g.snap) return g.snap;
    const q = part.q,
        verts = [],
        mids = [],
        centers = [],
        edges = [];
    for (const id of q.vertexIds()) verts.push({ p: q.position(id), vid: id });
    for (const e of g.edges.values()) {
        if (e.soft) continue;
        edges.push(e);
        const closedLoop = e.startId === e.endId;
        if (!e.curved) {
            const p = e.pts,
                n = p.length;
            mids.push({ p: [(p[0] + p[n - 3]) / 2, (p[1] + p[n - 2]) / 2, (p[2] + p[n - 1]) / 2], edgeId: e.id });
        } else {
            if (!closedLoop) {
                const m = q.edgePointAt(e.id, 0.5);
                if (m) mids.push({ p: m, edgeId: e.id });
            }
            const cv = q.edgeCurve(e.id);
            if (cv && (cv.kind === 'arc' || cv.kind === 'ellipse') && cv.center)
                centers.push({ p: cv.center, edgeId: e.id });
        }
    }
    g.snap = { verts, mids, centers, edges };
    return g.snap;
}

/** @typedef {ReturnType<typeof makePlacement>} Placement */
/** @type {Map<string, Placement>} */
const placements = new Map(); // 'root' or an instance id → what is drawn for it
function makePlacement(key) {
    const g = new THREE.Group();
    g.matrixAutoUpdate = false;
    const front = new THREE.Mesh(new THREE.BufferGeometry(), mats.front);
    front.castShadow = true;
    front.receiveShadow = true;
    const back = new THREE.Mesh(new THREE.BufferGeometry(), mats.back);
    const lines = new LineSegments2(new LineSegmentsGeometry(), mats.edge);
    for (const o of [front, back, lines]) {
        o.frustumCulled = false;
        g.add(o);
    }
    scene.add(g);
    return {
        key,
        g,
        front,
        back,
        lines,
        inst: null,
        part: /** @type {Part} */ (null),
        matrix: IDENT,
        inv: new M4(),
        world: null,
    };
}
function setPlacementGeo(pl, geo, faded) {
    pl.front.geometry = geo.faces;
    pl.back.geometry = geo.faces;
    pl.front.visible = pl.back.visible = geo.count > 0;
    pl.front.material = faded ? mats.frontFade : mats.front;
    pl.back.material = faded ? mats.backFade : mats.back;
    pl.front.castShadow = !faded;
    pl.lines.visible = !!geo.lines;
    if (geo.lines) pl.lines.geometry = geo.lines;
    pl.lines.material = faded ? mats.edgeFade : mats.edge;
}
function ctxPlacement() {
    const c = ctx();
    return placements.get(c.inst ? c.inst.id : 'root');
}

/** Corner, midpoint, center and edge candidates of a placement in world space, cached. */
function worldSnap(pl) {
    const key = pl.part.geo.serial + '|' + pl.matrix.elements.join(',');
    if (pl.world?.key === key) return pl.world;
    const s = localSnap(pl.part),
        m = pl.matrix;
    const pt = (x) => ({ ...x, p: vec(x.p).applyMatrix4(m), pl });
    const edges = s.edges.map((e) => {
        const pts = [];
        for (let i = 0; i < e.pts.length; i += 3)
            pts.push(new V3(e.pts[i], e.pts[i + 1], e.pts[i + 2]).applyMatrix4(m));
        return { id: e.id, pts, curved: e.curved, pl };
    });
    pl.world = { key, verts: s.verts.map(pt), mids: s.mids.map(pt), centers: s.centers.map(pt), edges };
    return pl.world;
}

const selGroup = new THREE.Group();
scene.add(selGroup);
const hoverMesh = new THREE.Mesh(new THREE.BufferGeometry(), mats.hoverFace);
hoverMesh.matrixAutoUpdate = false;
hoverMesh.visible = false;
hoverMesh.frustumCulled = false;
hoverMesh.renderOrder = 5;
scene.add(hoverMesh);
const overlayObj = new LineSegments2(new LineSegmentsGeometry(), mats.overlay);
overlayObj.visible = false;
overlayObj.frustumCulled = false;
overlayObj.renderOrder = 20;
scene.add(overlayObj);
const previewPl = makePlacement('preview');
previewPl.g.visible = false;
let previewGeo = null,
    previewHidden = null,
    previewing = false; // also while only placements are moved

/** The triangles of some faces, from the buffers that `buildGeo` made. */
function facesGeometry(g, faceIds) {
    const chunks = [];
    let n = 0;
    for (const id of faceIds) {
        const r = g.ranges.get(id);
        if (r) {
            chunks.push(r);
            n += r[1];
        }
    }
    const pos = new Float32Array(n);
    let o = 0;
    for (const [s, len] of chunks) {
        pos.set(g.pos.subarray(s, s + len), o);
        o += len;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return geo;
}

/** The twelve edges of a box that a matrix places, as the ends of line segments in the world. */
function boxLines(b, matrix) {
    const k = [0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
        new V3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(matrix),
    );
    return [
        [0, 1],
        [2, 3],
        [4, 5],
        [6, 7],
        [0, 2],
        [1, 3],
        [4, 6],
        [5, 7],
        [0, 4],
        [1, 5],
        [2, 6],
        [3, 7],
    ].flatMap(([i, j]) => [k[i].x, k[i].y, k[i].z, k[j].x, k[j].y, k[j].z]);
}

/** Marks what is selected, where it is drawn: during a preview that is the preview. An id that is not drawn has no mark. */
function updateSelectionOverlay() {
    for (const o of /** @type {THREE.Mesh[]} */ ([...selGroup.children])) {
        selGroup.remove(o);
        o.geometry?.dispose();
    }
    const c = ctx(),
        drawn = previewGeo ?? c.part.geo;
    if (drawn && selection.faces.size) {
        const m = new THREE.Mesh(facesGeometry(drawn, selection.faces), mats.selFace);
        m.matrixAutoUpdate = false;
        m.matrix.copy(c.matrix);
        m.frustumCulled = false;
        m.renderOrder = 4;
        selGroup.add(m);
    }
    const seg = [];
    for (const id of selection.edges) {
        const e = drawn?.edges.get(id);
        if (!e) continue;
        const p = e.pts;
        for (let i = 0; i + 5 < p.length; i += 3) {
            const a = new V3(p[i], p[i + 1], p[i + 2]).applyMatrix4(c.matrix),
                b = new V3(p[i + 3], p[i + 4], p[i + 5]).applyMatrix4(c.matrix);
            seg.push(a.x, a.y, a.z, b.x, b.y, b.z);
        }
    }
    for (const inst of selection.insts) {
        const pl = placements.get(inst.id);
        if (!pl) continue;
        const b = pl.part.geo.box;
        if (b.isEmpty()) continue;
        seg.push(...boxLines(b, pl.g.matrix));
    }
    if (seg.length) {
        const g = new LineSegmentsGeometry();
        g.setPositions(seg);
        const l = new LineSegments2(g, mats.selEdge);
        l.frustumCulled = false;
        l.renderOrder = 10;
        selGroup.add(l);
    }
    requestRender();
}

setHover.id = undefined; // the face that is lit
function setHover(faceId) {
    if (setHover.id === faceId) return;
    setHover.id = faceId;
    hoverMesh.geometry.dispose();
    const c = ctx();
    if (faceId && c.part.geo?.ranges.has(faceId)) {
        hoverMesh.geometry = facesGeometry(c.part.geo, [faceId]);
        hoverMesh.matrix.copy(c.matrix);
        hoverMesh.visible = true;
    } else hoverMesh.visible = false;
    requestRender();
}

setOverlay.list = null; // the lines that are drawn
/** Tool overlay: world line segments [{ a, b, color }], drawn over everything. */
function setOverlay(list) {
    setOverlay.list = list;
    if (!list || !list.length) {
        if (overlayObj.visible) {
            overlayObj.visible = false;
            requestRender();
        }
        return;
    }
    const pos = [],
        col = [],
        c = new THREE.Color();
    for (const s of list) {
        pos.push(s.a.x, s.a.y, s.a.z, s.b.x, s.b.y, s.b.z);
        c.set(s.color ?? 0x26221d);
        col.push(c.r, c.g, c.b, c.r, c.g, c.b);
    }
    overlayObj.geometry.dispose();
    overlayObj.geometry = new LineSegmentsGeometry();
    overlayObj.geometry.setPositions(pos);
    overlayObj.geometry.setColors(col);
    overlayObj.visible = true;
    requestRender();
}
const axisOf = (dir) => {
    const d = dir.clone().normalize();
    for (let i = 0; i < 3; i++) if (Math.abs(Math.abs(d.dot(AXES[i])) - 1) < 1e-6) return i;
    return null;
};
const rubber = (a, b) => {
    const k = axisOf(b.clone().sub(a));
    return { a, b, color: k === null ? 0x26221d : AXIS_COLORS[k] };
};
const polyLines = (pts, color, closed = true) =>
    pts
        .map((p, i) => (closed || i < pts.length - 1 ? { a: p, b: pts[(i + 1) % pts.length], color } : null))
        .filter(Boolean);

/** Draw a kernel frame (a dry run or a transform plan), or without one the part of `c`, in place of the context's own geometry. */
function showPreviewFrame(frame, c) {
    const geo = buildGeo(c.part, frame);
    setPlacementGeo(previewPl, geo, false);
    previewPl.g.matrix.copy(c.matrix);
    previewPl.g.visible = true;
    previewGeo?.dispose();
    previewGeo = geo;
    const pl = placements.get(c.inst ? c.inst.id : 'root');
    if (pl && previewHidden !== pl) {
        if (previewHidden) previewHidden.g.visible = true;
        previewHidden = pl;
    }
    if (pl) pl.g.visible = false;
    previewing = true;
    updateSelectionOverlay();
}
function previewInstances(insts, world) {
    for (const inst of insts) {
        const pl = placements.get(inst.id);
        if (pl) pl.g.matrix.copy(world).multiply(inst.matrix);
    }
    previewing = true;
    updateSelectionOverlay();
}
function clearPreview() {
    previewPl.g.visible = false;
    if (previewHidden) {
        previewHidden.g.visible = true;
        previewHidden = null;
    }
    previewGeo?.dispose();
    previewGeo = null;
    for (const pl of placements.values()) pl.g.matrix.copy(pl.matrix);
    if (previewing) updateSelectionOverlay();
    previewing = false;
    requestRender();
}

/** What is drawn for a part that cannot be drawn: nothing, so that the rest of the view has something to read. */
const buildNothing = (part) => Object.assign(buildGeo(part, { faces: [], edges: [] }), { undrawn: true });
/** Drop the selected ids that no longer exist. */
function dropGone() {
    const c = ctx(),
        q = c.part.q;
    for (const id of [...selection.faces]) if (q.kindOf(id) !== 'face') selection.faces.delete(id);
    for (const id of [...selection.edges]) if (q.kindOf(id) !== 'edge') selection.edges.delete(id);
    for (const i of [...selection.insts]) if (!doc.insts.includes(i) || c.inst) selection.insts.delete(i);
}
/** One placement for the model itself and for each instance, and none for those that are gone. */
function placeParts(c) {
    const want = new Map([['root', null], ...doc.insts.map((i) => /** @type {const} */ ([i.id, i]))]);
    for (const [key, pl] of placements)
        if (!want.has(key)) {
            scene.remove(pl.g);
            placements.delete(key);
        }
    for (const [key, inst] of want) {
        const pl = placements.get(key) || makePlacement(key);
        placements.set(key, pl);
        pl.inst = inst;
        pl.part = inst ? defOf(inst).part : doc.root;
        pl.matrix = inst ? inst.matrix : IDENT;
        pl.inv.copy(pl.matrix).invert();
        pl.g.matrix.copy(pl.matrix);
        setPlacementGeo(pl, pl.part.geo, !!c.inst && c.inst !== inst);
    }
}
/**
 * Bring what is drawn in line with the document. `show` calls it after every commit, undo and redo.
 * What cannot be drawn is skipped, and its errors are the answer. With `strict`, a picture is drawn at once and the
 * first error is thrown: for a document that is only kept if it can be shown. With `built`, a part keeps the buffers
 * that it has.
 */
function syncView({ strict = false, built = false } = {}) {
    const failed = [];
    const attempt = (work) => {
        try {
            work();
        } catch (e) {
            if (strict) throw e;
            failed.push(e);
        }
    };
    const c = ctx();
    const parts = new Set([doc.root, ...doc.insts.map((i) => defOf(i).part)]);
    const old = [];
    for (const p of parts) {
        if (built && p.geo && !p.geo.undrawn) continue;
        if (p.geo) old.push(p.geo);
        p.geo = null;
        attempt(() => {
            p.geo = buildGeo(p);
        });
        p.geo ??= buildNothing(p);
    }
    placeParts(c);
    for (const g of old) g.dispose();
    for (const step of [
        dropGone,
        () => setHover(null),
        updateSelectionOverlay,
        fitShadow,
        updatePanel,
        () => activeTool()?.changed?.(),
    ])
        attempt(step);
    if (strict) {
        // an error leaves three.js where it was, for example in the shadow map: every later picture would go there
        try {
            renderer.render(scene, camera);
        } catch (e) {
            renderer.resetState();
            throw e;
        }
    }
    requestRender();
    return failed;
}

function worldBox() {
    const box = new THREE.Box3();
    for (const pl of placements.values()) {
        const b = pl.part?.geo?.box;
        if (!b || b.isEmpty()) continue;
        box.union(b.clone().applyMatrix4(pl.matrix));
    }
    return box;
}
function fitShadow() {
    const box = worldBox();
    if (box.isEmpty()) box.set(new V3(-3, -3, 0), new V3(3, 3, 3));
    box.expandByPoint(new V3(0, 0, 0));
    const s = box.getBoundingSphere(new THREE.Sphere());
    const R = Math.max(s.radius, 1) * 1.25;
    sun.target.position.copy(s.center);
    sun.target.updateMatrixWorld();
    sun.position.copy(s.center).addScaledVector(SUN_DIR, R * 3);
    const sc = sun.shadow.camera;
    sc.left = -R * 2.2;
    sc.right = R * 2.2;
    sc.top = R * 2.2;
    sc.bottom = -R * 2.2;
    sc.near = R * 0.2;
    sc.far = R * 8;
    sc.updateProjectionMatrix();
    const G = Math.max(R * 80, 400);
    ground.scale.setScalar(G);
    groundShadow.scale.setScalar(G);
    ground.position.set(0, 0, -0.004);
    groundShadow.position.set(0, 0, -0.002);
}

let renderQueued = false;
function requestRender() {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(() => {
        renderQueued = false;
        renderer.render(scene, camera);
        activeTool()?.frame?.();
        if (slowRows.length) setTimeout(fillSlowRows); // the browser shows the frame first
    });
}
/** The size of the view in CSS pixels. Only `resize` reads it from the page: a read for each point that snapping looks at took most of its time. */
const viewSize = { w: 1, h: 1 };
function resize() {
    const w = viewEl.clientWidth || 1,
        h = viewEl.clientHeight || 1;
    Object.assign(viewSize, { w, h });
    const density = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setDrawingBufferSize(w, h, density);
    DOTS.uniforms.density.value = density;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    cutAxes();
    for (const m of lineMats) m.resolution.set(w, h);
    requestRender();
}

/* ───────────────────────────── 7. Camera ───────────────────────────── */

const cam = { pos: new V3(8, -10, 6), yaw: 2.2, pitch: 0.45 };
camBasis.last = null; // its last answer
/** Where the camera looks (d), its right (r) and its up (u). One answer serves until the camera turns, so its vectors are frozen: clone one to change it. */
function camBasis() {
    const { yaw, pitch } = cam;
    if (camBasis.last?.yaw === yaw && camBasis.last.pitch === pitch) return camBasis.last;
    const cp = Math.cos(pitch);
    const d = new V3(cp * Math.cos(yaw), cp * Math.sin(yaw), -Math.sin(pitch));
    const r = new V3(Math.sin(yaw), -Math.cos(yaw), 0);
    const u = new V3().crossVectors(r, d);
    for (const v of [d, r, u]) Object.freeze(v);
    camBasis.last = { yaw, pitch, d, r, u };
    return camBasis.last;
}
function applyCamera() {
    const { d, r, u } = camBasis();
    camera.matrix.makeBasis(r, u, d.clone().negate()).setPosition(cam.pos);
    camera.matrixWorld.copy(camera.matrix);
    camera.matrixWorldInverse.copy(camera.matrix).invert();
    camera.matrixWorldNeedsUpdate = false;
    camera.position.copy(cam.pos);
    cutAxes();
    requestRender();
}
camera.updateMatrixWorld = function () {
    this.matrixWorld.copy(this.matrix);
    this.matrixWorldInverse.copy(this.matrix).invert();
};

function rayAt(x, y) {
    const { w, h } = viewSize;
    const p = new V3((x / w) * 2 - 1, 1 - (y / h) * 2, 0.5).unproject(camera);
    return { o: cam.pos.clone(), d: p.sub(cam.pos).normalize() };
}
function project(p) {
    const { w, h } = viewSize;
    const behind = p.clone().sub(cam.pos).dot(camBasis().d) <= camera.near;
    const v = p.clone().project(camera);
    return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, behind };
}
function rayPlane(ray, point, normal) {
    const dn = ray.d.dot(normal);
    if (Math.abs(dn) < 1e-9) return null;
    const t = point.clone().sub(ray.o).dot(normal) / dn;
    return t > 1e-9 ? ray.o.clone().addScaledVector(ray.d, t) : null;
}
/** The point of the line (p, dir) nearest a ray. */
function lineNearRay(p, dir, ray) {
    const w = p.clone().sub(ray.o),
        a = dir.dot(dir),
        b = dir.dot(ray.d),
        c = ray.d.dot(ray.d),
        d = dir.dot(w),
        e = ray.d.dot(w);
    const den = a * c - b * b;
    if (Math.abs(den) < 1e-12) return p.clone();
    return p.clone().addScaledVector(dir, (b * e - c * d) / den);
}

/** The first face a world ray meets, over every placement. */
function pickWorld(ray, only = null) {
    let best = null;
    for (const pl of placements.values()) {
        if (pl === previewPl || (only && pl !== only) || !pl.part?.geo?.count) continue;
        const o = ray.o.clone().applyMatrix4(pl.inv),
            d = ray.d.clone().transformDirection(pl.inv);
        const h = pl.part.q.pickFace(arr(o), arr(d));
        if (!h) continue;
        const point = vec(h.point).applyMatrix4(pl.matrix),
            dist = point.distanceTo(ray.o);
        if (!best || dist < best.dist) best = { pl, faceId: h.faceId, point, local: h.point, dist };
    }
    return best;
}
/**
 * A hit's surface normal in world space, turned toward the viewer unless `raw`.
 * @param {{ pl: Placement, faceId: string, point: THREE.Vector3, local: Point }} hit
 */
function hitNormal(hit, raw = false) {
    const q = hit.pl.part.q,
        f = q.face(hit.faceId);
    const n = f?.flat && f.normal ? f.normal : q.tangentPlane(hit.faceId, hit.local)?.normal;
    if (!n) return AXES[2].clone();
    const w = vec(n).transformDirection(hit.pl.matrix);
    if (!raw && w.dot(cam.pos.clone().sub(hit.point)) < 0) w.negate();
    return w;
}
function pointUnder(x, y) {
    const ray = rayAt(x, y);
    const hit = pickWorld(ray);
    if (hit) return hit.point;
    const g = rayPlane(ray, new V3(), AXES[2]);
    if (g && g.distanceTo(cam.pos) < 2000) return g;
    const box = worldBox();
    const c = box.isEmpty() ? new V3() : box.getCenter(new V3());
    return rayPlane(ray, c, camBasis().d.clone().negate()) || cam.pos.clone().addScaledVector(ray.d, 10);
}

function orbitBy(dx, dy, pivot) {
    const b0 = camBasis();
    const off = cam.pos.clone().sub(pivot);
    const a = off.dot(b0.r),
        b = off.dot(b0.u),
        c = off.dot(b0.d);
    cam.yaw -= dx * 0.0065;
    cam.pitch = clamp(cam.pitch + dy * 0.0065, -Math.PI / 2, Math.PI / 2);
    const b1 = camBasis();
    cam.pos.copy(pivot).addScaledVector(b1.r, a).addScaledVector(b1.u, b).addScaledVector(b1.d, c);
    applyCamera();
}
function panBy(dx, dy, pivot) {
    const b = camBasis();
    const depth = Math.max(0.1, pivot.clone().sub(cam.pos).dot(b.d));
    const s = (2 * depth * Math.tan((camera.fov * Math.PI) / 360)) / viewSize.h;
    cam.pos.addScaledVector(b.r, -dx * s).addScaledVector(b.u, dy * s);
    applyCamera();
}
function zoomAt(x, y, factor) {
    const p = pointUnder(x, y);
    const off = cam.pos.clone().sub(p);
    const len = off.length() * factor;
    if (len < 0.08 && factor < 1) return;
    cam.pos.copy(p).add(off.setLength(Math.min(len, 3000)));
    applyCamera();
}
function zoomFit() {
    const box = worldBox();
    if (box.isEmpty()) box.set(new V3(-3, -3, 0), new V3(3, 3, 3));
    const s = box.getBoundingSphere(new THREE.Sphere());
    const { w, h } = viewSize;
    const half = (camera.fov * Math.PI) / 360;
    const fit = Math.min(half, Math.atan((Math.tan(half) * w) / h));
    cam.pos.copy(s.center).addScaledVector(camBasis().d, (-Math.max(s.radius, 0.5) / Math.sin(fit)) * 1.04);
    applyCamera();
}
const VIEWS = {
    iso: [2.18, 0.5],
    top: [Math.PI / 2, Math.PI / 2],
    front: [Math.PI / 2, 0],
    right: [Math.PI, 0],
    back: [-Math.PI / 2, 0],
    left: [0, 0],
};
function setView(name) {
    [cam.yaw, cam.pitch] = VIEWS[name];
    zoomFit();
}

/* ───────────────────────────── 8. Inference ───────────────────────────── */

const SNAP = { point: 11, edge: 8 };
const COLORS = {
    endpoint: '#22a046',
    midpoint: '#12b5cb',
    center: '#b832d6',
    edge: '#e11d48',
    face: '#2563eb',
    origin: '#e0a800',
};
const remembered = [];
const dwell = { key: '', timer: 0 };
const snapDot = $('#snapdot'),
    snapLabel = $('#snaplabel');
/** What picking is limited to: the group being edited, or null for everything. The parts outside it are faded, and only give snaps. */
const editedPl = () => (ctx().inst ? ctxPlacement() : null);
const hex = (n) => '#' + n.toString(16).padStart(6, '0');

/** Whether no face hides a point. While a group is edited only its own faces do, as the others are drawn faded. */
function isVisible(p) {
    const d = p.clone().sub(cam.pos),
        dist = d.length();
    if (dist < 1e-9) return true;
    const h = pickWorld({ o: cam.pos.clone(), d: d.multiplyScalar(1 / dist) }, editedPl());
    return !h || h.dist > dist - Math.max(2e-3, dist * 2e-3);
}

/** Edges that pass within the edge tolerance of the cursor, each with its nearest point. */
function edgesNear(x, y, ray, px = SNAP.edge, onlyPl = null) {
    const out = [];
    for (const pl of placements.values()) {
        if (pl === previewPl || !pl.part?.geo || (onlyPl && pl !== onlyPl)) continue;
        for (const e of worldSnap(pl).edges) {
            let best = null,
                sa = project(e.pts[0]);
            for (let i = 0; i + 1 < e.pts.length; i++) {
                const sb = project(e.pts[i + 1]);
                if (!sa.behind && !sb.behind) {
                    const vx = sb.x - sa.x,
                        vy = sb.y - sa.y,
                        l2 = vx * vx + vy * vy;
                    const t = l2 ? clamp(((x - sa.x) * vx + (y - sa.y) * vy) / l2, 0, 1) : 0;
                    const dd = Math.hypot(sa.x + vx * t - x, sa.y + vy * t - y);
                    if (dd <= px && (!best || dd < best.dd)) best = { dd, i };
                }
                sa = sb;
            }
            if (!best) continue;
            const a = e.pts[best.i],
                b = e.pts[best.i + 1],
                dir = b.clone().sub(a);
            const p = lineNearRay(a, dir, ray);
            const t = clamp(p.clone().sub(a).dot(dir) / (dir.dot(dir) || 1), 0, 1);
            out.push({ pl, id: e.id, dd: best.dd, a, b, curved: e.curved, p: a.clone().addScaledVector(dir, t) });
        }
    }
    return out.sort((m, n) => m.dd - n.dd);
}

infer.last = undefined; // its last answer
/**
 * Where the cursor points, by screen-space inference. `from` is the point a rubber line
 * starts at, when there is one. Returns { p, type, label, color, hit, front, axis?, ref?, pl?, vid?, edgeId? }.
 * `front` is the first face under the cursor. `hit` is the same, but while a group is edited, its own faces come before the faded ones.
 */
function infer(x, y, { from = null, noLock = false } = {}) {
    const ray = rayAt(x, y);
    const front = pickWorld(ray),
        own = editedPl(),
        hit = (own && pickWorld(ray, own)) || front;
    const lock = noLock || !from ? null : (state.shiftAxis ?? state.lockAxis);
    const cands = [];
    const add = (p, pri, type, label, color, px, extra) => {
        const s = project(p);
        if (s.behind) return;
        const dd = Math.hypot(s.x - x, s.y - y);
        if (dd <= px) cands.push({ p, pri, type, label, color, dd, ...extra });
    };
    add(new V3(), 0, 'origin', 'Origin', COLORS.origin, SNAP.point, {});
    for (const pl of placements.values()) {
        if (pl === previewPl || !pl.part?.geo) continue;
        const s = worldSnap(pl);
        for (const v of s.verts) add(v.p, 0, 'endpoint', 'Endpoint', COLORS.endpoint, SNAP.point, { pl, vid: v.vid });
        for (const v of s.mids)
            add(v.p, 1, 'midpoint', 'Midpoint', COLORS.midpoint, SNAP.point, { pl, edgeId: v.edgeId });
        for (const v of s.centers) add(v.p, 2, 'center', 'Center', COLORS.center, SNAP.point, { pl, edgeId: v.edgeId });
    }
    const near = edgesNear(x, y, ray);
    if (from && lock === null) {
        for (const e of near) {
            if (e.curved) continue;
            for (let k = 0; k < 3; k++) {
                const dir = e.b.clone().sub(e.a);
                const onEdge = lineNearRay(e.a, dir, { o: from, d: AXES[k] });
                const t = onEdge.clone().sub(e.a).dot(dir) / (dir.dot(dir) || 1);
                const onAxis = from.clone().addScaledVector(AXES[k], onEdge.clone().sub(from).dot(AXES[k]));
                if (t < -1e-9 || t > 1 + 1e-9 || onAxis.distanceTo(onEdge) > 1e-6 || onAxis.distanceTo(from) < 1e-6)
                    continue;
                add(onEdge, 3, 'edge-axis', 'On Edge, ' + AXIS_NAMES[k].slice(3), hex(AXIS_COLORS[k]), SNAP.point, {
                    axis: k,
                    pl: e.pl,
                    edgeId: e.id,
                });
            }
        }
        for (const r of remembered)
            for (let k = 0; k < 3; k++) {
                const t = r.clone().sub(from).dot(AXES[k]);
                if (Math.abs(t) < 1e-6) continue;
                add(
                    from.clone().addScaledVector(AXES[k], t),
                    4,
                    'level',
                    'Level with Point',
                    hex(AXIS_COLORS[k]),
                    SNAP.point,
                    { axis: k, ref: r },
                );
            }
        for (let k = 0; k < 3; k++) {
            const p = lineNearRay(from, AXES[k], ray);
            if (p.distanceTo(from) > 1e-6)
                add(p, 5, 'axis', AXIS_NAMES[k], hex(AXIS_COLORS[k]), SNAP.edge, { axis: k });
        }
    }
    for (const e of near) add(e.p, 6, 'edge', 'On Edge', COLORS.edge, SNAP.edge + 0.5, { pl: e.pl, edgeId: e.id });
    for (const r of remembered) {
        if (from && r.distanceTo(from) < 1e-6) continue;
        for (let k = 0; k < 3; k++) {
            const p = lineNearRay(r, AXES[k], ray);
            if (p.distanceTo(r) > 1e-6)
                add(p, 7, 'from', 'From Point', hex(AXIS_COLORS[k]), SNAP.edge, { axis: k, ref: r });
        }
    }
    cands.sort((a, b) => a.pri - b.pri || a.dd - b.dd);
    let res = null;
    for (const c of cands) {
        if ((c.pri <= 3 || c.pri === 6) && !isVisible(c.p)) continue; // hidden behind a face
        res = c;
        break;
    }
    if (!res) {
        if (hit)
            res = {
                p: hit.point.clone(),
                type: 'face',
                label: 'On Face',
                color: COLORS.face,
                pl: hit.pl,
                faceId: hit.faceId,
            };
        else {
            const g = rayPlane(ray, new V3(), AXES[2]);
            if (g && g.distanceTo(cam.pos) < 3000) res = { p: g, type: 'ground', label: '', color: null };
            else
                res = {
                    p:
                        rayPlane(ray, from || new V3(), camBasis().d.clone().negate())
                        || cam.pos.clone().addScaledVector(ray.d, 10),
                    type: 'free',
                    label: '',
                    color: null,
                };
        }
    }
    res.hit = hit;
    res.front = front;
    if (lock !== null) {
        // A locked point is projected onto the axis.
        const hard = res.type !== 'face' && res.type !== 'ground' && res.type !== 'free' && res.type !== 'from';
        const p = hard
            ? from.clone().addScaledVector(AXES[lock], res.p.clone().sub(from).dot(AXES[lock]))
            : lineNearRay(from, AXES[lock], ray);
        res = {
            ...res,
            p,
            type: 'axis',
            axis: lock,
            locked: true,
            label: (hard ? res.label + ' · ' : '') + AXIS_NAMES[lock] + ' (locked)',
            color: hex(AXIS_COLORS[lock]),
            ref: hard ? res.p : null,
        };
    }
    // Resting on a point remembers it for alignment.
    const key = ['endpoint', 'midpoint', 'center'].includes(res.type)
        ? `${res.p.x.toFixed(6)},${res.p.y.toFixed(6)},${res.p.z.toFixed(6)}`
        : '';
    if (key !== dwell.key) {
        clearTimeout(dwell.timer);
        dwell.timer = 0;
        dwell.key = key;
        if (key) {
            const p = res.p.clone();
            dwell.timer = setTimeout(() => {
                dwell.timer = 0;
                if (remembered.some((r) => r.distanceTo(p) < 1e-6)) return;
                remembered.push(p);
                if (remembered.length > 4) remembered.shift();
            }, 260);
        }
    }
    infer.last = res;
    return res;
}
function showSnap(res, x, y) {
    if (!res || !res.color) {
        snapDot.style.display = 'none';
        snapLabel.style.display = 'none';
        return;
    }
    const s = project(res.p);
    snapDot.style.display = 'block';
    snapDot.style.left = s.x + 'px';
    snapDot.style.top = s.y + 'px';
    snapDot.style.background = res.color;
    if (res.label) {
        snapLabel.style.display = 'block';
        snapLabel.textContent = res.label;
        snapLabel.style.left = x + 16 + 'px';
        snapLabel.style.top = y + 18 + 'px';
    } else snapLabel.style.display = 'none';
}
const hideSnap = () => showSnap(null);
function stopDwell() {
    clearTimeout(dwell.timer);
    dwell.timer = 0;
    dwell.key = '';
}
function forgetPoints() {
    remembered.length = 0;
    stopDwell();
}
/** The dotted reference a snap leans on: back to a remembered point. */
const refLine = (res) =>
    res?.ref ? [{ a: res.ref, b: res.p, color: res.axis != null ? AXIS_COLORS[res.axis] : 0x888888 }] : [];

/* ───────────────────────────── 9. Tools ───────────────────────────── */

/*
 * A tool may have, beside its handlers `move`, `click`, `down`, `up` and the like:
 *   value(text)  applies a typed value, or answers false when the step has no use for one. Text that it cannot read it
 *                refuses with a Refusal that says why and shows an example
 *   takes()      whether a typed value means something at this step
 *   lengths      its values are lengths, so letters such as the m of 2.4m belong to them
 *   grabs(ev)    whether a drag of one finger from here begins a step; without it, one always does
 */
const tools = {};
const activeTool = () => tools[state.tool];
const measure = { label: 'Measurements', value: '', refused: false }; // refused: the typed text, which stays to be corrected
function setMeasure(label, value) {
    measure.label = label;
    measure.value = value;
    drawMeasure();
}
function drawMeasure() {
    $('#vcb-label').textContent = measure.label;
    const box = $('#vcb');
    box.textContent = state.typing ?? measure.value;
    box.classList.toggle('typing', state.typing !== null);
    box.classList.toggle('refused', state.typing !== null && measure.refused);
}
/** @param {string | null} text */
function setTyping(text, refused = false) {
    state.typing = text;
    measure.refused = refused;
    drawMeasure();
}
function endValue() {
    if (state.typing !== null) setTyping(null);
}
function setStatus(text, err = false) {
    const el = $('#status');
    el.textContent = text || '';
    el.title = text || '';
    el.classList.toggle('err', !!err && !!text);
    placeStatus();
}
/** A message too long for its place in the bar is shown whole, in a strip above it. That way nothing moves, and the view keeps its size. */
function placeStatus() {
    const el = $('#status');
    el.classList.remove('long');
    el.classList.toggle('long', !!el.textContent && el.scrollWidth > el.clientWidth);
}
window.addEventListener('resize', placeStatus);
/** What a preview says, such as why the edit would be refused. Not while the line still says why the text in the box was. */
function previewSays(text, error = false) {
    if (!measure.refused) setStatus(text, error);
}

function setTool(id) {
    if (!tools[id]) return;
    activeTool()?.cancel?.();
    activeTool()?.deactivate?.();
    state.tool = id;
    state.lockAxis = null;
    state.shiftAxis = null;
    setTyping(null);
    forgetPoints();
    hideSnap();
    setOverlay(null);
    setHover(null);
    clearPreview();
    setMeasure(tools[id].measure || 'Measurements', '');
    for (const b of $$('.tool')) b.classList.toggle('on', b.dataset.tool === id);
    $('#hint').replaceChildren(textElement('b', tools[id].name), ` — ${tools[id].hint}`);
    canvas.style.cursor = tools[id].cursor || 'crosshair';
    tools[id].activate?.();
    requestRender();
}

/**
 * The tools forget what they held: the edit that a typed value would change, a path, and the gesture in progress, which
 * only the active tool has. Ids and points mean something only in the state and the group they were taken from.
 */
function resetTools() {
    for (const t of Object.values(tools)) t.forget?.();
    activeTool()?.reset?.();
}
onShow.left = resetTools;

function enterGroup(inst) {
    activeTool()?.cancel?.();
    state.editInst = inst;
    clearSelection();
    show(true);
    setStatus(
        `Editing “${defOf(inst).name}”. Every copy changes with it. Press Esc when done.${isStretched(ctx()) ? ` ${STRETCHED} its sizes are not shown.` : ''}`,
    );
}
function exitGroup() {
    if (!state.editInst) return;
    const inst = state.editInst;
    activeTool()?.cancel?.();
    state.editInst = null;
    clearSelection();
    if (doc.insts.includes(inst)) selection.insts.add(inst);
    show(true);
    setStatus('');
    edit.removeIfEmpty(inst, () => ctx().inst);
}

/** What is under the cursor: an edge or face of the context, or (outside a group) a group instance. */
function pickEntity(x, y, { edges = true } = {}) {
    const ray = rayAt(x, y),
        c = ctx(),
        cpl = ctxPlacement();
    if (edges && cpl) {
        const e = edgesNear(x, y, ray, SNAP.edge, cpl).find((n) => isVisible(n.p));
        if (e) return { kind: 'edge', id: e.id, point: e.p };
    }
    const hit = pickWorld(ray, editedPl());
    if (!hit) return null;
    if (hit.pl === cpl) return { kind: 'face', id: hit.faceId, hit, point: hit.point };
    if (!c.inst && hit.pl.inst) return { kind: 'inst', inst: hit.pl.inst, hit, point: hit.point };
    return null;
}
let namedGroup = null; // the group that the last click of `faceForClick` named, which a second click enters
/**
 * The face of the context that a click is on, for a tool that works on one face. Without one, it says why: `ask`, or that
 * the face is in a group, or outside the one being edited. A double-click enters the group, as in Select.
 */
function faceForClick(ev, ask, err = false) {
    const e = pickEntity(ev.x, ev.y, { edges: false }),
        named = namedGroup;
    namedGroup = null;
    if (e?.kind === 'face') return e;
    if (e && ev.clicks > 1 && e.inst === named) {
        enterGroup(e.inst);
        return null;
    }
    if (e) {
        namedGroup = e.inst;
        setStatus(`This face is in the group “${defOf(e.inst).name}”. Double-click it to edit the group.`);
    } else if (state.editInst && pickWorld(rayAt(ev.x, ev.y)))
        beginsNothing(
            `This face is not in “${defOf(state.editInst).name}”, the group you are editing. Leave that group to work on it.`,
        );
    else beginsNothing(ask, err);
    return null;
}
const currentTarget = () =>
    selectionEmpty() ? null : { ids: [...selection.faces, ...selection.edges], insts: [...selection.insts] };
/** With nothing selected, a transform tool takes what the cursor is on: a corner, an edge, a face or a group. */
function targetFromSnap(snap, x, y) {
    const c = ctx(),
        cpl = ctxPlacement();
    if (snap.pl === cpl) {
        if (snap.type === 'endpoint' && snap.vid) return { ids: [snap.vid], insts: [] };
        if (['midpoint', 'edge', 'edge-axis'].includes(snap.type) && snap.edgeId)
            return { ids: [snap.edgeId], insts: [] };
    }
    const e = pickEntity(x, y, { edges: false });
    if (e) return e.kind === 'inst' ? { ids: [], insts: [e.inst] } : { ids: [e.id], insts: [] };
    if (!c.inst && snap.pl?.inst) return { ids: [], insts: [snap.pl.inst] };
    return null;
}
function previewTransform(target, world) {
    const c = ctx();
    if (target.insts?.length) previewInstances(target.insts, world);
    if (target.ids?.length)
        requestPreview(async () => {
            const local = ctxInv(c).multiply(world).multiply(c.matrix);
            const plan = K.planTransform(
                c.part.model,
                { entityIds: target.ids, matrix: kmat(local) },
                { bend: 'fold' },
            );
            if (plan.ok === false) {
                previewSays(plan.message, true);
                return;
            }
            if (plan.preview) {
                showPreviewFrame(K.tessellate(plan.preview).frame({ curvature: false, faceDebug: false }), c);
                previewSays(plan.note || '');
            }
        });
}
/** The world bounding box of a transform target. */
function targetBox(target) {
    const box = new THREE.Box3(),
        c = ctx(),
        g = c.part.geo,
        p = new V3();
    for (const id of target.ids || []) {
        const r = g.ranges.get(id),
            e = g.edges.get(id);
        if (r)
            for (let i = r[0]; i < r[0] + r[1]; i += 3)
                box.expandByPoint(p.set(g.pos[i], g.pos[i + 1], g.pos[i + 2]).applyMatrix4(c.matrix));
        else if (e)
            for (let i = 0; i < e.pts.length; i += 3)
                box.expandByPoint(p.set(e.pts[i], e.pts[i + 1], e.pts[i + 2]).applyMatrix4(c.matrix));
    }
    for (const inst of target.insts || []) {
        const b = defOf(inst).part.geo?.box;
        if (b && !b.isEmpty()) box.union(b.clone().applyMatrix4(inst.matrix));
    }
    return box;
}

/** The drawing plane through p0: the face under the cursor when p0 lies in it, or null. In an edited group, its own face comes first, then a faded one. */
function planeAt(p0, { hit, front }) {
    for (const face of [hit, front]) {
        if (!face) continue;
        const n = hitNormal(face);
        if (Math.abs(face.point.clone().sub(p0).dot(n)) < 1e-6)
            return { n, host: face.pl === ctxPlacement() ? face.faceId : null };
    }
    return null;
}
function planeAxes(n) {
    const u = Math.abs(n.z) > 0.9999 ? new V3(1, 0, 0) : new V3().crossVectors(AXES[2], n).normalize();
    return { u, v: new V3().crossVectors(n, u).normalize() };
}
/**
 * The second point of a planar shape. While it is loose the plane is read again from the
 * face now under the cursor; a point snapped off the plane picks the axis plane that holds it.
 */
function loosePoint(tool, ev) {
    const snap = infer(ev.x, ev.y, { from: tool.p0, noLock: true });
    const ray = rayAt(ev.x, ev.y);
    const under = planeAt(tool.p0, snap);
    const soft = ['face', 'ground', 'free'].includes(snap.type);
    if (under) {
        tool.n = under.n;
        tool.host = under.host;
    } else if (!soft) {
        const d = snap.p.clone().sub(tool.p0);
        if (d.length() > 1e-9 && Math.abs(d.dot(tool.n)) > 1e-6 * d.length()) {
            let best = null;
            for (const a of AXES) {
                const off = Math.abs(d.dot(a)) / d.length();
                if (!best || off < best.off) best = { a, off };
            }
            if (best.off < 1e-6) {
                tool.n = best.a.clone();
                if (tool.n.dot(cam.pos.clone().sub(tool.p0)) < 0) tool.n.negate();
                tool.host = null;
            }
        }
    } else if (snap.type === 'ground' && Math.abs(tool.p0.z) < 1e-9 && !tool.host) tool.n = AXES[2].clone();
    let p = soft ? rayPlane(ray, tool.p0, tool.n) : null;
    if (!p) p = snap.p.clone().addScaledVector(tool.n, -snap.p.clone().sub(tool.p0).dot(tool.n));
    return { p, snap };
}

const segHitsRect = (a, b, r) => {
    const inside = (p) => p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1;
    if (inside(a) || inside(b)) return true;
    const cross = (p, q, s, t) => {
        const d = (q.x - p.x) * (t.y - s.y) - (q.y - p.y) * (t.x - s.x);
        if (Math.abs(d) < 1e-12) return false;
        const u = ((s.x - p.x) * (t.y - s.y) - (s.y - p.y) * (t.x - s.x)) / d,
            w = ((s.x - p.x) * (q.y - p.y) - (s.y - p.y) * (q.x - p.x)) / d;
        return u >= 0 && u <= 1 && w >= 0 && w <= 1;
    };
    const k = [
        { x: r.x0, y: r.y0 },
        { x: r.x1, y: r.y0 },
        { x: r.x1, y: r.y1 },
        { x: r.x0, y: r.y1 },
    ];
    return k.some((s, i) => cross(a, b, s, k[(i + 1) % 4]));
};

tools.select = {
    name: 'Select',
    key: 'Space',
    cursor: 'default',
    hint: 'Click to select; Shift adds. Double-click a face for its edges, a group to edit it; triple-click for the whole body. Drag right selects what is inside, drag left what is crossed.',
    press: null,
    down(ev) {
        this.press = { x: ev.x, y: ev.y, box: false };
    },
    move(ev) {
        if (!this.press) return;
        if (!this.press.box && Math.hypot(ev.x - this.press.x, ev.y - this.press.y) > 5) this.press.box = true;
        if (this.press.box) {
            const m = $('#marquee'),
                p = this.press;
            m.style.display = 'block';
            m.classList.toggle('cross', ev.x < p.x);
            m.style.left = Math.min(p.x, ev.x) + 'px';
            m.style.top = Math.min(p.y, ev.y) + 'px';
            m.style.width = Math.abs(ev.x - p.x) + 'px';
            m.style.height = Math.abs(ev.y - p.y) + 'px';
        }
    },
    up(ev) {
        const p = this.press;
        this.press = null;
        $('#marquee').style.display = 'none';
        if (!p) return;
        if (p.box) this.boxSelect(p, ev);
        else this.clickAt(ev);
        updateSelectionOverlay();
        updatePanel();
    },
    cancel() {
        this.press = null;
        $('#marquee').style.display = 'none';
    },
    clickAt(ev) {
        const e = pickEntity(ev.x, ev.y),
            q = ctx().part.q;
        if (ev.clicks >= 2 && e?.kind === 'inst') {
            enterGroup(e.inst);
            return;
        }
        if (!e) {
            if (ev.clicks >= 2 && state.editInst) exitGroup();
            else if (!ev.shift) clearSelection();
            return;
        }
        const set = e.kind === 'inst' ? selection.insts : e.kind === 'edge' ? selection.edges : selection.faces;
        const key = e.kind === 'inst' ? e.inst : e.id;
        if (ev.clicks === 1) {
            if (ev.shift) {
                if (set.has(key)) set.delete(key);
                else set.add(key);
            } else {
                clearSelection();
                set.add(key);
            }
        } else if (e.kind !== 'inst') {
            set.add(key);
            if (ev.clicks === 2) {
                if (e.kind === 'face')
                    for (const id of q.face(e.id)?.edgeIds || []) selection.edges.add(q.edgeIdOf(id));
                else for (const f of q.edge(e.id)?.faceIds || []) selection.faces.add(f);
            } else {
                const body = q.bodyOf(e.id);
                for (const f of body?.faceIds || []) selection.faces.add(f);
                for (const id of body?.edgeIds || []) {
                    const k = q.edgeIdOf(id);
                    if (k) selection.edges.add(k);
                }
            }
        }
    },
    boxSelect(p, ev) {
        const r = {
            x0: Math.min(p.x, ev.x),
            x1: Math.max(p.x, ev.x),
            y0: Math.min(p.y, ev.y),
            y1: Math.max(p.y, ev.y),
        };
        const windowed = ev.x >= p.x,
            c = ctx(),
            q = c.part.q;
        if (!ev.shift) clearSelection();
        const inside = (s) => !s.behind && s.x >= r.x0 && s.x <= r.x1 && s.y >= r.y0 && s.y <= r.y1;
        const state2 = new Map(); // edge id → 'in' | 'cross' | 'out'
        for (const e of worldSnap(ctxPlacement()).edges) {
            const s = e.pts.map(project);
            const all = s.every(inside);
            let any = all;
            for (let i = 0; !any && i + 1 < s.length; i++)
                any = !s[i].behind && !s[i + 1].behind && segHitsRect(s[i], s[i + 1], r);
            state2.set(e.id, all ? 'in' : any ? 'cross' : 'out');
            if (windowed ? all : any) selection.edges.add(e.id);
        }
        for (const f of q.faceIds()) {
            const es = (q.face(f)?.edgeIds || []).map((id) => state2.get(q.edgeIdOf(id)) || 'out');
            if (!es.length) continue;
            if (windowed ? es.every((s) => s === 'in') : es.some((s) => s !== 'out')) selection.faces.add(f);
        }
        if (!c.inst)
            for (const inst of doc.insts) {
                const b = defOf(inst).part.geo?.box;
                if (!b || b.isEmpty()) continue;
                const k = [0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
                    project(
                        new V3(
                            i & 1 ? b.max.x : b.min.x,
                            i & 2 ? b.max.y : b.min.y,
                            i & 4 ? b.max.z : b.min.z,
                        ).applyMatrix4(inst.matrix),
                    ),
                );
                const all = k.every(inside);
                const any =
                    all
                    || [
                        [0, 1],
                        [2, 3],
                        [4, 5],
                        [6, 7],
                        [0, 2],
                        [1, 3],
                        [4, 6],
                        [5, 7],
                        [0, 4],
                        [1, 5],
                        [2, 6],
                        [3, 7],
                    ].some(([i, j]) => !k[i].behind && !k[j].behind && segHitsRect(k[i], k[j], r));
                if (windowed ? all : any) selection.insts.add(inst);
            }
    },
};

tools.line = {
    name: 'Line',
    key: 'L',
    measure: 'Length',
    hint: 'Click a start point, then each next point. Type a length and press Enter. Arrow keys lock an axis. The chain ends when a face forms or splits; Esc ends it.',
    from: null,
    dir: null,
    chain: [],
    ids: [],
    busy() {
        return !!this.from;
    },
    lengths: true,
    takes() {
        return !!this.from;
    },
    move(ev) {
        const s = infer(ev.x, ev.y, { from: this.from });
        showSnap(s, ev.x, ev.y);
        if (!this.from) {
            setOverlay(refLine(s));
            return;
        }
        this.dir = s.p.clone().sub(this.from);
        setOverlay([rubber(this.from, s.p), ...refLine(s)]);
        setMeasure('Length', formatLength(this.dir.length()));
    },
    click(ev) {
        this.place(infer(ev.x, ev.y, { from: this.from }).p.clone());
    },
    place(p) {
        if (!this.from) {
            this.from = p;
            this.chain = [p.clone()];
            this.ids = [];
            return;
        }
        if (p.distanceTo(this.from) < 1e-7) return;
        const a = this.from,
            chain = this.chain,
            ids = this.ids;
        this.from = p.clone();
        chain.push(p.clone());
        edit.line([a, p]).then((r) => {
            if (this.chain !== chain) return;
            if (!r) {
                this.reset();
                return;
            }
            ids.push(...r.halfEdgeIds);
            if (r.faces.length) this.reset();
            else if (chain.length > 3 && p.distanceTo(chain[0]) < 1e-7) {
                this.reset();
                edit.closeChain(chain.slice(0, -1), ids);
            }
        });
    },
    value(text) {
        const len = parseSize(text, true);
        if (!this.from) return false;
        const axis = state.lockAxis;
        let d = this.dir && this.dir.length() > 1e-9 ? this.dir.clone().normalize() : null;
        if (axis !== null) d = AXES[axis].clone().multiplyScalar(d && d.dot(AXES[axis]) < 0 ? -1 : 1);
        if (!d) return false;
        this.place(this.from.clone().addScaledVector(d, len));
        setOverlay(null);
        return true;
    },
    reset() {
        this.from = null;
        this.dir = null;
        this.chain = [];
        this.ids = [];
        setOverlay(null);
        setMeasure('Length', '');
    },
    cancel() {
        this.reset();
    },
};

tools.rect = {
    name: 'Rectangle',
    key: 'R',
    measure: 'Dimensions',
    hint: 'Click a corner, then the opposite corner. It draws on the face under the cursor, else on the ground. Type two sizes, such as 8x10, and press Enter.',
    p0: null,
    n: null,
    host: null,
    a: 0,
    b: 0,
    busy() {
        return !!this.p0;
    },
    lengths: true,
    takes() {
        return !!this.p0;
    },
    corners(a = this.a, b = this.b) {
        const { u, v } = planeAxes(this.n),
            p = this.p0;
        const c = [
            p.clone(),
            p.clone().addScaledVector(u, a),
            p.clone().addScaledVector(u, a).addScaledVector(v, b),
            p.clone().addScaledVector(v, b),
        ];
        if (a * b < 0) [c[1], c[3]] = [c[3], c[1]];
        return c;
    },
    move(ev) {
        if (!this.p0) {
            const s = infer(ev.x, ev.y);
            showSnap(s, ev.x, ev.y);
            return;
        }
        const { p, snap } = loosePoint(this, ev);
        const { u, v } = planeAxes(this.n),
            d = p.clone().sub(this.p0);
        let a = d.dot(u),
            b = d.dot(v),
            label = null;
        if (Math.abs(a) > 1e-9 && Math.abs(Math.abs(a) - Math.abs(b)) < 0.035 * Math.max(Math.abs(a), Math.abs(b))) {
            b = Math.sign(b) * Math.abs(a);
            label = 'Square';
        }
        this.a = a;
        this.b = b;
        showSnap(label ? { ...snap, p: this.corners()[2], label, color: snap.color || '#26221d' } : snap, ev.x, ev.y);
        setOverlay(polyLines(this.corners(), 0x26221d));
        setMeasure('Dimensions', `${formatLength(Math.abs(a))}, ${formatLength(Math.abs(b))}`);
    },
    click(ev) {
        if (!this.p0) {
            const s = infer(ev.x, ev.y);
            const pl = planeAt(s.p, s);
            this.p0 = s.p.clone();
            this.n = pl ? pl.n : AXES[2].clone();
            this.host = pl ? pl.host : null;
            this.a = this.b = 0;
            return;
        }
        this.move(ev);
        this.commit();
    },
    commit() {
        if (Math.abs(this.a) < 1e-7 || Math.abs(this.b) < 1e-7) return;
        const corners = this.corners(),
            { host } = this;
        this.reset();
        edit.rectangle(corners, host);
    },
    value(text) {
        const typed = parsePair(text);
        if (!this.p0) return false;
        const a = typed[0] ?? Math.abs(this.a),
            b = typed[1] ?? Math.abs(this.b); // one left out is the pointer's
        if (!(a > 0) || !(b > 0)) return false;
        this.a = (this.a < 0 ? -1 : 1) * a;
        this.b = (this.b < 0 ? -1 : 1) * b;
        this.commit();
        return true;
    },
    reset() {
        this.p0 = null;
        this.host = null;
        setOverlay(null);
        setMeasure('Dimensions', '');
    },
    cancel() {
        this.reset();
    },
};

const circlePoints = (c, n, r, count = 48) => {
    const { u, v } = planeAxes(n),
        out = [];
    for (let i = 0; i < count; i++) {
        const t = (i / count) * Math.PI * 2;
        out.push(
            c
                .clone()
                .addScaledVector(u, Math.cos(t) * r)
                .addScaledVector(v, Math.sin(t) * r),
        );
    }
    return out;
};
tools.circle = {
    name: 'Circle',
    key: 'C',
    measure: 'Radius',
    hint: 'Click the center, then a point on the circle. It draws on the face under the cursor, else on the ground. Type a radius and press Enter.',
    p0: null,
    n: null,
    host: null,
    r: 0,
    busy() {
        return !!this.p0;
    },
    lengths: true,
    takes() {
        return !!this.p0;
    },
    move(ev) {
        if (!this.p0) {
            const s = infer(ev.x, ev.y);
            showSnap(s, ev.x, ev.y);
            return;
        }
        const { p, snap } = loosePoint(this, ev);
        this.r = p.distanceTo(this.p0);
        showSnap(snap, ev.x, ev.y);
        setOverlay([...polyLines(circlePoints(this.p0, this.n, this.r), 0x26221d), rubber(this.p0, p)]);
        setMeasure('Radius', formatLength(this.r));
    },
    click(ev) {
        if (!this.p0) {
            const s = infer(ev.x, ev.y),
                pl = planeAt(s.p, s);
            this.p0 = s.p.clone();
            this.n = pl ? pl.n : AXES[2].clone();
            this.host = pl ? pl.host : null;
            this.r = 0;
            return;
        }
        this.move(ev);
        this.commit();
    },
    commit() {
        if (this.r < 1e-6) return;
        const { p0, n, host, r } = this;
        this.reset();
        edit.circle(p0, r, n, host);
    },
    value(text) {
        const r = parseSize(text);
        if (!this.p0) return false;
        this.r = r;
        this.commit();
        return true;
    },
    reset() {
        this.p0 = null;
        this.host = null;
        setOverlay(null);
        setMeasure('Radius', '');
    },
    cancel() {
        this.reset();
    },
};

/** Points of the arc from a to b through m. */
function arcPoints(a, b, m, count = 32) {
    const mid = a.clone().add(b).multiplyScalar(0.5),
        chord = a.distanceTo(b);
    const w = m.clone().sub(mid),
        s = w.length();
    if (s < 1e-9 || chord < 1e-9) return [a, b];
    w.normalize();
    const R = ((chord * chord) / 4 + s * s) / (2 * s);
    const center = mid.clone().addScaledVector(w, s - R);
    const axis = a.clone().sub(center).cross(m.clone().sub(center)).normalize();
    const total = 2 * Math.atan2(chord / 2, R - s);
    const out = [],
        v0 = a.clone().sub(center);
    for (let i = 0; i <= count; i++) out.push(center.clone().add(v0.clone().applyAxisAngle(axis, (total * i) / count)));
    return out;
}
tools.arc = {
    name: 'Arc',
    key: 'A',
    measure: 'Length',
    hint: 'Click the two ends of the arc, then pull out its bulge and click. Type a chord length, then a bulge, and press Enter.',
    a: null,
    b: null,
    m: null,
    busy() {
        return !!this.a;
    },
    lengths: true,
    takes() {
        return !!this.a;
    },
    bulgeAt(p) {
        const mid = this.a.clone().add(this.b).multiplyScalar(0.5),
            ch = this.b.clone().sub(this.a).normalize();
        const w = p.clone().sub(mid);
        w.addScaledVector(ch, -w.dot(ch));
        return mid.add(w);
    },
    move(ev) {
        const s = infer(ev.x, ev.y, { from: this.b ? null : this.a });
        showSnap(s, ev.x, ev.y);
        if (!this.a) return;
        if (!this.b) {
            this.dir = s.p.clone().sub(this.a);
            setOverlay([rubber(this.a, s.p)]);
            setMeasure('Length', formatLength(this.dir.length()));
            return;
        }
        this.m = this.bulgeAt(s.p);
        const mid = this.a.clone().add(this.b).multiplyScalar(0.5);
        setOverlay([
            ...polyLines(arcPoints(this.a, this.b, this.m), 0x26221d, false),
            { a: mid, b: this.m, color: 0x888888 },
        ]);
        setMeasure('Bulge', formatLength(this.m.distanceTo(mid)));
    },
    click(ev) {
        const s = infer(ev.x, ev.y, { from: this.b ? null : this.a });
        if (!this.a) {
            this.a = s.p.clone();
            return;
        }
        if (!this.b) {
            if (s.p.distanceTo(this.a) > 1e-7) {
                this.b = s.p.clone();
                setMeasure('Bulge', '');
            }
            return;
        }
        this.m = this.bulgeAt(s.p);
        this.commit();
    },
    commit() {
        const mid = this.a.clone().add(this.b).multiplyScalar(0.5);
        if (!this.m || this.m.distanceTo(mid) < 1e-7) return;
        const { a, b, m } = this;
        this.reset();
        edit.arc(a, b, m);
    },
    value(text) {
        const len = parseSize(text);
        if (!this.a) return false;
        if (!this.b) {
            if (!this.dir || this.dir.length() < 1e-9) return false;
            this.b = this.a.clone().addScaledVector(this.dir.clone().normalize(), len);
            setMeasure('Bulge', '');
            return true;
        }
        const mid = this.a.clone().add(this.b).multiplyScalar(0.5);
        if (!this.m || this.m.distanceTo(mid) < 1e-9) return false;
        this.m = mid.clone().addScaledVector(this.m.clone().sub(mid).normalize(), len);
        this.commit();
        return true;
    },
    reset() {
        this.a = this.b = this.m = null;
        setOverlay(null);
        setMeasure('Length', '');
    },
    cancel() {
        this.reset();
    },
};

/**
 * The second click of a double-click, in Push/Pull and Offset. It ends the step that the first click began with the last
 * distance, outward or inward as that was, and without one it ends it with nothing. How far the pointer moved between the
 * two clicks does not matter. When the first click ended a step instead, this one begins no other.
 */
function repeatDistance(tool) {
    if (!tool.s) return;
    const d = tool.last ?? 0;
    setMeasure('Distance', formatLength(Math.abs(d)));
    setStatus(''); // not what the small move measured, or why it was refused
    tool.commit(d);
}
/** The box shows the size that an edit got, once it is made: where one was typed, the pointer's was another. Not while the next step goes on. */
function showSize(tool, text) {
    if (activeTool() === tool && !tool.s) setMeasure(tool.measure, text);
}
/** The first click found nothing to begin a step on. So it is not the first of a double-click, and a quick one after it begins the step. */
function beginsNothing(text, error = false) {
    pointer.last.n = 0;
    setStatus(text, error);
}

tools.push = {
    name: 'Push/Pull',
    key: 'P',
    measure: 'Distance',
    hint: 'Click a face, move, click again (or drag). It snaps level with other points and flush with parallel faces. Type a distance; double-click a face to repeat the last one.',
    s: null,
    done: null, // the last push, which a typed distance corrects: its id, its face, and its `way`, 1 or -1
    last: null, // the last distance tried, which a double-click repeats
    made: null, // the last distance that was not refused
    busy() {
        return !!this.s;
    },
    lengths: true,
    takes() {
        return !!(this.s || this.done);
    },
    move(ev) {
        if (!this.s) {
            const e = pickEntity(ev.x, ev.y, { edges: false });
            setHover(e?.kind === 'face' ? e.id : null);
            hideSnap();
            return;
        }
        const s = this.s,
            snap = infer(ev.x, ev.y, { noLock: true });
        let d = null,
            shown = null;
        if (['endpoint', 'midpoint', 'center', 'edge', 'origin'].includes(snap.type)) {
            const t = snap.p.clone().sub(s.p0).dot(s.n);
            if (Math.abs(t) > 1e-7) {
                d = t;
                shown = { ...snap, label: 'Level with ' + snap.label.replace('On ', '') };
            }
        }
        if (!shown && (snap.type === 'face' || snap.front?.pl !== snap.hit?.pl)) {
            // through a faded face, the edges of the pushed face show too
            const face = this.flush(snap);
            if (face) {
                d = face.point.clone().sub(s.p0).dot(s.n);
                shown = { ...snap, p: face.point, label: 'Flush with Face', color: COLORS.face };
            }
        }
        if (d === null) d = lineNearRay(s.p0, s.n, rayAt(ev.x, ev.y)).sub(s.p0).dot(s.n);
        showSnap(shown, ev.x, ev.y);
        s.d = d;
        setOverlay([{ a: s.p0, b: s.p0.clone().addScaledVector(s.n, d), color: 0xe8813a }]);
        setMeasure('Distance', formatLength(Math.abs(d)));
        this.preview();
    },
    /** The face under the cursor that the push can end flush with. In an edited group a faded face counts too, and first, as it is the one in sight. */
    flush({ front, hit }) {
        const s = this.s;
        return [front, hit].find(
            (f) =>
                f
                && !(f.pl === s.pl && f.faceId === s.faceId)
                && Math.abs(Math.abs(hitNormal(f, true).dot(s.n)) - 1) < 1e-6
                && Math.abs(f.point.clone().sub(s.p0).dot(s.n)) > 1e-7,
        );
    },
    preview() {
        const s = this.s,
            c = ctx();
        requestPreview(async () => {
            if (Math.abs(s.d) < 1e-7) {
                clearPreview();
                return;
            }
            let part, refused;
            try {
                part = await previewPush(c, s.faceId, s.d / s.scale);
            } catch (e) {
                if (!(e instanceof Refusal)) throw e;
                refused = e.message;
            }
            if (this.s !== s) return;
            if (part) showPreviewFrame(null, { ...c, part });
            previewSays(refused ?? '', !!refused);
        });
    },
    click(ev) {
        if (ev.clicks > 1 && !namedGroup) {
            repeatDistance(this);
            return;
        }
        if (!this.s) {
            const e = faceForClick(ev, 'Click a face to push or pull.');
            if (!e) return;
            const c = ctx(),
                n = hitNormal(e.hit, true);
            const f = c.part.q.face(e.id);
            const scale = f?.normal
                ? vec(f.normal)
                      .applyMatrix4(new M4().copy(c.matrix).setPosition(0, 0, 0))
                      .length()
                : 1;
            this.s = { faceId: e.id, pl: e.hit.pl, p0: e.hit.point.clone(), n, d: 0, scale };
            setHover(null);
            return;
        }
        this.move(ev);
        this.commit(this.s.d);
    },
    commit(d) {
        const s = this.s;
        this.s = null;
        setOverlay(null);
        hideSnap();
        if (!s || Math.abs(d) < 1e-7) {
            clearPreview();
            return;
        }
        this.done = { id: newId('t'), faceId: s.faceId, scale: s.scale, way: Math.sign(d) };
        this.run(Math.abs(d), { id: this.done.id });
    },
    /**
     * Push the face of `done` its way; a size below zero turns it. The way is read when the push runs, because a size
     * typed before this one can have turned it, or been refused.
     */
    run(size, opts) {
        const done = this.done,
            tried = done.way * size;
        let d = null;
        this.last = tried;
        edit.push(
            done.faceId,
            () => {
                d ??= done.way * size;
                return d / done.scale;
            },
            opts,
        ).then((r) => {
            if (r) {
                this.made = d;
                done.way = Math.sign(d);
                if (this.done === done) showSize(this, formatLength(Math.abs(d)));
            } else if (!opts.replaces && this.done === done) this.done = null;
            if (this.last === tried) this.last = this.made; // unless another distance was typed meanwhile
        });
    },
    value(text) {
        const len = parseSize(text, true);
        if (this.s) {
            this.commit((this.s.d < 0 ? -1 : 1) * len);
            return true;
        }
        if (!this.done) return false;
        this.run(len, { replaces: this.done.id });
        return true;
    },
    forget() {
        this.done = null;
    },
    reset() {
        this.s = null;
        setOverlay(null);
        setHover(null);
    },
    cancel() {
        this.s = null;
        setOverlay(null);
        clearPreview();
        setHover(null);
    },
};

tools.offset = {
    name: 'Offset',
    key: 'F',
    measure: 'Distance',
    hint: 'Click a face, move inward or outward, click again. Type a distance and press Enter; double-click a face to repeat the last one.',
    s: null,
    last: null, // the last distance tried, as in Push/Pull: in meters, and positive inside the face
    made: null, // the last distance that was not refused
    busy() {
        return !!this.s;
    },
    lengths: true,
    takes() {
        return !!this.s;
    },
    /** The cursor's signed distance from the face's edges: positive inside. */
    measureAt(ev) {
        const s = this.s,
            c = ctx(),
            g = c.part.geo;
        const p = rayPlane(rayAt(ev.x, ev.y), s.p0, s.n) || s.p0;
        let best = Infinity;
        for (const id of s.edgeIds) {
            const e = g.edges.get(id);
            if (!e) continue;
            for (let i = 0; i + 5 < e.pts.length; i += 3) {
                const a = new V3(e.pts[i], e.pts[i + 1], e.pts[i + 2]).applyMatrix4(c.matrix),
                    b = new V3(e.pts[i + 3], e.pts[i + 4], e.pts[i + 5]).applyMatrix4(c.matrix);
                const ab = b.clone().sub(a),
                    t = clamp(p.clone().sub(a).dot(ab) / (ab.dot(ab) || 1), 0, 1);
                best = Math.min(best, a.addScaledVector(ab, t).distanceTo(p));
            }
        }
        const inside = c.part.q.classifyPointOnFace(s.faceId, toLocal(c, p)) !== 'outside';
        return Number.isFinite(best) ? (inside ? best : -best) : 0;
    },
    move(ev) {
        if (!this.s) {
            const e = pickEntity(ev.x, ev.y, { edges: false });
            setHover(e?.kind === 'face' ? e.id : null);
            return;
        }
        const s = this.s,
            c = ctx();
        s.d = this.measureAt(ev);
        setMeasure('Distance', formatLength(Math.abs(s.d)));
        requestPreview(async () => {
            if (Math.abs(s.d) < 1e-6) {
                clearPreview();
                return;
            }
            const r = await K.offset(
                c.part.model,
                { mode: 'inset', faceIds: [s.faceId], distance: s.d / s.scale },
                { dryRun: true, miters: false },
            );
            if (this.s !== s) return;
            previewSays(r.ok ? '' : r.error?.message, !r.ok);
            if (r.ok) showPreviewFrame(r.value.frame, c);
        });
    },
    click(ev) {
        if (ev.clicks > 1 && !namedGroup) {
            repeatDistance(this);
            return;
        }
        if (!this.s) {
            const e = faceForClick(ev, 'Click a face to offset.');
            if (!e) return;
            const c = ctx(),
                q = c.part.q,
                f = q.face(e.id);
            if (!f?.flat) {
                beginsNothing('Offset works on flat faces.', true);
                return;
            }
            this.s = {
                faceId: e.id,
                p0: e.hit.point.clone(),
                n: hitNormal(e.hit, true),
                d: 0,
                edgeIds: f.edgeIds.map((id) => q.edgeIdOf(id)),
                scale: 1 / localLength(c, 1, arr(across(vec(f.normal))[0])),
            };
            setHover(null);
            return;
        }
        this.move(ev);
        this.commit(this.s.d);
    },
    commit(d) {
        const s = this.s;
        this.s = null;
        if (!s || Math.abs(d) < 1e-6) {
            clearPreview();
            return;
        }
        this.last = d;
        edit.inset(s.faceId, d / s.scale).then((r) => {
            if (r) {
                this.made = d;
                showSize(this, formatLength(Math.abs(d)));
            }
            if (this.last === d) this.last = this.made; // unless another distance was tried meanwhile
        });
    },
    value(text) {
        const len = parseSize(text, true);
        if (!this.s) return false;
        this.commit((this.s.d < 0 ? -1 : 1) * len);
        return true;
    },
    reset() {
        this.s = null;
    },
    cancel() {
        this.s = null;
        clearPreview();
        setHover(null);
    },
};

/**
 * What Move and Rotate share: the last edit, for typed sizes, `5x` and `/5`. It holds the id of its transaction and of
 * the `counts` after it, its `amount`, and its `way`: the amount of size 1, which a size typed after it is multiplied with.
 * The tool's `textOf` says an amount as the box shows it.
 */
function repeatable(tool, label, copyLabel, matrixFor) {
    tool.apply = function (target, amount, copy) {
        const last = {
            id: newId('t'),
            counts: [],
            target,
            copy,
            amount,
            way: this.wayOf(amount),
            frame: this.frameOf?.(),
        };
        this.last = last;
        edit.transform(copy ? copyLabel : label, target, matrixFor(amount, last.frame), { copy, id: last.id }).then(
            (r) => {
                if (this.last !== last) return;
                if (r) showSize(this, this.textOf(amount));
                else this.last = null;
            },
        );
        this.s = null;
        setOverlay(null);
        hideSnap();
    };
    /** Give the last edit another size; one below zero turns it. The way is read when this runs, as in Push/Pull. */
    tool.correct = function (size) {
        const last = this.last;
        if (!last?.way) return false;
        let amount = null;
        const world = () => {
            amount ??= this.scaleAmount(last.way, size);
            return matrixFor(amount, last.frame);
        };
        edit.transform(last.copy ? copyLabel : label, last.target, world, { copy: last.copy, replaces: last.id }).then(
            (r) => {
                if (r) {
                    last.amount = amount;
                    if (size < 0) last.way = this.scaleAmount(last.way, -1);
                    if (this.last === last) showSize(this, this.textOf(amount));
                }
            },
        );
        setOverlay(null);
        hideSnap();
        return true;
    };
    tool.repeat = function (text) {
        const last = this.last,
            s = plain(text),
            m = s.match(/^(?:(\d+)\s*[x*]|[x*]\s*(\d+))$/),
            dv = s.match(/^(?:\/\s*(\d+)|(\d+)\s*\/)$/);
        const n = parseInt(m?.[1] || m?.[2] || dv?.[1] || dv?.[2] || '0', 10);
        if (!m && !dv) return false;
        if (!last?.copy) throw new Refusal('Copy first (hold Ctrl or Option), then type a count such as 5x.');
        if (!(n >= 1) || n > 500)
            throw new Refusal(`${quoted(s)} is no count: one goes from 1 to 500. Type, for example, 5x or /5.`);
        const id = newId('t'),
            follows = [last.id, ...last.counts]; // a count typed before this one can still be refused
        last.counts.push(id);
        edit.arrayCopies(
            copyLabel + ' array',
            n,
            (k) => matrixFor(this.scaleAmount(last.amount, dv ? k / n : k), last.frame),
            { id, follows },
        );
        return true;
    };
    tool.forget = function () {
        this.last = null;
    };
    /**
     * Ctrl or Option went down or up. Held, it copies. Pressed and let go, a tap, it turns copying on, and the next time
     * off: only when it is let go, so that a held key always copies. A key that is down already, and repeats, changes nothing.
     */
    tool.modifier = function (down) {
        const s = this.s;
        if (!s || s.held === down) return;
        s.held = down;
        if (down) {
            s.copied = s.copy;
            s.copy = s.tap = true;
        } else s.copy = s.tap ? !s.copied : !!s.copied;
        setStatus(s.copy ? 'Copy.' : `${label}.`);
    };
    /** The key that is down belongs to a shortcut such as Ctrl+S, or the page lost it. So its end is as if it was never pressed. */
    tool.noTap = function () {
        if (this.s) this.s.tap = false;
    };
}

tools.move = {
    name: 'Move',
    key: 'M',
    measure: 'Distance',
    hint: 'Click what to move (or select first), then where to. Ctrl or Option copies. Arrow keys lock an axis. Type a distance; after a copy, 5x repeats it and /5 divides it.',
    s: null,
    last: null,
    busy() {
        return !!this.s;
    },
    lengths: true,
    takes() {
        return !!(this.s || this.last);
    },
    wayOf: (delta) => (delta.length() > 0 ? delta.clone().normalize() : null),
    scaleAmount: (delta, k) => delta.clone().multiplyScalar(k),
    textOf: (delta) => formatLength(delta.length()),
    move(ev) {
        const s = this.s;
        const snap = infer(ev.x, ev.y, { from: s ? s.p0 : null });
        showSnap(snap, ev.x, ev.y);
        if (!s) return;
        s.delta = snap.p.clone().sub(s.p0);
        setOverlay([rubber(s.p0, snap.p), ...refLine(snap)]);
        setMeasure('Distance', this.textOf(s.delta));
        if (s.delta.length() > 1e-9)
            previewTransform(s.target, new M4().makeTranslation(s.delta.x, s.delta.y, s.delta.z));
    },
    click(ev) {
        if (!this.s) {
            const snap = infer(ev.x, ev.y);
            const target = currentTarget() || targetFromSnap(snap, ev.x, ev.y);
            if (!target) {
                setStatus('Click something to move, or select it first.');
                return;
            }
            const held = ev.ctrl || ev.alt;
            this.s = { p0: snap.p.clone(), target, copy: held, held, tap: held, delta: new V3() };
            if (this.s.copy) setStatus('Copy.');
            return;
        }
        this.move(ev);
        const s = this.s;
        if (s.delta.length() < 1e-7) return;
        this.apply(s.target, s.delta.clone(), s.copy || ev.ctrl || ev.alt);
    },
    value(text) {
        if (this.repeat(text)) return true;
        const len = parseLength(text);
        const dirOf = (d) =>
            state.lockAxis !== null
                ? AXES[state.lockAxis].clone().multiplyScalar(d.dot(AXES[state.lockAxis]) < 0 ? -1 : 1)
                : d.clone().normalize();
        if (this.s) {
            if (this.s.delta.length() < 1e-9 && state.lockAxis === null) return false;
            this.apply(this.s.target, dirOf(this.s.delta).multiplyScalar(len), this.s.copy);
            return true;
        }
        return this.correct(len);
    },
    reset() {
        this.s = null;
        setOverlay(null);
    },
    cancel() {
        this.s = null;
        setOverlay(null);
        clearPreview();
    },
};
repeatable(tools.move, 'Move', 'Copy', (d) => new M4().makeTranslation(d.x, d.y, d.z));

const rotationAbout = (center, axis, angle) =>
    new M4()
        .makeTranslation(center.x, center.y, center.z)
        .multiply(new M4().makeRotationAxis(axis, angle))
        .multiply(new M4().makeTranslation(-center.x, -center.y, -center.z));
tools.rotate = {
    name: 'Rotate',
    key: 'Q',
    measure: 'Angle',
    hint: 'Click the center (on a face to turn in its plane), click a start direction, then turn. Snaps every 15°. Ctrl or Option copies. Type degrees and press Enter.',
    s: null,
    last: null,
    busy() {
        return !!this.s;
    },
    takes() {
        return this.s ? this.s.stage === 2 : !!this.last;
    },
    wayOf: (angle) => (angle < 0 ? -1 : 1),
    scaleAmount: (angle, k) => angle * k,
    textOf: (angle) => `${((angle * 180) / Math.PI).toFixed(1)}°`,
    frameOf() {
        return { c0: this.s.c0.clone(), axis: this.s.axis.clone() };
    },
    onPlane(ev) {
        const s = this.s,
            snap = infer(ev.x, ev.y, { noLock: true });
        const soft = ['face', 'ground', 'free'].includes(snap.type);
        let p = soft ? rayPlane(rayAt(ev.x, ev.y), s.c0, s.axis) : null;
        if (!p) p = snap.p.clone().addScaledVector(s.axis, -snap.p.clone().sub(s.c0).dot(s.axis));
        return { p, snap };
    },
    protractor() {
        const s = this.s,
            depth = Math.max(0.1, s.c0.clone().sub(cam.pos).dot(camBasis().d));
        const r = (70 * 2 * depth * Math.tan((camera.fov * Math.PI) / 360)) / viewSize.h;
        const k = axisOf(s.axis);
        return polyLines(circlePoints(s.c0, s.axis, r, 48), k === null ? 0x555555 : AXIS_COLORS[k]);
    },
    move(ev) {
        const s = this.s;
        if (!s) {
            const snap = infer(ev.x, ev.y);
            showSnap(snap, ev.x, ev.y);
            return;
        }
        const { p, snap } = this.onPlane(ev);
        showSnap(snap, ev.x, ev.y);
        if (s.stage === 1) {
            setOverlay([...this.protractor(), { a: s.c0, b: p, color: 0x26221d }]);
            return;
        }
        const v = p.clone().sub(s.c0);
        if (v.length() < 1e-9) return;
        let ang = Math.atan2(new V3().crossVectors(s.ref, v).dot(s.axis), s.ref.dot(v));
        const step = Math.PI / 12,
            nearest = Math.round(ang / step) * step;
        if (Math.abs(ang - nearest) < 0.07) ang = nearest;
        s.angle = ang;
        const len = v.length();
        setOverlay([
            ...this.protractor(),
            { a: s.c0, b: s.c0.clone().addScaledVector(s.ref, len), color: 0x888888 },
            {
                a: s.c0,
                b: s.c0.clone().add(s.ref.clone().applyAxisAngle(s.axis, ang).multiplyScalar(len)),
                color: 0x26221d,
            },
        ]);
        setMeasure('Angle', this.textOf(ang));
        if (Math.abs(ang) > 1e-9) previewTransform(s.target, rotationAbout(s.c0, s.axis, ang));
    },
    click(ev) {
        if (!this.s) {
            const snap = infer(ev.x, ev.y);
            const target = currentTarget() || targetFromSnap(snap, ev.x, ev.y);
            if (!target) {
                setStatus('Click something to rotate, or select it first.');
                return;
            }
            const pl = planeAt(snap.p, snap);
            const axis = state.lockAxis !== null ? AXES[state.lockAxis].clone() : pl ? pl.n : AXES[2].clone();
            const held = ev.ctrl || ev.alt;
            this.s = { c0: snap.p.clone(), axis, target, stage: 1, angle: 0, copy: held, held, tap: held };
            return;
        }
        const s = this.s;
        if (s.stage === 1) {
            const v = this.onPlane(ev).p.sub(s.c0);
            if (v.length() < 1e-7) return;
            s.ref = v.normalize();
            s.stage = 2;
            return;
        }
        this.move(ev);
        if (Math.abs(s.angle) < 1e-9) return;
        this.apply(s.target, s.angle, s.copy || ev.ctrl || ev.alt);
    },
    value(text) {
        if (this.repeat(text)) return true;
        const deg = parseNumber(text.replace(/\s*°\s*$/, ''), 'an angle in degrees', '22.5');
        if (this.s?.stage === 2) {
            this.apply(this.s.target, ((this.s.angle < 0 ? -1 : 1) * deg * Math.PI) / 180, this.s.copy);
            return true;
        }
        return !this.s && this.correct((deg * Math.PI) / 180);
    },
    reset() {
        this.s = null;
        setOverlay(null);
    },
    cancel() {
        this.s = null;
        setOverlay(null);
        clearPreview();
    },
};
repeatable(tools.rotate, 'Rotate', 'Rotate copy', (angle, { c0, axis }) => rotationAbout(c0, axis, angle));

tools.scale = {
    name: 'Scale',
    key: 'S',
    measure: 'Scale',
    hint: 'Select something, then drag a grip: corner grips scale evenly, side grips stretch one axis. Type a factor and press Enter.',
    s: null,
    target: null,
    grips: [],
    els: [],
    busy() {
        return !!this.s;
    },
    takes() {
        return !!this.s;
    },
    grabs(ev) {
        return !!this.gripAt(ev);
    },
    activate() {
        this.refresh();
    },
    deactivate() {
        this.s = null;
        this.grips = [];
        this.layout();
    },
    refresh() {
        this.target = currentTarget();
        this.grips = [];
        if (this.target) {
            const b = targetBox(this.target);
            if (!b.isEmpty()) {
                const at = (i, j, k) =>
                    new V3(
                        [b.min.x, (b.min.x + b.max.x) / 2, b.max.x][i + 1],
                        [b.min.y, (b.min.y + b.max.y) / 2, b.max.y][j + 1],
                        [b.min.z, (b.min.z + b.max.z) / 2, b.max.z][k + 1],
                    );
                for (let i = -1; i <= 1; i++)
                    for (let j = -1; j <= 1; j++)
                        for (let k = -1; k <= 1; k++) {
                            const nz = Math.abs(i) + Math.abs(j) + Math.abs(k);
                            if (nz !== 3 && nz !== 1) continue;
                            const p = at(i, j, k),
                                anchor = at(-i, -j, -k);
                            if (p.distanceTo(anchor) < 1e-9) continue;
                            if (this.grips.some((g) => g.p.distanceTo(p) < 1e-9 && g.uniform === (nz === 3))) continue;
                            this.grips.push({
                                p,
                                anchor,
                                uniform: nz === 3,
                                axis: nz === 1 ? (i ? 0 : j ? 1 : 2) : null,
                            });
                        }
            }
        } else setStatus('Select something to scale, or click it.');
        this.layout();
    },
    frame() {
        this.layout();
    },
    layout() {
        while (this.els.length > this.grips.length) this.els.pop().remove();
        while (this.els.length < this.grips.length) {
            const d = document.createElement('div');
            d.className = 'grip';
            viewEl.appendChild(d);
            this.els.push(d);
        }
        this.grips.forEach((g, i) => {
            const s = project(
                    this.s && this.s.grip === g
                        ? g.p.clone().sub(g.anchor).multiplyScalar(this.s.f).add(g.anchor)
                        : g.p,
                ),
                el = this.els[i];
            el.style.display = s.behind || (this.s && this.s.grip !== g) ? 'none' : 'block';
            el.style.left = s.x + 'px';
            el.style.top = s.y + 'px';
            el.classList.toggle('hot', g === this.hot || this.s?.grip === g);
        });
    },
    gripAt(ev) {
        let best = null;
        for (const g of this.grips) {
            const s = project(g.p),
                d = Math.hypot(s.x - ev.x, s.y - ev.y);
            if (!s.behind && d < 11 && (!best || d < best.d)) best = { g, d };
        }
        return best?.g || null;
    },
    matrix(g, f) {
        const s = g.uniform
                ? new V3(f, f, f)
                : new V3(g.axis === 0 ? f : 1, g.axis === 1 ? f : 1, g.axis === 2 ? f : 1),
            a = g.anchor;
        return new M4()
            .makeTranslation(a.x, a.y, a.z)
            .multiply(new M4().makeScale(s.x, s.y, s.z))
            .multiply(new M4().makeTranslation(-a.x, -a.y, -a.z));
    },
    move(ev) {
        if (!this.s) {
            const h = this.gripAt(ev);
            if (h !== this.hot) {
                this.hot = h;
                this.layout();
            }
            return;
        }
        const g = this.s.grip,
            dir = g.p.clone().sub(g.anchor);
        const p = lineNearRay(g.anchor, dir, rayAt(ev.x, ev.y));
        let f = p.sub(g.anchor).dot(dir) / dir.dot(dir);
        for (const snapTo of [0.5, 1, 1.5, 2, 3]) if (Math.abs(f - snapTo) < 0.03) f = snapTo;
        this.s.f = Math.max(0.01, f);
        setMeasure('Scale', this.s.f.toFixed(2));
        this.layout();
        if (Math.abs(this.s.f - 1) > 1e-9) previewTransform(this.target, this.matrix(g, this.s.f));
    },
    click(ev) {
        if (!this.s) {
            const g = this.gripAt(ev);
            if (g) {
                this.s = { grip: g, f: 1 };
                this.layout();
                return;
            }
            if (!this.target) {
                const e = pickEntity(ev.x, ev.y);
                if (!e) return;
                clearSelection();
                (e.kind === 'inst' ? selection.insts : e.kind === 'edge' ? selection.edges : selection.faces).add(
                    e.kind === 'inst' ? e.inst : e.id,
                );
                updateSelectionOverlay();
                updatePanel();
                this.refresh();
            }
            return;
        }
        this.move(ev);
        this.commit(this.s.f);
    },
    commit(f) {
        const g = this.s.grip,
            target = this.target;
        this.s = null;
        if (Math.abs(f - 1) < 1e-9) {
            clearPreview();
            this.layout();
            return;
        }
        edit.transform('Scale', target, this.matrix(g, f)).then((r) => {
            if (r) showSize(this, f.toFixed(2));
        });
    },
    value(text) {
        const f = parseNumber(text, 'a factor', '1.5');
        if (!(f > 0)) throw new Refusal('A factor is above zero. Type, for example, 1.5.');
        if (!this.s) return false;
        this.commit(f);
        return true;
    },
    /** The view was drawn anew: an edit can have taken the target away, or changed its size. */
    changed() {
        this.s = null;
        this.refresh();
    },
    reset() {
        this.s = null;
        if (state.tool === 'scale') this.refresh();
    },
    cancel() {
        this.s = null;
        clearPreview();
        this.layout();
    },
};

tools.follow = {
    name: 'Follow Me',
    key: 'W',
    hint: 'First select the path with Select: its edges, or a face for its outline. Then choose Follow Me and click the profile face. Flat paths with straight edges, open or closed.',
    path: null,
    waiting: null, // the path of the last click, which comes back if that solid is refused
    activate() {
        const q = ctx().part.q;
        this.path = null;
        if (selection.edges.size && !selection.faces.size) this.path = [...selection.edges];
        else if (selection.faces.size === 1) {
            const f = q.face([...selection.faces][0]),
                ring = new Set(f?.outline || []);
            this.path = (f?.edgeIds || [])
                .map((id) => q.edgeIdOf(id))
                .filter((id) => {
                    const e = q.edge(id);
                    return e && ring.has(e.start) && ring.has(e.end);
                });
        } else if (selection.edges.size) this.path = [...selection.edges];
        const [group] = selection.insts;
        if (!this.path && group) {
            setStatus(
                `“${defOf(group).name}” is a group. Double-click it with Select to edit it, then select the path inside it.`,
                true,
            );
            return;
        }
        setStatus(
            this.path?.length
                ? `Path: ${this.path.length} edge${this.path.length > 1 ? 's' : ''}. Now click the profile face.`
                : 'Select the path first (edges, or one face for its outline), then choose Follow Me.',
            !this.path?.length,
        );
    },
    move(ev) {
        const e = pickEntity(ev.x, ev.y, { edges: false });
        setHover(e?.kind === 'face' ? e.id : null);
    },
    click(ev) {
        const q = ctx().part.q;
        if (!this.path?.length || !this.path.every((id) => q.kindOf(id))) {
            this.activate();
            return;
        } // none was chosen, or it was erased
        const e = faceForClick(ev, 'Click the profile face.', true);
        if (!e) return;
        const path = this.path;
        this.path = null;
        this.waiting = path;
        edit.followMe(path, e.id).then((r) => {
            if (this.waiting !== path || this.path) return; // another was chosen meanwhile
            if (!r) this.path = path;
            else if (state.tool === 'follow') setTool('select');
        });
    },
    forget() {
        this.path = this.waiting = null;
    },
    cancel() {
        setHover(null);
    },
};

tools.eraser = {
    name: 'Eraser',
    key: 'E',
    hint: 'Click or drag across edges to erase them. Click a face to erase just the face, or a group to delete it.',
    drag: null,
    down(ev) {
        this.drag = { edges: new Map(), moved: false, x: ev.x, y: ev.y };
        this.collect(ev);
    },
    collect(ev) {
        const e = pickEntity(ev.x, ev.y);
        if (e?.kind === 'edge' && !this.drag.edges.has(e.id)) {
            const g = worldSnap(ctxPlacement()).edges.find((x) => x.id === e.id);
            this.drag.edges.set(e.id, g ? polyLines(g.pts, 0xd92d20, false) : []);
            setOverlay([...this.drag.edges.values()].flat());
        }
    },
    move(ev) {
        if (!this.drag) return;
        if (Math.hypot(ev.x - this.drag.x, ev.y - this.drag.y) > 4) this.drag.moved = true;
        this.collect(ev);
    },
    up(ev) {
        const d = this.drag;
        this.drag = null;
        setOverlay(null);
        if (!d) return;
        if (d.edges.size) {
            edit.erase([...d.edges.keys()]);
            return;
        }
        if (d.moved) return;
        const e = pickEntity(ev.x, ev.y, { edges: false });
        if (e?.kind === 'inst') edit.erase([], [e.inst]);
        else if (e?.kind === 'face') edit.erase([e.id]);
    },
    reset() {
        this.cancel();
    },
    cancel() {
        this.drag = null;
        setOverlay(null);
    },
};

tools.paint = {
    name: 'Paint',
    key: 'B',
    hint: 'Pick a color at the right, then click faces. Clicking a group paints all of it. The crossed swatch removes paint.',
    move(ev) {
        const e = pickEntity(ev.x, ev.y, { edges: false });
        setHover(e?.kind === 'face' ? e.id : null);
    },
    click(ev) {
        const e = pickEntity(ev.x, ev.y, { edges: false });
        if (e?.kind === 'face') edit.paint([e.id], state.paint);
        else if (e?.kind === 'inst') edit.paint([], state.paint, [e.inst]);
    },
    cancel() {
        setHover(null);
    },
};

tools.tape = {
    name: 'Tape Measure',
    key: 'T',
    measure: 'Length',
    hint: 'Click two points to measure between them. Arrow keys lock an axis.',
    from: null,
    busy() {
        return !!this.from;
    },
    move(ev) {
        const s = infer(ev.x, ev.y, { from: this.from });
        showSnap(s, ev.x, ev.y);
        if (!this.from) return;
        setOverlay([rubber(this.from, s.p), ...refLine(s)]);
        setMeasure('Length', formatLength(s.p.distanceTo(this.from)));
    },
    click(ev) {
        const s = infer(ev.x, ev.y, { from: this.from });
        if (!this.from) {
            this.from = s.p.clone();
            return;
        }
        const d = s.p.clone().sub(this.from);
        setStatus(
            `Distance ${formatLength(d.length())}  (red ${formatLength(Math.abs(d.x))}, green ${formatLength(Math.abs(d.y))}, blue ${formatLength(Math.abs(d.z))})`,
        );
        this.from = null;
        setOverlay(null);
    },
    reset() {
        this.cancel();
    },
    cancel() {
        this.from = null;
        setOverlay(null);
    },
};

tools.orbit = {
    name: 'Orbit',
    key: 'O',
    camera: 'orbit',
    cursor: 'grab',
    hint: 'Drag to orbit around the point under the cursor. Middle or right drag orbits in any tool; with Shift it pans.',
};
tools.pan = {
    name: 'Pan',
    key: 'H',
    camera: 'pan',
    cursor: 'move',
    hint: 'Drag to pan. The wheel zooms toward the cursor.',
};

/* ───────────────────────────── 10. Input ───────────────────────────── */

const pointer = {
    press: null,
    cam: null,
    last: { t: 0, x: 0, y: 0, n: 0, tool: '' },
    touches: new Map(),
    steering: false,
    gesture: null,
    x: 0,
    y: 0,
};
function evOf(e, clicks = 1) {
    const r = viewEl.getBoundingClientRect();
    return {
        x: e.clientX - r.left,
        y: e.clientY - r.top,
        shift: e.shiftKey,
        ctrl: e.ctrlKey || e.metaKey,
        alt: e.altKey,
        clicks,
        button: e.button,
    };
}
/** The plain event of a press, with the number of presses that this tool got here in a row: by when they were made, because the work on the first can hold up the next. */
function pressOf(e) {
    const now = e.timeStamp,
        L = pointer.last,
        ev = evOf(e);
    const n = now - L.t < 380 && Math.hypot(ev.x - L.x, ev.y - L.y) < 6 && L.tool === state.tool ? L.n + 1 : 1;
    pointer.last = { t: now, x: ev.x, y: ev.y, n, tool: state.tool };
    return { ...ev, clicks: n };
}
function startCamera(e, mode) {
    const ev = evOf(e);
    pointer.cam = { mode, x: ev.x, y: ev.y, pivot: pointUnder(ev.x, ev.y) };
    if (activeTool()?.camera) canvas.style.cursor = 'grabbing';
}
function dragCamera(ev) {
    const c = pointer.cam;
    (c.mode === 'pan' ? panBy : orbitBy)(ev.x - c.x, ev.y - c.y, c.pivot);
    c.x = ev.x;
    c.y = ev.y;
}
function endCamera() {
    pointer.cam = null;
    canvas.style.cursor = activeTool().cursor || 'crosshair';
}

/** What `move` sets to aim a step, on the tool or on its step `s`. */
const AIMED = ['dir', 'n', 'host', 'a', 'b', 'r', 'm', 'd', 'delta', 'angle', 'f'];
/** Notes how a step is aimed, and returns what aims it that way again. The preview is not drawn again before the next move. */
function aimOf(tool) {
    const { label, value } = measure,
        lines = setOverlay.list,
        status = $('#status'),
        said = status.textContent,
        err = status.classList.contains('err');
    const { x, y } = pointer,
        aims = [tool, tool.s]
            .filter(Boolean)
            .map((o) => /** @type {const} */ ([o, AIMED.filter((k) => k in o).map((k) => [k, o[k]])]));
    return () => {
        if (tool.busy?.()) {
            for (const [o, aim] of aims) Object.assign(o, Object.fromEntries(aim));
            setOverlay(lines);
            pointer.x = x;
            pointer.y = y;
        }
        setMeasure(label, value);
        requestPreview(async () => {
            clearPreview();
            setStatus(said, err);
        }); // after the preview that may still run
    };
}

/*
 * Touch: one finger works the tool, and two or more move the camera. Nothing is taken, placed or aimed before the
 * finger lifts, except by a drag, which begins after 6 px at the place where the finger landed. So a second finger
 * withdraws the press: a step that this press began ends, and an earlier one is aimed as it was before. From then on
 * the camera has all the fingers, until the last one lifts.
 */
function fingerDown(e) {
    pointer.touches.set(e.pointerId, evOf(e));
    if (pointer.touches.size > 1) {
        withdrawPress();
        if (pointer.cam) endCamera();
        steer();
        return;
    }
    const tool = activeTool();
    if (tool.camera) {
        startCamera(e, tool.camera);
        return;
    }
    const ev = pressOf(e),
        busy = !!tool.busy?.();
    // begun: this press began a step of the tool, which `cancel` takes back. busy: an earlier press did.
    pointer.press = { x: ev.x, y: ev.y, moved: false, ev, tool, begun: !!tool.down, busy, aimBack: aimOf(tool) };
    if (busy) return;
    pointer.x = ev.x;
    pointer.y = ev.y;
    tool.move?.(ev);
    tool.down?.(ev);
}
function fingerMove(e) {
    if (!pointer.touches.has(e.pointerId)) return;
    const ev = evOf(e),
        press = pointer.press;
    pointer.touches.set(e.pointerId, ev);
    if (pointer.gesture) {
        moveGesture();
        return;
    }
    if (pointer.cam) {
        dragCamera(ev);
        return;
    }
    if (!press || press.tool !== activeTool()) return;
    if (!press.moved && Math.hypot(ev.x - press.x, ev.y - press.y) > 6) beginDrag(press);
    if (!press.moved && (press.busy || press.tool.down)) return;
    pointer.x = ev.x;
    pointer.y = ev.y;
    press.tool.move?.(ev);
}
/** Ends a step where a drag was let go. That was no click: it is never the second of a double-click, and the next press is a first one. */
function endDrag(tool, ev) {
    pointer.last.n = 0;
    tool.click({ ...ev, clicks: 1 });
}
/** A drag begins a step where the finger landed. In a step begun earlier it only aims, as it does for Paint, which has no steps. */
function beginDrag(press) {
    const tool = press.tool;
    press.moved = true;
    endValue();
    if (tool.down || !tool.busy || tool.busy() || (tool.grabs && !tool.grabs(press.ev))) return;
    tool.click({ ...press.ev, clicks: 1 });
    press.begun = tool.busy();
}
function fingerUp(e) {
    if (!pointer.touches.delete(e.pointerId)) return;
    if (pointer.steering) {
        steer();
        return;
    }
    if (pointer.cam) {
        endCamera();
        return;
    }
    const press = pointer.press;
    pointer.press = null;
    if (!press || press.tool !== activeTool()) return;
    const tool = press.tool,
        ev = evOf(e, press.ev.clicks);
    endValue();
    if (tool.up) tool.up(ev);
    else if (!press.moved) tool.click(ev);
    else if (!tool.busy || tool.busy()) endDrag(tool, ev); // a drag that aimed no step, or one that is over, ends in nothing
}
/**
 * The system took the press away, or the canvas lost it, so no release follows. What a finger did is taken back. For the mouse
 * and the pen the tool's step ends, and what the press itself already did, such as paint or a line to the next point, stays.
 */
function pressLost(e) {
    if (e.pointerType === 'touch') fingerLost(e);
    else if (pointer.cam) endCamera();
    else {
        pointer.press = null;
        pointer.last.n = 0;
        activeTool()?.cancel?.();
    } // the next press is the first
}
function fingerLost(e) {
    if (!pointer.touches.delete(e.pointerId)) return; // it lifted before
    withdrawPress();
    if (pointer.steering) steer();
    else if (pointer.cam) endCamera();
}
/** Takes back what the finger that works the tool has done, and answers whether that was a step. */
function withdrawPress() {
    const press = pointer.press;
    pointer.press = null;
    if (!press) return false;
    pointer.last.n = 0; // the next press is the first
    hideSnap();
    setHover(null);
    stopDwell();
    if (press.tool !== activeTool()) return false;
    if (press.begun) press.tool.cancel?.();
    if (press.moved && (press.begun || press.tool.busy?.())) press.aimBack();
    return press.begun;
}
/** The fingers on the glass changed: the camera goes on from where the first two are now. */
function steer() {
    const [a, b] = [...pointer.touches.values()];
    pointer.steering = !!a;
    if (!b) {
        pointer.gesture = null;
        return;
    }
    const cx = (a.x + b.x) / 2,
        cy = (a.y + b.y) / 2;
    pointer.gesture = { cx, cy, dist: Math.hypot(a.x - b.x, a.y - b.y), pivot: pointUnder(cx, cy) };
}
function moveGesture() {
    const [a, b] = [...pointer.touches.values()],
        g = pointer.gesture;
    const cx = (a.x + b.x) / 2,
        cy = (a.y + b.y) / 2,
        dist = Math.hypot(a.x - b.x, a.y - b.y);
    orbitBy(cx - g.cx, cy - g.cy, g.pivot);
    if (g.dist > 1 && dist > 1) zoomAt(cx, cy, g.dist / dist);
    g.cx = cx;
    g.cy = cy;
    g.dist = dist;
}

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
    canvas.focus();
    try {
        canvas.setPointerCapture(e.pointerId);
    } catch {
        /* a synthetic pointer */
    }
    if (e.pointerType === 'touch') {
        fingerDown(e);
        return;
    }
    const tool = activeTool();
    if (e.button === 1 || e.button === 2) {
        e.preventDefault();
        startCamera(e, e.shiftKey ? 'pan' : 'orbit');
        return;
    }
    if (e.button !== 0) return;
    if (tool.camera) {
        startCamera(e, tool.camera);
        return;
    }
    const ev = pressOf(e);
    pointer.press = { x: ev.x, y: ev.y, moved: false };
    endValue();
    if (tool.down) tool.down(ev);
    else tool.click?.(ev);
});
canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') {
        fingerMove(e);
        return;
    }
    const ev = evOf(e);
    pointer.x = ev.x;
    pointer.y = ev.y;
    if (pointer.cam) {
        dragCamera(ev);
        return;
    }
    if (pointer.press && Math.hypot(ev.x - pointer.press.x, ev.y - pointer.press.y) > 6) pointer.press.moved = true;
    activeTool().move?.(ev);
});
canvas.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'touch') {
        fingerUp(e);
        return;
    }
    if (pointer.cam) {
        endCamera();
        return;
    }
    const press = pointer.press;
    pointer.press = null;
    if (!press) return;
    const tool = activeTool(),
        ev = evOf(e, pointer.last.n);
    endValue();
    if (tool.up) tool.up(ev);
    else if (press.moved && tool.busy?.()) endDrag(tool, ev);
});
canvas.addEventListener('pointercancel', pressLost);
// The canvas loses the pointer after every release too. Then there is no press any more, and a step that goes on is left alone.
canvas.addEventListener('lostpointercapture', (e) => {
    if (e.pointerType === 'touch' || pointer.press || pointer.cam) pressLost(e);
});
canvas.addEventListener('pointerleave', () => {
    if (!pointer.press) hideSnap();
});
canvas.addEventListener(
    'wheel',
    (e) => {
        e.preventDefault();
        const ev = evOf(e);
        const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
        zoomAt(ev.x, ev.y, Math.exp(clamp(dy, -240, 240) * 0.0016));
    },
    { passive: false },
);

const SHORTCUTS = {
    ' ': 'select',
    l: 'line',
    r: 'rect',
    c: 'circle',
    a: 'arc',
    p: 'push',
    m: 'move',
    q: 'rotate',
    s: 'scale',
    f: 'offset',
    w: 'follow',
    e: 'eraser',
    b: 'paint',
    t: 'tape',
    o: 'orbit',
    h: 'pan',
};
const COPY_KEYS = ['Control', 'Meta', 'Alt'];
const isShortcut = (key) => Object.hasOwn(SHORTCUTS, key) || key === 'z' || key === 'g';
/** What can begin a value, typographic marks included, and the x of `x5` and of `x10`, where the pointer gives the first size. */
const VALUE_BEGUN = /^[\d.,;x×+\-*/'"‘’′“”″\u2010-\u2015\u2212¼-¾⅐-⅞]$/i;
/** The units whose first letters are shortcuts too: m, mm, cm and ft, right after a number. */
const UNIT_BEGUN = /[\d.¼-¾⅐-⅞]\s*[mcf]$/i;
/**
 * Whether a key is a shortcut, and no part of the value being typed. After a first letter every other is part of it, so
 * that Enter refuses a word such as the one in `45 deg` whole, and no letter of it chooses a tool.
 */
function endsValue(e) {
    const tool = activeTool(),
        text = state.typing;
    if (e.altKey || !isShortcut(e.key.toLowerCase())) return false;
    if (!tool.takes?.()) return true;
    return e.key !== ' ' && !/[a-z]/i.test(text) && !(tool.lengths && UNIT_BEGUN.test(text + e.key));
}
/** Starts a value, if the tool takes one at this step. */
function startValue(k) {
    const taken = !!activeTool().takes?.();
    setTyping(taken ? k : '');
    if (!taken) setStatus(`“${k}” is not a value this tool can use right now.`, true);
}
/** Delete and Backspace take back the last character. */
function shortenValue() {
    if (!state.typing && !selectionEmpty()) setStatus('Press Enter, then Delete, to erase the selection.');
    setTyping(state.typing.slice(0, -1));
}
/**
 * Takes a key for the measurements box, and answers whether it did. While a value lives, Delete and Backspace change it
 * alone, even when nothing of it is left. That also holds after a digit that the tool did not take: whoever typed it
 * means Delete as a correction. The architecture page says under "Input" what ends a value.
 */
function typeKey(e) {
    const k = e.key,
        text = state.typing;
    if (e.altKey && k.length === 1) activeTool().noTap?.(); // on a Mac, Option types curly quotes and long dashes
    if (!text && VALUE_BEGUN.test(k)) {
        startValue(k);
        return true;
    }
    if (text === null) return false;
    if (k === 'Escape') {
        setTyping(null);
        return true;
    }
    if (k === 'Backspace' || k === 'Delete') {
        shortenValue();
        return true;
    }
    if (k.length !== 1) return false;
    if (endsValue(e)) {
        setTyping(null);
        return false;
    }
    if (!text) return false;
    setTyping(text + k);
    return true;
}
/** Hands a typed value to the tool, and answers why it was refused, or null. */
function giveValue(text) {
    try {
        return activeTool().value?.(text) ? null : `“${text}” is not a value this tool can use right now.`;
    } catch (e) {
        if (!(e instanceof Refusal)) throw e;
        return e.message;
    }
}
/** Enter: a text that is refused stays in the box, to be corrected, until Escape or whatever else ends a value. */
function applyTyped() {
    const text = state.typing?.trim();
    if (!text) {
        setTyping(null);
        return;
    }
    const refusal = giveValue(text);
    setTyping(refusal ? text : null, !!refusal);
    if (refusal) setStatus(refusal, true);
    else if (pointer.touches.size) pointer.press = null; // the finger that aimed the step has nothing more to place
}
/** Whether the message of the start is there: that it goes on, or why it failed. The keys belong to that page then, and there is no tool. */
const starting = () => !!$('#loading');
/** What each of the two keys presses when it has the focus. */
const PRESSED_BY = { Enter: 'button, a', ' ': 'button' };
/** Enter and Space press the button that has the focus, and Enter opens the link. The browser does it, and a held Enter does it once. */
function pressByKey(e) {
    endValue();
    if (e.key === 'Enter' && e.repeat) e.preventDefault();
}
window.addEventListener('keydown', (e) => {
    if (starting()) return;
    const t = /** @type {HTMLElement} */ (e.target);
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
    const k = e.key,
        lower = k.length === 1 ? k.toLowerCase() : k;
    if (e.ctrlKey || e.metaKey) {
        if (k.length === 1) activeTool().noTap?.();
        if (measure.refused && (lower === 'z' || lower === 'y')) endValue();
        if (lower === 'z') {
            e.preventDefault();
            if (e.shiftKey) redoAction();
            else undoAction();
        } else if (lower === 'y') {
            e.preventDefault();
            redoAction();
        } else if (lower === 's') {
            e.preventDefault();
            if (!e.repeat) commands.save();
        } else if (lower === 'a') {
            e.preventDefault();
            commands['select-all']();
        } else if (COPY_KEYS.includes(k)) activeTool().modifier?.(true);
        return;
    }
    if (k === 'Alt') {
        e.preventDefault();
        activeTool().modifier?.(true);
        return;
    }
    if (k === 'Tab') {
        endValue();
        return;
    } // the focus goes elsewhere, as with a press of the pointer outside the drawing area
    if (PRESSED_BY[k] && !state.typing && t?.closest?.(PRESSED_BY[k])) {
        pressByKey(e);
        return;
    }
    if (k === 'Enter') {
        e.preventDefault();
        applyTyped();
        return;
    }
    if (typeKey(e)) {
        e.preventDefault();
        return;
    }
    if (k === 'Escape') {
        if (e.repeat) return; // held, it takes one step back, not all
        const tool = activeTool();
        if (pointer.touches.size && withdrawPress()) hideSnap();
        else if (tool.busy?.() || tool.press || tool.drag) tool.cancel?.();
        else if (!selectionEmpty()) {
            clearSelection();
            updateSelectionOverlay();
            updatePanel();
            if (state.tool === 'scale') tool.refresh();
        } else if (state.editInst) exitGroup();
        else if (state.tool !== 'select') setTool('select');
        state.lockAxis = null;
        hideSnap();
        setOverlay(null);
        return;
    }
    if (k === 'ArrowRight' || k === 'ArrowLeft' || k === 'ArrowUp' || k === 'ArrowDown') {
        e.preventDefault();
        if (e.repeat) return; // held, it would lock and unlock by turns
        const axis = { ArrowRight: 0, ArrowLeft: 1, ArrowUp: 2, ArrowDown: null }[k];
        state.lockAxis = state.lockAxis === axis ? null : axis;
        setStatus(
            state.lockAxis === null
                ? 'Axis lock off.'
                : `Locked to the ${['red', 'green', 'blue'][axis]} axis. Down arrow clears it.`,
        );
        activeTool().move?.({ x: pointer.x, y: pointer.y });
        return;
    }
    if (k === 'Shift') {
        const last = infer.last;
        if (last?.axis != null && last.type !== 'from') state.shiftAxis = last.axis;
        return;
    }
    if (k === 'Delete' || k === 'Backspace') {
        e.preventDefault();
        commands.delete();
        return;
    }
    if (e.altKey) return;
    if (lower === 'z') {
        zoomFit();
        return;
    }
    if (lower === 'g') {
        if (!e.repeat) groupSelected();
        return;
    }
    if (SHORTCUTS[lower]) {
        e.preventDefault();
        setTool(SHORTCUTS[lower]);
    }
});
window.addEventListener('keyup', (e) => {
    if (e.key === 'Shift') state.shiftAxis = null;
    if (COPY_KEYS.includes(e.key) && !(e.ctrlKey || e.metaKey || e.altKey) && !starting())
        activeTool().modifier?.(false);
});
window.addEventListener('blur', () => {
    state.shiftAxis = null;
    activeTool()?.noTap?.();
    activeTool()?.modifier?.(false);
}); // the page does not see the key go up
// On the canvas only a press that works the tool ends a value, not one that moves the camera.
window.addEventListener(
    'pointerdown',
    (e) => {
        if (e.target !== canvas) endValue();
    },
    true,
);
/*
 * A button keeps the focus only when it was reached by the keyboard. So a button with the focus gets Enter and Space,
 * and after the mouse they go to the model, also when the press slid off the button or was one of the right button.
 */
window.addEventListener(
    'pointerup',
    () => {
        if (document.activeElement?.closest('button, a')) canvas.focus({ preventScroll: true });
    },
    true,
);

/* ───────────────────────────── 11. Interface ───────────────────────────── */

const PALETTE = [
    null,
    '#f5f1e8',
    '#d9d4c7',
    '#8a8f98',
    '#4a4f57',
    '#c96f4a',
    '#a8482e',
    '#d9b25f',
    '#c9a27a',
    '#7a8f5a',
    '#4f7a8a',
    '#9cc3d5',
];

const commands = {
    'new': () =>
        edit.replaceDocument('New', emptyDocument(), {
            notes: ['New model. Undo brings the last one back.'],
            fits: (next) => refuseUnshown(next, 'The new model'),
        }),
    open: () => $('#file').click(),
    save: () =>
        enqueue(() => {
            download('model.plumbline.json', savedText(), 'application/json');
            work.delete(doc.id);
            restored.delete(doc.id);
            showUpdate(); // a reload may lose nothing now
        }),
    step: () => exportText('step').then((t) => t && download('model.step', t, 'model/step')),
    stl: () => exportText('stl').then((t) => t && download('model.stl', t, 'model/stl')),
    pdf: () =>
        exportText('pdf').then(
            (t) =>
                t
                && download(
                    'flat-pattern.pdf',
                    Uint8Array.from(t, (ch) => ch.charCodeAt(0) & 255),
                    'application/pdf',
                ),
        ),
    png: () => exportPicture().then((b) => b && download('model.png', b, 'image/png')),
    'erase-data': () => askToErase(),
    undo: undoAction,
    redo: redoAction,
    fit: zoomFit,
    'view-iso': () => setView('iso'),
    'view-top': () => setView('top'),
    'view-front': () => setView('front'),
    'view-right': () => setView('right'),
    'view-back': () => setView('back'),
    'view-left': () => setView('left'),
    'exit-group': exitGroup,
    'select-all': () => {
        const c = ctx(),
            q = c.part.q;
        clearSelection();
        for (const f of q.faceIds()) selection.faces.add(f);
        for (const e of q.edgeIds()) selection.edges.add(e);
        if (!c.inst) for (const i of doc.insts) selection.insts.add(i);
        updateSelectionOverlay();
        updatePanel();
    },
    delete: () => {
        if (!selectionEmpty()) edit.erase([...selection.edges, ...selection.faces], [...selection.insts]);
    },
    'g-edit': () => {
        const i = [...selection.insts][0];
        if (i) enterGroup(i);
    },
    'g-unique': () => {
        const i = [...selection.insts][0];
        if (i) edit.makeUnique(i);
    },
    'g-explode': () => {
        const i = [...selection.insts][0];
        if (i) edit.explode(i);
    },
    'g-union': () => groupBoolean('unite'),
    'g-subtract': () => groupBoolean('subtract'),
    'g-intersect': () => groupBoolean('intersect'),
};
/** A refusal that is clear before the edit is told here, because every edit ends the preview of a step in progress. */
function groupSelected() {
    const faces = [...selection.faces],
        edges = [...selection.edges],
        why = whyNoGroup(ctx().inst, faces, edges);
    if (!why) return edit.makeGroup(faces, edges);
    setStatus(why, true);
    return Promise.resolve(null);
}
function groupBoolean(kind) {
    const [a, b] = [...selection.insts];
    if (!a || !b || selection.insts.size !== 2) {
        setStatus('Select exactly two groups: the first keeps the result, the second acts on it.', true);
        return Promise.resolve(null);
    }
    return edit.boolean(kind, a, b);
}

/** Gives the focus back to the model as soon as a menu is closed: one closed without a choice sends no event. */
function focusAfter(menu) {
    if (document.activeElement !== menu) return;
    if (menu.matches(':open')) requestAnimationFrame(() => focusAfter(menu));
    else canvas.focus({ preventScroll: true });
}

/** A button pressed by the keyboard keeps the focus. When the press took it away, or turned it off, the model gets the focus. */
function focusLeft(button) {
    const at = document.activeElement;
    if (at === document.body || (at === button && (button.disabled || !button.checkVisibility())))
        canvas.focus({ preventScroll: true });
}

function buildInterface() {
    const bar = $('#tools'),
        icons = $('#icons').content;
    const order = [
        'select',
        'eraser',
        'line',
        'arc',
        'rect',
        'circle',
        '-',
        'push',
        'offset',
        'move',
        'rotate',
        'scale',
        'follow',
        '-',
        'paint',
        'tape',
        '-',
        'orbit',
        'pan',
    ];
    const button = (id, title, key, onClick) => {
        const b = document.createElement('button');
        b.className = 'tool';
        b.title = `${title} (${key})`;
        b.dataset.tool = id;
        b.append(
            icons.querySelector(`[data-icon="${id}"]`).cloneNode(true),
            textElement('kbd', key === 'Space' ? '␣' : key),
        );
        b.addEventListener('click', onClick);
        bar.appendChild(b);
    };
    for (const id of order) {
        if (id === '-') {
            const g = document.createElement('div');
            g.className = 'tool-gap';
            bar.appendChild(g);
            continue;
        }
        button(id, tools[id].name, tools[id].key, () => setTool(id));
    }
    button('fit', 'Zoom to fit', 'Z', zoomFit);
    button('group', 'Make group', 'G', groupSelected);
    bar.appendChild($('#about')); // the page holds it; its place is under the tools
    keepDoubleClicks($('#side'));

    document.addEventListener('click', (e) => {
        const t = /** @type {Element} */ (e.target),
            c = /** @type {HTMLElement} */ (t.closest?.('[data-cmd]'));
        if (c && commands[c.dataset.cmd]) commands[c.dataset.cmd]();
        // keep the keyboard with the model: a focused button or link would take Space and Enter. A click of the keyboard has no count.
        const button = t.closest?.('button, a');
        if (button && e.detail) canvas.focus({ preventScroll: true });
        else if (button) drawn().then(() => focusLeft(button));
    });
    for (const menu of document.querySelectorAll('select')) {
        // a menu whose choice was made by the keyboard keeps the focus: an arrow key chooses at once, and the next one goes on
        let byKey = false;
        menu.addEventListener('keydown', () => {
            byKey = true;
        });
        for (const type of ['pointerdown', 'blur'])
            menu.addEventListener(type, () => {
                byKey = false;
            });
        menu.addEventListener('change', () => {
            if (!byKey) canvas.focus({ preventScroll: true });
        });
        // a menu reached with Tab keeps the focus, so that Tab goes on from there
        if (CSS.supports('selector(:open)'))
            menu.addEventListener('click', (e) => {
                if (e.detail) focusAfter(menu);
            });
    }
    $('#file').addEventListener('change', async (e) => {
        const f = e.target.files[0];
        e.target.value = '';
        if (f) openText(f);
    });
    $('#units').addEventListener('change', (e) => {
        doc.units = e.target.value;
        savePrefs();
        updatePanel();
        setMeasure(measure.label, '');
        scheduleAutosave();
    });
    $('#theme').addEventListener('change', (e) => {
        setTheme(e.target.value);
        savePrefs();
    });
    $('#group-name').addEventListener('change', (e) => {
        const i = [...selection.insts][0];
        if (i) edit.rename(i, e.target.value.trim());
        e.target.blur();
    });
    $('#group-name').addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === 'Escape') e.target.blur();
    });

    const sw = $('#swatches');
    for (const c of PALETTE) {
        const b = document.createElement('button');
        b.className = 'sw' + (c ? '' : ' none');
        b.title = c ? c : 'No paint (default white)';
        b.style.background = c || '#ffffff';
        b.dataset.color = c || '';
        b.addEventListener('click', () => {
            state.paint = c;
            drawSwatches();
            if (!selection.faces.size && !selection.insts.size) setTool('paint');
            else edit.paint([...selection.faces], c, [...selection.insts]);
        });
        sw.appendChild(b);
    }
    drawSwatches();
}
/**
 * Shows a notice in the bar over the viewport, or takes it away when `text` is empty. It stays until the code that
 * shows it takes it away, because it tells of a state and not of an action. `key` names the notice: another text with
 * the same key takes its place. `actions` are the buttons, each a label and what it does. `news` is no warning, and
 * the changes of a `live` one are read out.
 */
function showNotice(key, text, actions = [], { news = false, live = false } = {}) {
    let el = document.getElementById(`notice-${key}`);
    if (!text) {
        el?.remove();
        return;
    }
    if (!el) {
        el = document.createElement('div');
        el.id = `notice-${key}`;
        el.append(document.createElement('p'), document.createElement('div'));
        if (live) el.firstElementChild.setAttribute('role', 'status');
        $('#notices').insertBefore(el, document.getElementById('notice-update')); // an update can wait: it comes last
    }
    const [words, buttons] = el.children;
    el.className = news ? 'notice news' : 'notice';
    if (words.textContent !== text) words.textContent = text; // the same again would be read out again
    // the same buttons stay, with the focus that one of them may have
    if ([...buttons.children].map((b) => b.textContent).join('|') !== actions.map(([label]) => label).join('|')) {
        buttons.replaceChildren(...actions.map(([label]) => textElement('button', label, 'tb')));
    }
    // not for the second click of a double-click: the first may have put another button there
    for (const [i, [, act]] of actions.entries()) {
        /** @type {HTMLElement} */ (buttons.children[i]).onclick = (e) => {
            if (e.detail < 2) act();
        };
    }
}
/** Until the whole model is drawn again, the bar says that a part of it is missing from the view. */
onShow.shown = (whole) =>
    showNotice(
        'undrawn',
        whole ? '' : 'Part of the model could not be shown. It is still there: save it, then reload the page.',
        [['Save a file', commands.save]],
    );
const drawSwatches = () => {
    for (const b of $$('.sw')) b.classList.toggle('on', (b.dataset.color || null) === state.paint);
};
function setTheme(v) {
    if (v === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = v;
    $('#theme').value = v;
}
function savePrefs() {
    if (!erased)
        try {
            localStorage.setItem('plumbline.prefs', JSON.stringify({ units: doc.units, theme: $('#theme').value }));
        } catch {
            /* storage is off */
        }
}
function loadPrefs() {
    try {
        const p = JSON.parse(localStorage.getItem('plumbline.prefs') || '{}');
        if (['ftin', 'm', 'mm'].includes(p.units)) doc.units = p.units;
        if (['auto', 'light', 'dark'].includes(p.theme)) setTheme(p.theme);
    } catch {
        /* storage is off */
    }
    $('#units').value = doc.units;
}

/** The row of each group in the list. It stays while the group does, so it keeps the focus and takes both clicks of a double-click (BUG-22). */
const listRows = new WeakMap();
function makeListRow(inst) {
    const b = document.createElement('button');
    b.addEventListener('click', (e) => {
        if (state.editInst) exitGroup();
        if (!e.shiftKey) clearSelection();
        selection.insts.add(inst);
        updateSelectionOverlay();
        updatePanel();
        if (state.tool === 'scale') tools.scale.refresh();
    });
    b.addEventListener('dblclick', () => enterGroup(inst));
    listRows.set(inst, b);
    return b;
}
function updateGroupList() {
    const out = $('#outline'),
        rows = new Set(doc.insts.map((inst) => listRows.get(inst) ?? makeListRow(inst)));
    for (const old of [...out.children]) if (!rows.has(old)) old.remove();
    for (const [i, inst] of doc.insts.entries()) {
        const b = listRows.get(inst),
            name = defOf(inst).name + (state.editInst === inst ? ' (editing)' : '');
        b.className = 'orow' + (selection.insts.has(inst) || state.editInst === inst ? ' on' : '');
        if (b.textContent !== name) b.textContent = name;
        if (out.children[i] !== b) out.insertBefore(b, out.children[i] ?? null);
    }
    if (!doc.insts.length) out.append(textElement('span', 'No groups yet. Select geometry and press G.', 'muted'));
}

/**
 * The first click on a row of the group list selects its group, which makes the panel above the list longer or shorter.
 * So the second of a double-click can fall on another row, or on a color. It belongs to the row that got the first.
 */
function keepDoubleClicks(/** @type {HTMLElement} */ side) {
    let first = null;
    const keep = (/** @type {MouseEvent} */ e) => {
        const row = /** @type {Element} */ (e.target).closest('.orow');
        if (e.detail < 2) first = row;
        if (!first || first === row) return;
        e.stopPropagation();
        if (e.type !== 'dblclick') return;
        canvas.focus({ preventScroll: true });
        if (first.isConnected) first.dispatchEvent(new MouseEvent('dblclick')); // the first click can have taken an emptied group away
    };
    side.addEventListener('click', keep, true);
    side.addEventListener('dblclick', keep, true);
}

/** The volume of the solids of a part, or null without one. The kernel leaves out what is open. */
const volumeOf = (/** @type {Part} */ { q }) => (solidsOf(q).length ? (q.massProperties()?.volume ?? null) : null);
/** The faces of the solids that are selected whole. None when a part of a solid is selected, or a face of a shape without one. */
function wholeSolids(/** @type {Part['q']} */ q, /** @type {Set<string>} */ faces) {
    const bodies = q.bodies().filter((b) => b.faceIds.some((id) => faces.has(id))),
        solids = bodies.map((b) => [...closedFaces(q, b)]);
    return solids.every((solid) => solid.length && solid.every((id) => faces.has(id))) ? solids.flat() : [];
}
/** @param {Part['q']} q */
function unrollsFlat(q, id) {
    try {
        const r = q.develop(id, { exactOnly: true });
        return !!r?.ok;
    } catch {
        return false;
    }
}
/** The rows of the panel that take long, each as its cell and what works out its text. They are filled once the frame is drawn. */
let slowRows = [];
function fillSlowRows() {
    // another frame comes first and calls again, or the edit that runs now ends with a new panel
    if (renderQueued || running) return;
    for (const [cell, textOf] of slowRows.splice(0)) cell.textContent = textOf();
}
function updatePanel() {
    const c = ctx(),
        q = c.part.q,
        rows = [];
    slowRows = [];
    /** A value that takes long is given as the function that works it out. */
    const row = (k, v) => {
        const slow = typeof v === 'function',
            cell = textElement('dd', slow ? '…' : v);
        if (slow) slowRows.push([cell, v]);
        rows.push(textElement('dt', k), cell);
    };
    const stretched = isStretched(c),
        sized = (k, v) => {
            if (!stretched) row(k, v);
        };
    const sizeOf = (box) => {
        const s = box.getSize(new V3());
        return `${formatLength(s.x)} × ${formatLength(s.y)} × ${formatLength(s.z)}`;
    };
    const faces = [...selection.faces],
        edges = [...selection.edges],
        insts = [...selection.insts];
    let title;
    if (insts.length && !faces.length && !edges.length) {
        if (insts.length === 1) {
            const inst = insts[0],
                d = defOf(inst),
                copies = doc.insts.filter((i) => i.defId === d.id).length;
            title = `Group “${d.name}”`;
            const b = d.part.geo?.box;
            if (b && !b.isEmpty()) row('Size', sizeOf(b.clone().applyMatrix4(inst.matrix)));
            row('Volume', () => {
                const v = volumeOf(d.part);
                return v === null ? 'not a closed solid' : formatVolume(v * Math.abs(inst.matrix.determinant()));
            });
            row('Copies', copies > 1 ? `${copies} share this definition` : 'unique');
            row('Faces', d.part.q.counts().faceCount);
        } else {
            title = `${insts.length} groups`;
            row('Size', sizeOf(targetBox({ insts })));
            row('Volume', () => {
                const each = insts.map((i) => {
                    const v = volumeOf(defOf(i).part);
                    return v === null ? null : v * Math.abs(i.matrix.determinant());
                });
                return each.includes(null) ? 'not all closed solids' : formatVolume(each.reduce((a, b) => a + b, 0));
            });
        }
    } else if (faces.length === 1 && !edges.length && !insts.length) {
        const f = q.face(faces[0]);
        title = 'Face';
        if (f) {
            const mp = f.area ?? q.massProperties({ faceIds: faces })?.area;
            sized('Area', mp == null ? '—' : formatArea(mp * (1 / localLength(c, 1, null)) ** 2));
            row('Surface', f.flat ? 'flat' : f.surface);
            row('Unrolls flat', f.flat || unrollsFlat(q, faces[0]) ? 'yes' : 'no');
            row('Edges', f.edgeIds.length);
            row('Paint', c.part.colors.get(faces[0]) || 'none');
        }
    } else if (edges.length === 1 && !faces.length && !insts.length) {
        const e = q.edge(edges[0]),
            cv = q.edgeCurve(edges[0]);
        title =
            e?.curve === 'line'
                ? 'Edge'
                : cv?.kind === 'arc'
                  ? Math.abs(cv.sweepDegrees) >= 359.999
                      ? 'Circle'
                      : 'Arc'
                  : 'Curve';
        const len = q.edgeLength(edges[0]);
        if (len != null) sized('Length', formatLength(len / localLength(c, 1, null)));
        if (cv?.kind === 'arc') {
            sized('Radius', formatLength(cv.radius / localLength(c, 1, null)));
            sized('Sweep', `${Math.abs(cv.sweepDegrees).toFixed(1)}°`);
        }
        row('Faces on it', e?.faceIds.length ?? 0);
    } else if (faces.length || edges.length || insts.length) {
        title = [
            faces.length && `${faces.length} face${faces.length > 1 ? 's' : ''}`,
            edges.length && `${edges.length} edge${edges.length > 1 ? 's' : ''}`,
            insts.length && `${insts.length} group${insts.length > 1 ? 's' : ''}`,
        ]
            .filter(Boolean)
            .join(', ');
        const k = 1 / localLength(c, 1, null);
        if (faces.length) {
            let found = null;
            const measured = () => (found ??= q.massProperties({ faceIds: faces }));
            sized('Area', () => formatArea(measured().area * k * k));
            const whole = wholeSolids(q, selection.faces),
                solid = () => (whole.length === faces.length ? measured() : q.massProperties({ faceIds: whole }));
            if (whole.length) sized('Volume', () => formatVolume(Math.abs(solid()?.volume ?? 0) * k ** 3));
            const flat = faces.filter((f) => q.face(f)?.flat || unrollsFlat(q, f)).length;
            row('Unroll flat', flat === faces.length ? 'all' : `${flat} of ${faces.length}`);
        }
        if (edges.length) sized('Length', formatLength(edges.reduce((s, id) => s + (q.edgeLength(id) || 0), 0) * k));
        const box = targetBox({ ids: [...faces, ...edges], insts });
        if (!box.isEmpty()) sized('Size', sizeOf(box));
    } else {
        const n = q.counts(),
            solids = solidsOf(q).length,
            open = openOnes(q, shapesOf(q));
        title = c.inst ? `Inside “${defOf(c.inst).name}”` : 'Model';
        row('Faces', n.faceCount);
        row('Edges', n.edgeCount);
        row('Solids', solids + (open ? ` (+${open} open)` : ''));
        if (n.faceCount) {
            const k = 1 / localLength(c, 1, null);
            if (solids) sized('Volume', () => formatVolume(q.massProperties().volume * k ** 3));
            const box = c.part.geo?.box;
            if (box && !box.isEmpty()) sized('Size', sizeOf(box.clone().applyMatrix4(c.matrix)));
        }
        if (!c.inst) row('Groups', doc.insts.length);
    }
    if (stretched) row('Sizes', 'not shown, because this group is stretched. Measure with Tape.');
    $('#info-title').textContent = title;
    $('#info').replaceChildren(...rows);
    if (slowRows.length) requestRender(); // for a change that draws nothing else, such as the units
    const one = insts.length === 1 && !faces.length && !edges.length,
        two = insts.length === 2 && !faces.length && !edges.length;
    $('#group-h').hidden = !(one || two);
    $('#group-actions').style.display = one || two ? 'flex' : 'none';
    const nameBox = $('#group-name');
    nameBox.hidden = !one;
    if (one && document.activeElement !== nameBox) nameBox.value = defOf(insts[0]).name;
    for (const b of $$('#group-actions [data-cmd]')) {
        const pair = ['g-union', 'g-subtract', 'g-intersect'].includes(b.dataset.cmd);
        b.style.display = (pair ? two : one) ? '' : 'none';
    }
    updateGroupList();
    $('#ctxbar').style.display = c.inst ? 'flex' : 'none';
    if (c.inst) $('#ctxname').textContent = `Editing “${defOf(c.inst).name}”`;
    $('#units').value = doc.units; // New and Open change them, and so does their undo
    $('#btn-undo').disabled = !history.undo.length;
    $('#btn-redo').disabled = !history.redo.length;
    $('#btn-undo').title = history.undo.length ? `Undo ${history.undo.at(-1).label} (Ctrl+Z)` : 'Undo (Ctrl+Z)';
}

/* ───────────────────────────── 12. Files ───────────────────────────── */

/* The autosave rule (D001). The browser keeps one model, the stored model. A tab writes it only when
   1. the tab is attached to it: it restored the stored model, or found none, or the user chose to keep this tab's model;
   2. the tab's document changed since its last write; and
   3. nobody else has written since: the stored model has the mark that this tab last read or wrote.
   A write that puts a later model in the place of an earlier one first copies the earlier one to the previous copy.
   If the copy fails, the write is not made. Nor is any later model written while one that New or Open replaced is not
   stored with its last change. So no write takes the model that was last replaced out of storage, unless the user
   chooses to replace it without a copy. */

const AUTOSAVE_KEY = 'plumbline.autosave.v1'; // the stored model as text, which every earlier build reads and writes
const META_KEY = 'plumbline.autosave.v1.meta'; // { stamp, savedAt, size, checksum, previous: { savedAt, replacedBy } | null }
const PREVIOUS_KEY = 'plumbline.autosave.v1.previous'; // the text of the model last replaced, never an empty one; no key, no copy

/** The state of saving in this tab: saved, detached, paused, unreadable or failed. `reason` is a key of WHY_UNSAVED, or null. */
const saving = { state: 'detached', reason: null, savedAt: null };
const WHY_UNSAVED = {
    link: 'it was opened from a link',
    otherTab: 'another tab has changed the stored model',
    cleared: 'the stored model was removed from this browser',
    unreadable: 'your stored model could not be opened, and was left as it is',
    noCopy: 'there is no room in this browser to keep a copy of the stored model as well, so nothing was changed',
    full: 'the browser’s storage is full',
    off: 'storage is off in this browser',
    error: 'the last attempt failed',
};
/**
 * The stored model as this tab last read or wrote it: its mark, whether it is empty, and the `id` and the `by` of that document,
 * the earliest one if later ones have the same text.
 */
const known = { mark: 'none', id: 0, by: null, empty: true };
let changed = false; // the document, since this tab last read or wrote the stored model
/** The models that hold work of this tab which is in no file: the `id` of each, and the mark of its text when that was stored, or null if it changed since. */
const work = new Map();
const restored = new Set(); // the `id` of each model, not empty, that came from storage and that this tab has not saved as a file since
let unstored = Infinity; // the `id` of the earliest model that was replaced before its last change could be stored
let news = false; // the stored model was restored, and nothing was written or closed since
let autosaveTimer = 0;
const attached = () => saving.state === 'saved' || saving.state === 'failed';
const openedByLink = () => ['sample', 'empty'].some((p) => new URLSearchParams(location.search).has(p));

function setSaving(state, reason = null) {
    Object.assign(saving, { state, reason });
    if (state !== 'saved') news = false;
    showSaving();
    if (refusedCopy) showRefusedCopy(); // another model may have taken its place
}
/** Shows the state of saving in the notice bar, with what the user can do about it. */
function showSaving() {
    const { state, reason, savedAt } = saving;
    // on the edit queue, and only if what it was offered for is still so: a click can wait there behind another
    const act = (label, does) => [
        label,
        () => enqueue(() => (saving.state === state && saving.reason === reason ? does() : null)),
    ];
    const save = ['Save a file', commands.save],
        get = act('Download it', downloadStored);
    const replace = act('Replace the stored model, keeping no copy', replaceStored);
    const keep = (label) => [act(label, keepHere), ...(reason === 'noCopy' ? [replace] : [])]; // there may be room by now
    const previous = () => (PREVIOUS_KEY in localStorage ? [['Restore the previous model', restorePrevious]] : []);
    const actions = {
        saved: () => [...previous(), ['Close', closeNews]],
        detached: () => [save, ...keep('Keep this model here')],
        paused: () =>
            reason === 'cleared'
                ? [save, ...keep('Keep this model here')]
                : [save, ...keep('Keep this copy'), ['Load the other', loadOther]],
        unreadable: () =>
            isEmpty()
                ? [get, ...previous(), ...keep('Start a new model')]
                : [save, ...keep('Keep this model here'), get],
        // Where the stored model needs a copy first, it takes the place of the previous copy, so removing that one makes no room.
        failed: () => [
            save,
            ...(reason !== 'full'
                ? []
                : doc.id > unstored || replacedBy()
                  ? [replace]
                  : PREVIOUS_KEY in localStorage
                    ? [act('Remove the previous copy', removePrevious)]
                    : []),
        ],
    };
    if (offered?.chosen) showUpdate(); // what a reload would lose may be another thing now
    if (state === 'saved' && !news) {
        showNotice('saving', '');
        return;
    }
    const restored = [`Restored your last model${isEmpty() ? ', an empty one' : ''}`, ago(savedAt)]
        .filter(Boolean)
        .join(', saved ');
    showNotice(
        'saving',
        state === 'saved' ? `${restored}.` : `This tab is not saved automatically: ${WHY_UNSAVED[reason]}.`,
        actions[state](),
        { news },
    );
}
const closeNews = () => {
    news = false;
    showSaving();
};
/** How long ago a moment was, in words, or '' when it is not known. */
function ago(moment) {
    const minutes = Math.floor((Date.now() - Date.parse(moment)) / 60_000);
    if (Number.isNaN(minutes)) return '';
    if (minutes < 1) return 'less than a minute ago';
    /** @type {[number, Intl.RelativeTimeFormatUnit]} */
    const [size, unit] = minutes < 60 ? [1, 'minute'] : minutes < 1440 ? [60, 'hour'] : [1440, 'day'];
    return new Intl.RelativeTimeFormat('en').format(-Math.floor(minutes / size), unit);
}
const whyFailed = (e) => (/quota/i.test(e.name) ? 'full' : e.name === 'SecurityError' ? 'off' : 'error');

/** FNV-1a over the characters: 15 to 25 ms for a text of 5 MB, the most the browser keeps. */
function checksum(text) {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
    return h >>> 0;
}
/** Tells one text from another, and is the mark of a stored text that has no record. */
const markOf = (text, sum = checksum(text)) => `${text.length} ${sum}`;
/**
 * The stored model, when it was saved, its mark, which every write with a record changes, and what is known of the previous copy:
 * null when there is none. The key of the copy decides that, because the record can be missing. Throws when storage is off.
 */
function readStored() {
    const text = localStorage.getItem(AUTOSAVE_KEY);
    let meta = null;
    try {
        meta = JSON.parse(localStorage.getItem(META_KEY));
    } catch {
        /* damaged: the same as none */
    }
    const previous = PREVIOUS_KEY in localStorage ? (meta?.previous ?? { savedAt: null, replacedBy: null }) : null;
    if (!text) return { text: null, previous, savedAt: null, mark: 'none' };
    // An earlier build writes the text alone, so the record can be about a text that is no longer there.
    const sum = checksum(text),
        own = meta?.size === text.length && meta.checksum === sum;
    return { text, previous, savedAt: own ? meta.savedAt : null, mark: own ? meta.stamp : markOf(text, sum) };
}
const isEmpty = (/** @type {Pick<typeof doc, 'root' | 'insts'>} */ { root, insts } = doc) =>
    !insts.length && !root.q.counts().vertexCount;
/**
 * What would take the place of the stored model if this tab wrote now, or null when that needs no previous copy:
 * the stored model is empty, or an earlier state of this one. Undo goes back to an earlier model. The previous copy may
 * be all that holds that one, so then nothing is copied, except when the stored model came from the previous copy itself.
 */
const replacedBy = () =>
    known.empty || known.id === doc.id ? null : known.id < doc.id ? doc.by : known.by === 'restore' ? 'restore' : null;

/**
 * Writes the document as the stored model. If something replaces the one that is stored, that one is copied first.
 * Throws when there is no room, and then both texts are as they were.
 */
function writeStored(text, stored, by) {
    const sum = checksum(text),
        before = by && localStorage.getItem(PREVIOUS_KEY);
    if (by) localStorage.setItem(PREVIOUS_KEY, stored.text);
    const previous = by ? { savedAt: stored.savedAt, replacedBy: by } : stored.previous;
    const meta = {
        stamp: crypto.getRandomValues(new Uint32Array(3)).join('-'),
        savedAt: new Date().toISOString(),
        size: text.length,
        checksum: sum,
        previous,
    };
    try {
        localStorage.setItem(AUTOSAVE_KEY, text);
    } catch (e) {
        if (by) {
            if (before === null) localStorage.removeItem(PREVIOUS_KEY);
            else localStorage.setItem(PREVIOUS_KEY, before);
        }
        throw e;
    }
    Object.assign(known, { mark: meta.stamp, id: doc.id, by: doc.by, empty: isEmpty() });
    // Without its record the text is still the stored model, as if an earlier build had written it. The old record
    // goes, because it can be about an earlier previous copy.
    try {
        localStorage.setItem(META_KEY, JSON.stringify(meta));
    } catch {
        known.mark = markOf(text, sum);
        localStorage.removeItem(META_KEY);
    }
    news = false;
    saving.savedAt = meta.savedAt;
    nowStored(markOf(text, sum));
}
/** The stored model is what this tab shows: the text with this mark. */
function nowStored(mark) {
    changed = false;
    unstored = Infinity;
    if (work.has(doc.id)) work.set(doc.id, mark);
    // the address of a link would open the link's model at the next visit, and not this one
    if (openedByLink()) window.history.replaceState(null, '', location.pathname);
    if (erased) {
        erased = false;
        savePrefs();
    } // the user chose to keep something here again
    setSaving('saved');
}
/** Writes the document now if the rule allows it: when the timer ends, when the page is hidden or left, and before New and Open. */
function autosaveNow() {
    clearTimeout(autosaveTimer);
    autosaveTimer = 0;
    if (!changed || !attached() || doc.id > unstored) return;
    try {
        const text = savedText();
        if (text === null) {
            scheduleAutosave();
            return;
        } // an edit is half done. If the page is going, the last write stands.
        const stored = readStored(); // only now, so that little time passes before the write
        if (stored.mark !== known.mark) setSaving('paused', stored.text ? 'otherTab' : 'cleared');
        else if (text === stored.text) {
            // Stored already. A write would give the same text a new mark, and no event tells another tab of that: its next write
            // would be refused. The next write here still copies this text, if the document replaced an earlier one that has it too.
            if (doc.id < known.id) Object.assign(known, { id: doc.id, by: doc.by });
            known.empty = isEmpty(); // also after the user gave it up
            nowStored(markOf(text));
        } else writeStored(text, stored, replacedBy());
    } catch (e) {
        console.warn('Autosave failed.', e);
        setSaving('failed', whyFailed(e));
    }
}
/** There is something to write: do it soon, together with what changes until then. */
function scheduleAutosave() {
    changed = true;
    if (attached() && !autosaveTimer) autosaveTimer = setTimeout(autosaveNow, 300);
}
/** A transaction changed the document, or undo or redo did. */
function documentChanged(tx) {
    // What New and Open bring is empty, or a file. A refused edit is in neither list, and leaves the model as it was.
    if (!tx.documents && [history.undo, history.redo].some((list) => list.at(-1) === tx)) work.set(doc.id, null);
    if (!tx.loadsStored) scheduleAutosave();
    showSaving(); // some actions depend on the document
}
/** New or Open, or a redo of them, is about to replace the document: store it, or remember that it is not stored. */
function autosaveReplaced() {
    autosaveNow();
    if (changed && attached() && !isEmpty()) unstored = Math.min(unstored, doc.id);
}
onDocument('ended', ({ tx, changed: differs }) => {
    if (differs) documentChanged(tx);
});
onDocument('replacing', autosaveReplaced);
/**
 * The models with work of this tab that leaving would lose, by `id`: the open one, and those that undo or redo leads back to.
 * What was stored once may be gone by now, because another tab or the user replaced or removed it.
 */
function unkept() {
    const within = [doc.id, ...[...history.undo, ...history.redo].flatMap((tx) => tx.documents ?? [])],
        unfiled = [...new Set(within)].filter((id) => work.has(id));
    if (!unfiled.length) return [];
    let stored = [];
    try {
        stored = [AUTOSAVE_KEY, PREVIOUS_KEY].map((key) => markOf(localStorage.getItem(key) ?? ''));
    } catch {
        /* storage is off: it holds nothing */
    }
    return unfiled.filter((id) => !stored.includes(work.get(id)));
}
let agreed = false; // the user just chose to reload, and was told what that loses
window.addEventListener('pagehide', autosaveNow);
window.addEventListener('beforeunload', (e) => {
    autosaveNow();
    const asked = agreed;
    agreed = false; // for one reload
    if (!asked && saving.state !== 'saved' && unkept().length) e.preventDefault(); // the browser asks whether to leave
});
document.addEventListener('visibilitychange', () => {
    if (document.hidden) autosaveNow();
});
/** Another tab wrote the stored model, or somebody removed it: say so before more is drawn here. */
function noticeOthers() {
    if (saving.state === 'detached') return; // it has nothing to do with the stored model
    try {
        const { mark, text } = readStored();
        if (saving.state === 'paused' || mark !== known.mark) setSaving('paused', text ? 'otherTab' : 'cleared');
    } catch (e) {
        setSaving('failed', whyFailed(e));
    }
}
window.addEventListener('storage', (e) => {
    if (e.key === AUTOSAVE_KEY || e.key === null) noticeOthers();
});

/* Documents from outside (D008). The runner tries each in a worker, which can be stopped, before the page loads it. Until
   then the page is as it was, and the user goes on with the open model: what opens comes after those edits, as one step. */

const PATIENT = 300; // seconds without progress that the user can choose to wait, for a large model on a slow computer
let documentQueue = Promise.resolve(); // the end of the queue of documents that are being opened. It runs beside the edit queue.
let noAnswer = null; // takes away the question about a document, as if the user said no
let waiting = 0; // the documents in the queue whose turn has not come
let opening = 0; // those, and the one whose turn it is
/**
 * Opens documents one after another, in the order they were asked for. None waits behind a question: the answer is no then.
 * @template T
 * @param {() => Promise<T>} fn
 */
function inTurn(fn) {
    noAnswer?.();
    waiting++;
    opening++;
    const p = documentQueue.then(() => {
        waiting--;
        return fn();
    });
    documentQueue = p
        .catch((e) => {
            console.error(e);
        })
        .then(() => {
            opening--;
        });
    return p;
}
/** Asks about a document in the notice bar, and resolves to whether the user chose `yes`. */
const ask = (text, yes) =>
    waiting
        ? Promise.resolve(false)
        : new Promise((done) => {
              const answer = (agreed) => () => {
                  noAnswer = null;
                  showNotice('opening', '');
                  done(agreed);
              };
              noAnswer = answer(false);
              showNotice(
                  'opening',
                  text,
                  [
                      [yes, answer(true)],
                      ['Do not open it', noAnswer],
                  ],
                  { live: true },
              );
          });
/** The `runner` of the reader for a document that is called `name`. After a second the notice bar tells of it, with a button that ends it. */
const trial =
    (name, patience = PATIENCE) =>
    async (definitions, onDefinition) => {
        const stop = new AbortController(),
            all = definitions.length;
        const onSecond = (done) =>
            showNotice(
                'opening',
                `${name} is being checked before it opens${all > 1 ? `: ${done} of ${all} parts are done` : ''}.`,
                [['Cancel', () => stop.abort()]],
                { news: true, live: true },
            );
        const tried = await tryOut(definitions, { signal: stop.signal, patience, onDefinition, onSecond });
        if (tried.error?.code === 'runner.unavailable') lookForUpdate(true); // after an update the worker of this build may be gone
        showNotice('opening', '');
        return tried;
    };
/** Reads a document from outside, as `readDoc` does, once the runner has tried it. Only the user can say to read it without that. */
async function readOutside(source, name, words = say) {
    autosaveNow(); // should this tab end with it, the last change is kept
    let got = await readDoc(source, words, trial(name));
    if (
        got.code === 'runner.silent'
        && (await ask(
            `${name} was not opened: checking it made no progress for ${PATIENCE} seconds. A very large model can need longer.`,
            'Try for 5 minutes',
        ))
    ) {
        got = await readDoc(source, words, trial(name, PATIENT));
    }
    if (
        got.code === 'runner.unavailable'
        && (await ask(
            `${name} could not be checked first. If it is damaged, this page can freeze, and work that is not saved is lost then.`,
            'Open it all the same',
        ))
    ) {
        got = await readDoc(source, words);
    }
    return got;
}
/** Whether a stored text surely holds no geometry. It is not loaded for that: it can be the one that never came to an end. */
async function holdsNothing(text) {
    const { data } = await records(text, READER);
    return !!data && !data.insts.length && data.root.mesh.mesh?.vertices?.length === 0;
}

/* What the user can choose in the notice bar. */

const saySaved = () => {
    if (saving.state === 'saved') setStatus('This tab is saved automatically now.');
};
/** This tab's model takes the place of the stored one, which becomes the previous copy. Without room for that, nothing changes. */
async function keepHere() {
    try {
        const { text } = readStored(),
            nothing = !!text && (await holdsNothing(text));
        const stored = readStored(),
            mine = savedText();
        // One that cannot be read may hold anything. Only an empty model, or this very one, needs no copy.
        if (!stored.text || stored.text === mine || (nothing && stored.text === text)) {
            replaceStored();
            return;
        }
        writeStored(mine, stored, 'keep');
        saySaved();
    } catch (e) {
        console.warn('The model could not be kept.', e);
        setSaving(saving.state, whyFailed(e) === 'full' ? 'noCopy' : whyFailed(e));
    }
}
/** The user gives up the stored model. If this write fails, the next ones need no copy of it either. */
function replaceStored() {
    try {
        if (!attached()) known.mark = readStored().mark;
    } catch (e) {
        setSaving('failed', whyFailed(e));
        return;
    }
    Object.assign(known, { id: doc.id, by: doc.by, empty: true }); // as good as empty: it needs no copy
    saving.state = 'failed'; // attached, and about to try
    changed = true;
    unstored = Infinity;
    autosaveNow();
    saySaved();
}
function removePrevious() {
    localStorage.removeItem(PREVIOUS_KEY);
    changed = true;
    autosaveNow();
    saySaved();
}
/** The text of the stored model as a file, for a build or a person that can read it. */
function downloadStored() {
    const { text } = readStored();
    if (text) download('stored-model.plumbline.json', text, 'application/json');
    else setStatus('The stored model was removed from this browser.', true);
}
function downloadPrevious() {
    const text = localStorage.getItem(PREVIOUS_KEY);
    if (text) download('previous-model.plumbline.json', text, 'application/json');
    else setStatus('The previous model was removed from this browser.', true);
}
/** The previous copy that could not be opened, as the notice bar offers it: its text, the sentence that says why, and whether it was downloaded. */
let refusedCopy = null;
/** Whether the browser still keeps that copy. */
function keepsRefusedCopy() {
    try {
        return localStorage.getItem(PREVIOUS_KEY) === refusedCopy.text;
    } catch {
        return false; // storage is off
    }
}
/** Offers that copy as a file, also when the browser no longer keeps it: then nothing else holds it. */
function showRefusedCopy() {
    const copy = refusedCopy,
        { text, why } = copy;
    showNotice(
        'previous',
        `${why} ${keepsRefusedCopy() ? 'It was left as it is.' : 'This browser no longer keeps it, so this is the last chance to download it.'}`,
        [
            [
                'Download it',
                () => {
                    download('previous-model.plumbline.json', text, 'application/json');
                    copy.downloaded = true;
                    showUpdate(); // a reload may lose nothing now
                },
            ],
            [
                'Close',
                () => {
                    refusedCopy = null;
                    showNotice('previous', '');
                    showUpdate(); // nor does it lose what was given up
                },
            ],
        ],
    );
}
/** Opens the previous copy as one step. The model that was open becomes the previous copy, and undo changes them back. */
async function restorePrevious() {
    const text = localStorage.getItem(PREVIOUS_KEY);
    closeNews();
    if (!text) {
        setStatus('The previous model was removed from this browser.', true);
        return;
    }
    const name = 'The previous model';
    await inTurn(async () => {
        // to reload only where that loses nothing: in any other state this tab's model may be stored nowhere
        const got = await readOutside(text, name, (e) => sayStored(e, name, saving.state === 'saved' ? undefined : ''));
        if (
            !got.refused
            && (await openModel(
                'Restore the previous model',
                got,
                'Restored the previous model. Undo brings the last one back.',
                { by: 'restore', name },
            ))
        )
            return;
        refusedCopy = { text, why: got.refused ?? notShown(name) };
        showRefusedCopy();
    });
}
/**
 * Opens the model that another tab stored, as one step, and attaches this tab to it. Nothing is written: that would
 * pause the other tab. Undo brings this tab's model back and pauses the tab again, so its older model is not written
 * over the newer one.
 */
const loadOther = () =>
    inTurn(async () => {
        if (saving.state !== 'paused') return; // the user chose something else meanwhile
        const stored = readStored();
        if (!stored.text) {
            setSaving('paused', 'cleared');
            return;
        }
        const name = 'The other model',
            got = await readOutside(
                stored.text,
                name,
                // never to reload: this tab's model is stored nowhere
                (e) => sayStored(e, name, e.code === 'runner.canceled' ? ' Choose Load the other to try again.' : ''),
            );
        if (saving.state !== 'paused') return; // or while it was read
        const unopened = () => {
            known.mark = stored.mark;
            setSaving('unreadable', 'unreadable');
        };
        if (got.refused) {
            setStatus(got.refused, true);
            if (got.code !== 'runner.canceled') unopened();
            return;
        }
        const opened = await openModel(
            'Load the other model',
            got,
            'Loaded the model of the other tab. Undo brings yours back.',
            {
                by: 'restore',
                name,
                also(tx) {
                    let there = {
                        state: 'saved',
                        reason: null,
                        savedAt: stored.savedAt,
                        changed: false,
                        unstored: Infinity,
                        known: { mark: stored.mark, id: doc.id, by: doc.by, empty: isEmpty() },
                    };
                    let wasErased = false; // before this step attached the tab
                    const change = () => {
                        const here = { ...saving, changed, unstored, known: { ...known } };
                        ({ changed, unstored } = there);
                        Object.assign(known, there.known);
                        saving.savedAt = there.savedAt;
                        setSaving(there.state, there.reason);
                        there = here;
                        noticeOthers(); // who may have written since
                        if (attached()) {
                            wasErased = erased;
                            erased = false;
                        } else erased ||= wasErased;
                    };
                    tx.app(change, change);
                    tx.loadsStored = true;
                },
            },
        );
        if (!opened && saving.state === 'paused') unopened();
    });

/* Erasing (D008). No open tab writes anything back, until its user chooses there to keep a model. */

let erased = false; // whether this browser's data was erased since this tab last stored its model, or was attached to another's
/** Tells every open tab: storage that is empty already sends no event when it is cleared. Null where the browser refuses it together with storage. */
const erasing = (() => {
    try {
        return new BroadcastChannel('plumbline.erasing');
    } catch {
        return null;
    }
})();
if (erasing)
    erasing.onmessage = () =>
        window.plumbline.ready.then(
            () => {
                try {
                    const { text, mark } = readStored();
                    if (!text || (attached() && mark === known.mark)) localStorage.clear(); // what this tab wrote before it could know goes too
                    sessionStorage.clear();
                } catch {
                    /* storage is off */
                }
                stopSaving();
            },
            () => {
                /* it did not start, and stores nothing */
            },
        );
function stopSaving() {
    clearTimeout(autosaveTimer);
    autosaveTimer = 0;
    erased = true;
    for (const id of restored) work.set(id, null); // from now on this tab may be all that holds them
    if (saving.state !== 'detached') setSaving('paused', 'cleared');
}
/** The models that may be in no file, each with what saves it as one, and `seen`, which changes when they or the stored model do. */
async function onlyHere() {
    autosaveNow(); // storage holds the last change then
    const { text, previous, mark } = readStored(),
        found = [];
    const isOpen = attached() && mark === known.mark && (!changed || doc.id === known.id); // the stored model is the open one
    if (!isEmpty() && (work.has(doc.id) || restored.has(doc.id) || (text && isOpen)))
        found.push(['the open model', commands.save]);
    if (text && !isOpen && !(await holdsNothing(text))) found.push(['the stored model', downloadStored]); // one that cannot be read may hold anything
    if (previous) found.push(['the previous copy', downloadPrevious]);
    return { found, seen: [mark, ...found.map(([name]) => name)].join() };
}
const notErased = (e) => setStatus(`Nothing was erased: ${WHY_UNSAVED[whyFailed(e)]}.`, true);
/** Names what exists only here and offers to save it. Asked `again`, it offers to erase. */
const askToErase = (again = false) =>
    enqueue(async () => {
        try {
            const { found, seen } = await onlyHere(),
                names = new Intl.ListFormat('en').format(found.map(([name]) => name));
            const only =
                names
                && ` Unless you saved ${found.length > 1 ? 'them as files, these are' : 'it as a file, this is'} only here: ${names}.`;
            const cancel = ['Cancel', () => showNotice('erase', '')];
            if (again)
                showNotice(
                    'erase',
                    `Erase it all now? Plumbline cannot bring it back.${only} An open tab shows its model until you close it.`,
                    [['Erase this browser’s data', () => enqueue(() => eraseData(seen))], cancel],
                );
            else
                showNotice(
                    'erase',
                    `This removes the models and the settings that Plumbline keeps in this browser.${only}`,
                    [
                        ...found.map(([name, save]) => [`Save ${name}`, save]),
                        ['Erase…', () => askToErase(true)],
                        cancel,
                    ],
                );
        } catch (e) {
            notErased(e);
        }
    });
/** Erases what the question was about, which had `seen` this. If that is no longer so, it asks again. */
async function eraseData(seen) {
    try {
        if ((await onlyHere()).seen !== seen) {
            setStatus('Nothing was erased yet, because the models have changed since the question.', true);
            askToErase(true);
            return;
        }
    } catch (e) {
        notErased(e);
        return;
    }
    showNotice('erase', '');
    erasing?.postMessage(null); // first, so that the other tabs stop
    stopSaving();
    try {
        await emptyStorage();
        setStatus('This browser’s data was erased. An open tab stores nothing until you choose to keep its model.');
    } catch (e) {
        console.warn('Erasing failed.', e);
        setStatus('The browser did not erase everything. Its own settings can clear the data of this site.', true);
    }
}
/** Removes whatever this address keeps in the browser, known here or not. Where one kind fails, the others are removed all the same. */
async function emptyStorage() {
    const all = async (list, remove) => Promise.all(((await list) ?? []).map(remove)); // no list: the browser does not offer that kind here
    const kinds = [
        async () => localStorage.clear(),
        async () => sessionStorage.clear(),
        async () => {
            await all(window.cookieStore?.getAll(), ({ name }) => cookieStore.delete(name));
            if (document.cookie) throw new Error('Cookies are left.');
        },
        () => all(window.caches?.keys(), (name) => caches.delete(name)),
        () =>
            all(
                indexedDB.databases?.(),
                ({ name }) =>
                    new Promise((done, failed) => {
                        const request = indexedDB.deleteDatabase(name);
                        request.onsuccess = done;
                        request.onerror = () => failed(request.error);
                        request.onblocked = () => failed(new Error(`The database ${name} is in use.`));
                    }),
            ),
    ];
    const failures = (await Promise.allSettled(kinds.map((erase) => erase()))).flatMap((r) =>
        r.status === 'rejected' ? [r.reason] : [],
    );
    if (failures.length) throw new AggregateError(failures);
}

/**
 * Opens the stored model, if there is one that can be read and shown. Returns what follows for saving, as `setSaving`
 * takes it, and what to tell the user, as `setStatus` does. It never throws, because then no later visit could start.
 */
async function restore() {
    let stored,
        said = [''];
    try {
        stored = readStored();
    } catch (e) {
        console.warn('Storage could not be read.', e);
        return { outcome: ['failed', whyFailed(e)] };
    }
    if (stored.text) {
        $('#loading').textContent = 'Opening your last model…';
        try {
            const { next, units, notes, refused } = await readOutside(stored.text, 'Your last model', sayStored);
            if (refused) throw new Refusal(refused);
            refuseUnshown(next, 'Your last model');
            replaceNow(next);
            doc.units = units;
            said = [['Restored your last model.', ...notes].join(' ')];
        } catch (e) {
            if (!(e instanceof Refusal)) console.error(e);
            known.mark = stored.mark;
            return {
                outcome: ['unreadable', 'unreadable'],
                said: [e instanceof Refusal ? e.message : `Your last model was not opened: ${e.message}`, true],
            };
        }
        if (!isEmpty()) restored.add(doc.id);
    }
    Object.assign(known, { mark: stored.mark, id: doc.id, empty: isEmpty() });
    saving.savedAt = stored.savedAt;
    return { outcome: ['saved'], said };
}

/* Updates (D006). When the site has another build than this page, newer or older, the notice bar offers it. Nothing else
   happens: the page goes on with its own files, and only the user reloads it. */

const declined = new Set(); // the builds whose notice the user closed in this tab
/** The build that is offered: its commit, and whether the user chose it while a reload would lose something. */
let offered = null;
let lookedAt = Number.NEGATIVE_INFINITY; // when this tab last asked for the build
const ASKING = 'Asking the site for the update…';

/**
 * Asks the site for its build: after the start, when the tab gets the focus again, and when a part that is loaded late does
 * not come. Such a part is `needed`, and a reload brings it, so then a build is offered even if its notice was closed.
 */
async function lookForUpdate(needed = false) {
    if (!BUILD || BUILD.commit === 'unknown') return; // nothing to compare with
    lookedAt = Date.now();
    const commit = await servedCommit();
    if (!commit || commit === offered?.commit) return;
    const wanted = commit !== BUILD.commit && (needed || !declined.has(commit));
    offered = wanted ? { commit, chosen: false } : null;
    showUpdate();
}
/** What a reload would lose: each model by its `id`, and a previous copy by its text, with the sentence that says so. */
function lostByReload() {
    const ids = unkept(),
        lost = new Map();
    // a change that is about to be stored is not lost: a reload stores it first
    if (ids.includes(doc.id) && !(autosaveTimer && saving.state === 'saved'))
        lost.set(doc.id, 'A reload would lose this model, because it is saved nowhere.');
    for (const id of ids)
        if (id !== doc.id)
            lost.set(id, 'A reload would lose a model that only Undo or Redo brings back, and that is saved nowhere.');
    if (refusedCopy && !refusedCopy.downloaded && !keepsRefusedCopy())
        lost.set(refusedCopy.text, 'A reload would lose the previous model, which only this tab still has.');
    return lost;
}
/** Shows the offer, if there is one. Once the user chose it, it says first what a reload would lose, as long as that is so. */
function showUpdate() {
    if (!offered) {
        showNotice('update', '');
        return;
    }
    const lost = offered.chosen ? lostByReload() : new Map(),
        close = ['Close', closeUpdate];
    offered.chosen = lost.size > 0;
    if (lost.size)
        showNotice(
            'update',
            `Update available. ${[...new Set(lost.values())].join(' ')}`,
            [
                ...(lost.has(doc.id) ? [['Save a file', commands.save]] : []),
                ['Reload all the same', () => takeUpdate(lost)],
                close,
            ],
            { live: true },
        );
    else
        showNotice(
            'update',
            'Update available. Reload the page to use it. Undo cannot go back past a reload.',
            [['Reload', () => takeUpdate(lost)], close],
            { news: true, live: true },
        );
}
/** Ends the offer. A reload that the user chose, and that still waits, does not come then. */
function closeUpdate() {
    declined.add(offered.commit);
    offered = null;
    showUpdate();
    endAsking();
}
/** A name that is being typed counts. WebKit leaves the focus in its box when a button is clicked. */
function takeTyped() {
    const box = document.activeElement;
    if (box instanceof HTMLInputElement) box.blur();
}
/** Takes away that the site is being asked, unless another message has taken its place. */
function endAsking() {
    if ($('#status').textContent === ASKING) setStatus('');
}
/**
 * Reloads the page after every edit that was asked for, if the offer still stands then. `told` is what the notice said that
 * a reload loses when the user chose it. Without an answer of the site a reload would leave nothing but a message of the browser.
 */
async function takeUpdate(told) {
    const taken = offered;
    takeTyped();
    if (noAnswer) {
        noAnswer(); // as when another document is opened
        await documentQueue;
    }
    setStatus(ASKING);
    const commit = await servedCommit();
    if (offered === taken && !commit)
        setStatus('The update cannot be reached now, so nothing was reloaded. Try again later.', true);
    else if (offered === taken) {
        takeTyped(); // also what was typed while the site was asked
        await enqueue(() => offered === taken && reload(told));
    }
    endAsking();
}
/** Stores the model and reloads the page, unless that would lose more than what the user was told: then the notice says so first. */
function reload(told) {
    autosaveNow();
    if (opening) {
        setStatus('A file is being opened. Reload when that is done, or cancel it first.', true);
        return;
    }
    const lost = lostByReload();
    if ([...lost].some(([what, words]) => told.get(what) !== words)) {
        offered.chosen = true;
        showUpdate();
        return;
    }
    agreed = lost.size > 0;
    location.reload();
}

function download(name, data, type) {
    const url = URL.createObjectURL(new Blob([data], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    setStatus(`Saved ${name}.`);
}
/** Open a document from a file or its text. One that cannot be read or shown changes nothing. */
const openText = (source) =>
    inTurn(async () => {
        const got = await readOutside(source, 'This file');
        if (got.refused) {
            setStatus(got.refused, true);
            return null;
        }
        return openModel('Open', got, 'Opened.', { name: 'This file' });
    });
/**
 * Puts a document that was read in place of the open one, shows the whole of it, and says `done`. `name` is what the user
 * calls it, and the other options are those of `replaceDocument`. Resolves to null when it cannot be shown: then the
 * status line says so, and nothing has changed.
 */
async function openModel(
    label,
    /** @type {Awaited<ReturnType<typeof readDoc>>} */ { next, units, notes },
    done,
    { name, ...options },
) {
    const r = await edit.replaceDocument(label, next, {
        units,
        notes: [done, ...notes],
        fits: (it) => refuseUnshown(it, name),
        ...options,
    });
    if (r && options.by === 'restore' && !isEmpty()) restored.add(doc.id);
    if (r) zoomFit();
    return r;
}

/** STEP, STL or flat-pattern PDF of the document, as text. Runs on the edit queue. */
function exportText(kind) {
    return enqueue(async () => {
        try {
            if (kind === 'step') {
                const items = [];
                if (doc.root.q.counts().faceCount) items.push({ model: doc.root.model, name: 'Model' });
                for (const inst of doc.insts)
                    items.push({
                        model: await bake(defOf(inst).part.model.clone(), inst.matrix),
                        name: defOf(inst).name,
                    });
                if (!items.length) throw new Refusal('There is nothing to export.');
                const r = writeStep(items, { name: 'plumbline-model' });
                if (!r.text) throw new Refusal('STEP export was refused.');
                return r.text;
            }
            if (kind === 'stl') {
                const out = ['solid plumbline'],
                    a = new V3(),
                    b = new V3(),
                    c = new V3(),
                    n = new V3();
                for (const pl of placements.values()) {
                    const p = pl.part?.geo?.pos;
                    if (!p) continue;
                    if (pl.part.geo.undrawn)
                        throw new Refusal(
                            'Part of the model could not be shown, and the STL file would lack it. Save the model instead.',
                        );
                    const flip = pl.matrix.determinant() < 0;
                    for (let i = 0; i + 8 < p.length; i += 9) {
                        a.set(p[i], p[i + 1], p[i + 2])
                            .applyMatrix4(pl.matrix)
                            .multiplyScalar(1000);
                        b.set(p[i + 3], p[i + 4], p[i + 5])
                            .applyMatrix4(pl.matrix)
                            .multiplyScalar(1000);
                        c.set(p[i + 6], p[i + 7], p[i + 8])
                            .applyMatrix4(pl.matrix)
                            .multiplyScalar(1000);
                        if (flip) {
                            const t = b.clone();
                            b.copy(c);
                            c.copy(t);
                        }
                        n.crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
                        const f = (v) => `${+v.x.toFixed(4)} ${+v.y.toFixed(4)} ${+v.z.toFixed(4)}`;
                        out.push(
                            `facet normal ${f(n)}`,
                            'outer loop',
                            `vertex ${f(a)}`,
                            `vertex ${f(b)}`,
                            `vertex ${f(c)}`,
                            'endloop',
                            'endfacet',
                        );
                    }
                }
                if (out.length === 1) throw new Refusal('There is nothing to export.');
                out.push('endsolid plumbline');
                return out.join('\n');
            }
            const cx = ctx();
            let part = cx.part,
                faces = [...selection.faces],
                title = 'Flat pattern';
            if (!faces.length && selection.insts.size === 1) {
                const d = defOf([...selection.insts][0]);
                part = d.part;
                title = d.name;
            }
            if (!faces.length && !part.q.counts().faceCount && doc.insts.length) {
                part = defOf(doc.insts[0]).part;
                title = defOf(doc.insts[0]).name;
            }
            if (!faces.length) faces = part.q.faceIds();
            if (!faces.length) throw new Refusal('There are no faces to lay flat.');
            const paper = K.paperModel(part.model, faces, { paper: { size: 'A3', orientation: 'landscape' } });
            if (!paper?.pages?.length) throw new Refusal('None of these faces could be laid flat.');
            return K.paperPdf(paper, title);
        } catch (e) {
            return exportFailed(e);
        }
    });
}
function exportFailed(e) {
    if (!(e instanceof Refusal)) console.error(e);
    setStatus(e instanceof Refusal ? e.message : `Export failed: ${e.message}`, true);
    return null;
}

/** The view as PNG bytes, without selection or tool marks. Runs on the edit queue. */
function exportPicture() {
    return enqueue(async () => {
        try {
            if (![...placements.values()].some((pl) => pl.part.geo.count || pl.part.geo.lines))
                throw new Refusal('There is nothing to export.');
            if (Math.min(viewEl.clientWidth, viewEl.clientHeight) < 50)
                throw new Refusal('The view is too small for a picture. Make the window larger.');
            const file = await pictureOfView();
            if (!file) throw new Refusal('The browser could not make the picture. Try a smaller window.');
            return new Uint8Array(await file.arrayBuffer());
        } catch (e) {
            return exportFailed(e);
        }
    });
}
/** Draws the model as it is in the document, reads the canvas, and puts the marks back. Answers null when the browser refuses. */
function pictureOfView() {
    resize(); // the canvas follows a new size of the view only with the next frame
    const marks = [selGroup, hoverMesh, overlayObj, previewPl.g].map((o) => ({ o, visible: o.visible }));
    const before = [...placements.values()].map((pl) => ({
        pl,
        visible: pl.g.visible,
        matrix: pl.g.matrix.clone(),
        faded: pl.front.material === mats.frontFade,
    }));
    try {
        for (const { o } of marks) o.visible = false;
        for (const { pl } of before) {
            pl.g.visible = true;
            pl.g.matrix.copy(pl.matrix);
            setPlacementGeo(pl, pl.part.geo, false);
        }
        return new Promise((done) => {
            // drawn and read in one turn: the browser may clear the canvas once it has shown it
            renderer.render(scene, camera);
            if (renderer.getContext().isContextLost())
                throw new Refusal('The 3D view has stopped. Save your model, then reload the page.');
            canvas.toBlob(done, 'image/png');
        });
    } finally {
        for (const { o, visible } of marks) o.visible = visible;
        for (const { pl, visible, matrix, faded } of before) {
            pl.g.visible = visible;
            pl.g.matrix.copy(matrix);
            setPlacementGeo(pl, pl.part.geo, faded);
        }
        requestRender(); // before the browser shows the canvas again
    }
}

/* ───────────────────────────── 13. The sample building ───────────────────────────── */

/** A gabled studio with a door, windows, and a porch on four posts that share one definition. */
async function buildSample() {
    const next = emptyDocument();
    /** @returns {Point} */
    const P = (x, y, z) => [x * FT, y * FT, z * FT];
    /** @returns {[Point, Point, Point, Point]} */
    const rect = (x0, y0, x1, y1, z) => [P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)];
    const group = (name, model, colors = new Map(), places = [new M4()]) => {
        const id = newId('d'),
            def = { id, name, part: partFrom(next.root.geometry, id, model, colors) };
        next.defs.set(def.id, def);
        for (const m of places) next.insts.push({ id: newId('i'), defId: def.id, matrix: m });
        return def;
    };
    const box = async (a, b) => {
        const m = next.root.geometry.newModel();
        must(
            await K.draw.cuboid(m, {
                base: { kind: 'rectangle', corners: rect(a[0], a[1], b[0], b[1], a[2]) },
                height: (b[2] - a[2]) * FT,
            }),
            'Box',
        );
        return m;
    };
    const paintAll = (model, color) =>
        new Map(
            K.query(model)
                .faceIds()
                .map((f) => [f, color]),
        );

    // Walls, in the model itself: a ring 6" thick pushed up 8', then openings cut through.
    const m = next.root.model,
        q = K.query(m);
    let r = must(await K.draw.rectangle(m, { corners: rect(0, 0, 16, 12, 0) }), 'Walls');
    r = must(
        await K.offset(m, { mode: 'inset', faceIds: r.created.faces, distance: 0.5 * FT }, { miters: false }),
        'Walls',
    );
    must(await K.erase(m, { entityIds: [r.value.ids[0]] }), 'Walls');
    must(await K.offset(m, { mode: 'push', faceIds: [q.faceIds()[0]], distance: 8 * FT }), 'Walls');
    const opening = async (corners) => {
        const o = must(await K.draw.rectangle(m, { corners }), 'Opening');
        must(await K.offset(m, { mode: 'push', faceIds: [o.created.faces[0]], distance: -0.5 * FT }), 'Opening');
    };
    await opening([P(6.5, 0, 0), P(9.5, 0, 0), P(9.5, 0, 6.75), P(6.5, 0, 6.75)]); // the door
    await opening([P(1.75, 0, 3), P(4.75, 0, 3), P(4.75, 0, 6.5), P(1.75, 0, 6.5)]); // front windows
    await opening([P(11.25, 0, 3), P(14.25, 0, 3), P(14.25, 0, 6.5), P(11.25, 0, 6.5)]);
    await opening([P(16, 4, 3), P(16, 8, 3), P(16, 8, 6.5), P(16, 4, 6.5)]); // side windows
    await opening([P(0, 8, 3), P(0, 4, 3), P(0, 4, 6.5), P(0, 8, 6.5)]);
    await opening([P(10, 12, 3), P(6, 12, 3), P(6, 12, 6.5), P(10, 12, 6.5)]); // back window

    // The roof: a slab with its ridge line moved up, which folds it into a gable.
    const roof = next.root.geometry.newModel(),
        rq = K.query(roof);
    r = must(await K.draw.rectangle(roof, { corners: rect(-1, -1, 17, 13, 8) }), 'Roof');
    must(await K.offset(roof, { mode: 'push', faceIds: r.created.faces, distance: 0.4 * FT }), 'Roof');
    r = must(await K.draw.line(roof, { points: [P(-1, 6, 8.4), P(17, 6, 8.4)] }), 'Roof');
    must(
        await K.transformEntities(
            roof,
            { entityIds: r.value.halfEdgeIds, matrix: kmat(new M4().makeTranslation(0, 0, 4.2 * FT)) },
            { bend: 'fold' },
        ),
        'Roof',
    );
    const roofColors = new Map(
        rq
            .faceIds()
            .filter((f) => (rq.face(f).normal?.[2] ?? 0) > 0.2)
            .map((f) => [f, '#a8482e']),
    );
    group('Roof', roof, roofColors);

    const floor = await box([0.5, 0.5, 0], [15.5, 11.5, 0.25]);
    group('Floor', floor, paintAll(floor, '#c9a27a'));
    const deck = await box([4, -5, 0], [12, 0, 0.5]);
    group('Porch deck', deck, paintAll(deck, '#c9a27a'));
    const post = await box([-1 / 6, -1 / 6, 0], [1 / 6, 1 / 6, 7]);
    group(
        'Post',
        post,
        paintAll(post, '#f5f1e8'),
        [
            [4.5, -4.5],
            [11.5, -4.5],
            [4.5, -0.5],
            [11.5, -0.5],
        ].map(([x, y]) => new M4().makeTranslation(x * FT, y * FT, 0.5 * FT)),
    );
    const canopy = await box([3.5, -5.5, 7.5], [12.5, 0, 7.9]);
    group('Porch roof', canopy, paintAll(canopy, '#a8482e'));
    return next;
}

/* ───────────────────────────── 14. Start ───────────────────────────── */

function replaceNow(next) {
    Object.assign(doc, next, { id: ++modelCount });
    state.editInst = null;
    clearSelection();
    history.undo.length = 0;
    history.redo.length = 0;
}

/** What begins every id that the kernel gives in this tab: a letter, but no z, and 11 letters or digits, all by chance (D010). */
const newWriter = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(12)), (n, i) => (i ? n % 36 : 10 + (n % 25)).toString(36)).join(
        '',
    );

/** What ended the start: `code` is the state of D009 that boot.ts has the words for, and `message` is for a problem report. */
const startFailure = (code, message, cause = null) => Object.assign(new Error(message, { cause }), { code });

/** Runs a part of the start that waits. The bars and panels have no model to work on yet. Only the notice bar answers, above the loading text. */
async function withoutCommands(fn) {
    const all = $$('#top, #tools, #side');
    for (const e of all) e.inert = true;
    try {
        return await fn();
    } finally {
        for (const e of all) e.inert = false;
    }
}

async function openApplication() {
    loadPrefs();
    buildInterface();
    makeRenderer();
    resize();
    try {
        await adapter.start(newWriter());
    } catch (e) {
        throw startFailure('start.kernel-failed', e?.message ?? String(e), e);
    }
    // A link must never replace the stored model, so a tab opened by one does not touch it.
    const { outcome, said = [''] } = openedByLink()
        ? { outcome: ['detached', 'link'] }
        : await withoutCommands(restore);
    const loaded = doc.id > 0; // restore() opened the stored model
    if (!loaded && !new URLSearchParams(location.search).has('empty') && outcome[0] !== 'unreadable') {
        try {
            replaceNow(await buildSample());
        } catch (e) {
            console.error(e);
            setStatus('The sample building could not be built.', true);
        }
    }
    show(false, true);
    setView('iso');
    setTool('select');
    changed = false;
    news = loaded;
    setSaving(...outcome);
    noticeOthers(); // who may have written while the stored model was tried
    setInterval(() => {
        if (news) showSaving();
    }, 60_000); // the age it gives grows
    setStatus(...said);
    $('#loading').remove(); // last: whatever fails before it is told in its place
    lookForUpdate();
    for (const event of ['focus', 'pageshow']) // the second when Back shows this page as it was left
        window.addEventListener(event, () => {
            if (Date.now() - lookedAt >= PAUSE) lookForUpdate();
        });
}
/** Called by boot.ts, which shows why when this fails. It does not run by itself: a module that failed at its end would leave half an application. */
export const start = () => {
    window.plumbline.ready = openApplication();
    return window.plumbline.ready;
};

/** Resolves when no document is being opened, the queue is empty, and the view and the panel show its result. */
async function drawn() {
    for (let seen = []; seen[0] !== documentQueue || seen[1] !== chain || renderQueued || slowRows.length; ) {
        seen = [documentQueue, chain];
        await Promise.all(seen);
        if (renderQueued) await new Promise((done) => requestAnimationFrame(done));
        else if (slowRows.length) await new Promise((done) => setTimeout(done));
    }
}
/** Resolves when nothing is pending: no edit, no frame, no autosave, no point about to be remembered. */
async function idle() {
    for (await drawn(); autosaveTimer || dwell.timer; await drawn()) await new Promise((done) => setTimeout(done, 10));
}

/* ── The test hook (D005): all that a browser test may use. Every value is a copy. ── */

const uncaught = [],
    problems = [];
let checking = false;
const noteError = (e) => {
    if (uncaught.length < 100) uncaught.push(String(e?.message ?? e));
};
window.addEventListener('error', (e) => noteError(e.error ?? e.message));
window.addEventListener('unhandledrejection', (e) => noteError(e.reason));

const definitions = () => [{ id: 'root', name: 'Model', part: doc.root }, ...doc.defs.values()];
/** Adds to `problems` what `validate` finds in the root and in every group definition. */
function checkDocument(when) {
    for (const { name, part } of definitions())
        for (const p of K.validate(part.model).problems) problems.push(`${when}: ${name}: ${p.message}`);
}
/** @param {Def} def */
function definitionSnapshot({ id, name, part }) {
    const q = part.q,
        n = q.counts(),
        box = q.bounds();
    return {
        id,
        name,
        counts: {
            faces: n.faceCount,
            edges: n.edgeCount,
            vertices: n.vertexCount,
            solids: solidsOf(q).length,
            open: openOnes(q, q.bodies()),
        },
        volume: q.massProperties()?.volume ?? null,
        bounds: box && { min: [...box.min], max: [...box.max] },
    };
}
/** An operation's answer as D003's Result. The words of a refusal are on the status line. */
async function resultOf(pending) {
    const value = await pending;
    return value ? { ok: true, value } : { ok: false, error: { message: $('#status').textContent } };
}
/** The operations `run` names: plain data in and out, points in meters. */
const RUNNABLE = {
    line: ({ points, closed }) => edit.line(points.map(vec), closed),
    arc: ({ start, end, bulge }) => edit.arc(vec(start), vec(end), vec(bulge)),
    rectangle: ({ corners }) => edit.rectangle(corners.map(vec)).then((r) => r && { faces: r.faces }),
    push: ({ face, distance }) => edit.push(face, distance),
    paint: ({ faces, color }) => edit.paint(faces, color),
};
const testHook = {
    ready: null,
    drawn,
    idle,
    read: () => ({
        root: 'root',
        definitions: definitions().map(definitionSnapshot),
        instances: doc.insts.map((i) => ({
            id: i.id,
            definition: i.defId,
            name: defOf(i).name,
            matrix: [...i.matrix.elements],
        })),
    }),
    session: () => ({
        tool: state.tool,
        editing: state.editInst?.id ?? null,
        units: doc.units,
        selection: {
            faces: [...selection.faces],
            edges: [...selection.edges],
            instances: [...selection.insts].map((i) => i.id),
        },
        undo: history.undo.length,
        redo: history.redo.length,
        save: saving.state,
        status: { text: $('#status').textContent, error: $('#status').classList.contains('err') },
    }),
    /** Where a model point is on the page, and whether the pointer reaches the canvas there. */
    screenOf(point) {
        const s = project(vec(point)),
            b = viewEl.getBoundingClientRect(),
            x = b.left + s.x,
            y = b.top + s.y;
        return { x, y, onCanvas: !s.behind && document.elementFromPoint(x, y) === canvas };
    },
    run: async (name, args) =>
        Object.hasOwn(RUNNABLE, name)
            ? resultOf(RUNNABLE[name](args))
            : { ok: false, error: { message: `No operation is called “${name}”.` } },
    open: (file) => resultOf(openText(typeof file === 'string' ? file : new TextDecoder().decode(file))),
    save: () => enqueue(savedText),
    async export(format) {
        const made =
            format === 'png'
                ? await exportPicture()
                : ['step', 'stl', 'pdf'].includes(format)
                  ? await exportText(format)
                  : null;
        if (made === null) throw new Error(`Export to ${format} failed. ${$('#status').textContent}`);
        return format === 'pdf' ? Uint8Array.from(made, (ch) => ch.charCodeAt(0) & 255) : made;
    },
    view: (name) => {
        if (name === 'fit') zoomFit();
        else setView(name);
    },
    /** Everything found so far. The first call starts the checking, so nobody else pays for it. */
    problems() {
        if (!checking) {
            checking = true;
            onDocument('ended', ({ label, drawn }) => {
                if (drawn) checkDocument(label);
            });
            checkDocument('At the first check');
        }
        return [...problems];
    },
    errors: () => [...uncaught],
};

/** For the console: the operations the tools call. No test uses them, and they go with D002-10. */
window.plumbline = {
    K,
    THREE,
    doc,
    state,
    ops: edit,
    tools,
    selection,
    history,
    commands,
    ctx,
    defOf,
    infer,
    parseLength,
    formatLength,
    setTool,
    setView,
    zoomFit,
    undo: undoAction,
    redo: redoAction,
    serialize: serializeDoc,
    openText,
    exportText,
    autosaveNow,
    syncView,
    camera: () => ({
        pos: arr(cam.pos).map((v) => +v.toFixed(4)),
        yaw: +cam.yaw.toFixed(4),
        pitch: +cam.pitch.toFixed(4),
    }),
    stats(part = ctx().part) {
        const q = part.q,
            mp = q.massProperties();
        return {
            counts: q.counts(),
            bodies: q.bodies().map((b) => ({ closed: b.closed, faces: b.faceIds.length })),
            volumeFt3: mp ? mp.volume / FT ** 3 : null,
            problems: K.validate(part.model).problems.length,
            groups: doc.insts.length,
            undo: history.undo.length,
            redo: history.redo.length,
        };
    },
    ...testHook,
};
