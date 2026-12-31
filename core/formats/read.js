// The strict reader (docs/designs/D011-file-format.md): every document from outside comes through `read`,
// which answers with a whole, checked document, or refuses with a code and has changed nothing.
// It uses no page, and its caller hands it the schema library and the kernel, so it runs the same in Node and in a
// browser. It reads version 1, which is frozen: this reader of it is kept for good. The design also describes what
// is not here yet: the archive of version 2, migration, salvage, and saved records and display geometry.
import { recordProblem } from './records.js';
import { ruleProblem, version1 } from './version-1.js';

/** D008 owns these values. A release may raise one, never lower it: a file that opened once always opens. */
export const LIMITS = Object.freeze({
    bytes: 128 * 2 ** 20,     // of JSON text
    depth: 32,                // today's files use up to 12
    definitions: 10_000,
    instances: 100_000,
    nameLength: 256,          // a longer name is cut, with a notice
    magnitude: 1e9,           // meters, for any coordinate or matrix entry
});

const refuse = (code, data = {}, kernel) => ({ ok: false, error: { code, kind: 'input', data, ...kernel && { kernel } }, notices: [] });
const tooLarge = (limits, limit, path) => refuse('file.too-large', { limit, most: limits[limit], ...path && { path } });

// How a file begins: version 2's archive, whose first entry is stored as it is, and version 1 as it has always been written.
const ARCHIVE = /^PK\x03\x04.*mimetypeapplication\/vnd\.plumbline\+zip/s, VERSION_1 = /^\s*\{\s*"app"\s*:\s*"plumbline"/;

/**
 * Read a document: a file or its text.
 * `options` is { limits, z, geometry }: `z` is the schema library, and `geometry` the kernel's
 * { kernel: its release, loadModel, validate }.
 * Resolves to { ok: true, value: { document }, notices } or { ok: false, error: { code, kind, data, kernel? }, notices },
 * and never throws for what a file holds. messages.js has the words for every code.
 * `document` is { units, root: { model, colors }, defs: [{ id, name, model, colors }], insts: [{ id, defId, matrix }] }.
 */
export async function read(source, { limits, z, geometry }) {
    // 1 Container
    let text, head;
    try {
        head = typeof source === 'string' ? source.slice(0, 200) : await source.slice(0, 200).text();
        if (ARCHIVE.test(head)) return refuse('file.newer', { schema: 2 });
        if ((typeof source === 'string' ? new Blob([source]) : source).size > limits.bytes) return tooLarge(limits, 'bytes');
        text = typeof source === 'string' ? source : await source.text();
    } catch { return refuse('file.damaged'); }   // the browser could not read the file to its end
    let data;
    try { data = JSON.parse(text); } catch { return refuse(VERSION_1.test(head) ? 'file.damaged' : 'file.not-plumbline'); }

    // 2 Stamps, before anything else in the file is judged: a newer one may hold what this release calls wrong
    if (data?.app !== 'plumbline') return refuse('file.not-plumbline');
    if (typeof data.version === 'number' && data.version > 1) return refuse('file.newer', { schema: data.version });
    if (isNewer(data.requires?.kernel, geometry.kernel)) return refuse('file.newer', { kernel: data.requires.kernel });

    // 3 Schema: depth and numbers, counts, then the shape
    const found = recordProblem(data, limits);
    if (found) return found.limit ? tooLarge(limits, found.limit, found.path) : refuse('file.invalid', { path: found.path });
    if (data.defs?.length > limits.definitions) return tooLarge(limits, 'definitions');
    if (data.insts?.length > limits.instances) return tooLarge(limits, 'instances');
    const shape = version1(z).safeParse(data);
    if (!shape.success) return refuse('file.invalid', { path: shape.error.issues[0].path.join('.') });

    // 5 Invariants (4, migration, starts with version 2)
    const broken = ruleProblem(shape.data);
    if (broken) return refuse('file.invalid', { path: broken });

    // 6 Geometry
    const notices = [], { units, root, defs, insts } = shape.data;
    const document = { units, root: null, defs: [], insts };
    for (const { mesh, colors, ...def } of [{ ...root, id: 'root' }, ...defs]) {
        const loaded = load(mesh, geometry);
        if (loaded.error) {
            const { code, message } = loaded.error;
            return refuse(code === 'newer-format' ? 'file.newer' : 'file.geometry', { definition: def.id }, { verb: 'loadModel', code, message });
        }
        if (loaded.problems) notices.push({ code: 'file.geometry-problems', level: 'warning', data: { definition: def.id, problems: loaded.problems } });
        const faces = new Set(mesh.mesh.faces.map((f) => f.id)), kept = colors.filter(([face]) => faces.has(face));
        if (kept.length < colors.length) notices.push({ code: 'file.paint-dropped', level: 'info', data: { definition: def.id, faces: colors.length - kept.length } });
        const part = { model: loaded.model, colors: new Map(kept) };
        if (def.id === 'root') { document.root = part; continue; }
        const name = def.name.slice(0, limits.nameLength).replace(/[\ud800-\udbff]$/, '');   // never half a character
        if (name !== def.name) notices.push({ code: 'file.name-cut', level: 'warning', data: { definition: def.id, limit: limits.nameLength } });
        document.defs.push({ ...def, name, ...part });
    }
    return { ok: true, value: { document }, notices };
}

/** The kernel's reading of one definition's records: { model, problems: how many it finds in it } or { error }. */
function load(saved, geometry) {
    try {
        // The records alone: the kernel's stamp, and the list of edits it keeps beside them, are not the model.
        const { format, formatVersion, mesh } = saved;
        const r = geometry.loadModel({ format, formatVersion, mesh }, { tolerances: 'keep' });
        return r.ok ? { model: r.model, problems: geometry.validate(r.model).problems.length } : r;
    } catch (e) { return { error: { code: 'threw', message: String(e?.message ?? e) } }; }
}

/** Whether release `a` comes after release `b`, both written like 0.2.0. */
function isNewer(a, b) {
    if (typeof a !== 'string' || !/^\d+\.\d+\.\d+$/.test(a)) return false;   // the schema refuses it
    const [x, y] = [a, b].map((v) => v.split('.').map(Number)), at = x.findIndex((n, i) => n !== y[i]);
    return at >= 0 && x[at] > y[at];
}
