// The strict reader (docs/designs/D011-file-format.md): every document from outside comes through `read`,
// which answers with a whole, checked document, or refuses with a code and has changed nothing.
// It uses no page, and its caller hands it the schema library and the kernel, so it runs the same in Node and in a
// browser. It reads version 1, which is frozen: this reader of it is kept for good. The design also describes what
// is not here yet: the archive of version 2, migration, salvage, and saved records and display geometry.
import { recordProblem } from './records.js';
import { ruleProblem, version1 } from './version-1.js';

/** D008 owns these values. A release may raise one, never lower it: a file that opened once always opens. */
export const LIMITS = Object.freeze({
    bytes: 128 * 2 ** 20, // of JSON text
    depth: 32, // today's files use up to 12
    definitions: 10_000,
    instances: 100_000,
    nameLength: 256, // a longer name is cut, with a notice
    magnitude: 1e9, // meters, for any coordinate or matrix entry
});

const refuse = (code, data = {}, kernel) => ({
    ok: false,
    error: { code, kind: 'input', data, ...(kernel && { kernel }) },
    notices: [],
});
const tooLarge = (limits, limit, path) =>
    refuse('file.too-large', { limit, most: limits[limit], ...(path && { path }) });

/** Whether a file begins like version 2's archive, whose first entry is stored as it is. */
const isArchive = (head) => head.startsWith('PK\x03\x04') && head.includes('mimetypeapplication/vnd.plumbline+zip');
const VERSION_1 = /^\s*\{\s*"app"\s*:\s*"plumbline"/; // as it has always been written

/**
 * Read a document: a file or its text.
 * `options` is { limits, z, geometry, runner }: `z` is the schema library, and `geometry` the kernel's
 * { kernel: its release, loadModel, validate }. `runner`, if there is one, tries the geometry elsewhere first, where it
 * can be stopped (D008): it is given the records of each definition and a function, which it calls for one definition
 * after another with what it found: { problems } or { error }. Nothing is loaded here before it passed there. It resolves to
 * { ok: true }, or to a refusal when it was stopped.
 * Resolves to { ok: true, value: { document }, notices } or { ok: false, error: { code, kind, data, kernel? }, notices },
 * and never throws for what a file holds. messages.js has the words for every code.
 * `document` is { units, root: { model, colors }, defs: [{ id, name, model, colors }], insts: [{ id, defId, matrix }] }.
 */
export async function read(source, { limits, z, geometry, runner = null }) {
    const { data, refusal } = await records(source, { limits, z, geometry });
    return refusal ?? definitions(data, limits, geometry, runner); // 6 Geometry
}

/** The records of a document, after every check that needs no geometry: { data } or { refusal }. */
export async function records(source, { limits, z, geometry }) {
    const { data, refusal } = await contents(source, limits); // 1 Container
    const early = refusal ?? stampProblem(data, geometry.kernel) ?? sizeProblem(data, limits); // 2 Stamps, 3 Schema
    if (early) return { refusal: early };
    const shape = version1(z).safeParse(data);
    if (!shape.success) return { refusal: refuse('file.invalid', { path: shape.error.issues[0].path.join('.') }) };
    const broken = ruleProblem(shape.data); // 5 Invariants (4, migration, starts with version 2)
    return broken ? { refusal: refuse('file.invalid', { path: broken }) } : { data: shape.data };
}

/** What the text of a file holds: { data } or { refusal }. */
async function contents(source, limits) {
    let head, text;
    try {
        const file = typeof source === 'string' ? new Blob([source]) : source;
        head = await file.slice(0, 200).text();
        if (isArchive(head)) return { refusal: refuse('file.newer', { schema: 2 }) };
        if (file.size > limits.bytes) return { refusal: tooLarge(limits, 'bytes') };
        text = typeof source === 'string' ? source : await file.text();
    } catch {
        return { refusal: refuse('file.damaged') };
    } // the browser could not read the file to its end
    try {
        return { data: JSON.parse(text) };
    } catch {
        return { refusal: refuse(VERSION_1.test(head) ? 'file.damaged' : 'file.not-plumbline') };
    }
}

/** The refusal of a foreign or newer file, before anything else in it is judged: a newer one may hold what this release calls wrong. */
function stampProblem(data, kernel) {
    if (data?.app !== 'plumbline') return refuse('file.not-plumbline');
    if (typeof data.version === 'number' && data.version > 1) return refuse('file.newer', { schema: data.version });
    return isNewer(data.requires?.kernel, kernel) ? refuse('file.newer', { kernel: data.requires.kernel }) : null;
}

/** The refusal of a document whose depth, numbers or counts are out of range, before its shape is looked at. */
function sizeProblem(data, limits) {
    const found = recordProblem(data, limits);
    if (found)
        return found.limit ? tooLarge(limits, found.limit, found.path) : refuse('file.invalid', { path: found.path });
    if (data.defs?.length > limits.definitions) return tooLarge(limits, 'definitions');
    return data.insts?.length > limits.instances ? tooLarge(limits, 'instances') : null;
}

/**
 * What the kernel makes of each definition up to the first that fails: { found: its model and its problems, or the error },
 * or { refusal } when the runner was stopped.
 */
async function geometryOf(all, geometry, runner) {
    const meshes = all.map((d) => bare(d.mesh)),
        found = [];
    const take = (tried = null) => found.push(load(meshes[found.length], geometry, tried));
    if (runner) {
        const tried = await runner(meshes, take);
        return tried.ok ? { found } : { refusal: tried };
    }
    while (found.length < all.length && !found.at(-1)?.error) take();
    return { found };
}

/** The document with a kernel model for each definition, and what the reader changed or found in them. */
async function definitions({ units, root, defs, insts }, limits, geometry, runner) {
    const all = [{ ...root, id: 'root' }, ...defs],
        { found, refusal } = await geometryOf(all, geometry, runner);
    if (refusal) return refusal;
    const notices = [],
        document = { units, root: null, defs: [], insts };
    for (const [i, { model, problems, error }] of found.entries()) {
        const { mesh, colors, ...def } = all[i];
        const note = (code, level, data) => notices.push({ code, level, data: { definition: def.id, ...data } });
        if (error)
            return refuse(
                error.code === 'newer-format' ? 'file.newer' : 'file.geometry',
                { definition: def.id },
                { verb: 'loadModel', code: error.code, message: error.message },
            );
        if (problems) note('file.geometry-problems', 'warning', { problems });
        const part = { model, colors: paint(colors, mesh, note) };
        if (def.id === 'root') document.root = part;
        else document.defs.push({ ...def, name: shortened(def.name, limits.nameLength, note), ...part });
    }
    return { ok: true, value: { document }, notices };
}

/** The paint of the faces that are there: earlier builds also kept some of faces that were gone. */
function paint(colors, mesh, note) {
    const faces = new Set(mesh.mesh.faces.map((f) => f.id)),
        kept = colors.filter(([face]) => faces.has(face));
    if (kept.length < colors.length) note('file.paint-dropped', 'info', { faces: colors.length - kept.length });
    return new Map(kept);
}

/** A name within the limit, never cut inside a character. */
export function shortened(name, limit, note = (_code, _level, _data) => {}) {
    const short = name.slice(0, limit).replace(/[\ud800-\udbff]$/, '');
    if (short !== name) note('file.name-cut', 'warning', { limit });
    return short;
}

/** The records alone: the kernel's stamp, and the list of edits it keeps beside them, are not the model. */
const bare = ({ format, formatVersion, mesh }) => ({ format, formatVersion, mesh });

/**
 * The kernel's reading of one definition's records: { model, problems: how many it finds in it } or { error }.
 * `tried` is what the runner found in it, if it was tried: then the kernel looks for problems only there.
 */
export function load(saved, geometry, tried = null) {
    if (tried?.error) return tried;
    try {
        const r = geometry.loadModel(saved, { tolerances: 'keep' });
        if (!r.ok) return { error: { code: r.error.code, message: r.error.message } };
        return {
            model: r.model,
            problems: (tried ?? { problems: geometry.validate(r.model).problems.length }).problems,
        };
    } catch (e) {
        return { error: { code: 'threw', message: String(e?.message ?? e) } };
    }
}

/** Whether release `a` comes after release `b`, both written like 0.2.0. */
function isNewer(a, b) {
    if (typeof a !== 'string' || !/^\d+\.\d+\.\d+$/.test(a)) return false; // the schema refuses it
    const [x, y] = [a, b].map((v) => v.split('.').map(Number)),
        at = x.findIndex((n, i) => n !== y[i]);
    return at >= 0 && x[at] > y[at];
}
