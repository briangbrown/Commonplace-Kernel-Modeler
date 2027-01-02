// The file: a ZIP archive that every save writes anew and a reader can use while it still arrives. Sizes stand in front of each
// entry, no byte belongs to none, and the directory at the end is checked byte by byte against what came. FORM.md has the rules.
import { FormError, encode, decode } from './cbor.mjs';
import { RULE } from './display.mjs';
import { pack, unpack } from './tables.mjs';
import { inline, lines } from './text.mjs';

export const SCHEMA = 2, MEDIA_TYPE = 'application/vnd.plumbline+zip';
/** What a file may hold at most: bytes of all entries before packing, and of those with records and drawings; values in all records,
 *  and letters in all their texts. D008 owns the numbers. */
export const LIMITS = { bytes: 2 ** 29, recordBytes: 2 ** 27, values: 10_000_000, letters: 2 ** 28 };
const AT_ONCE = 12; // entries that are compressed or read side by side
const PATH = /^(?!.*(?:^|\/)(?:\.{0,2}|__proto__)(?:\/|$))[A-Za-z0-9._\/-]{1,200}$/; // parts of letters, digits, ".", "_" and "-"; none is empty, "." or "..", and none reaches a prototype
/** The entries of the manifest that belong to the format itself. */
const OWN = { document: { path: 'document', role: 'document' }, thumbnail: { path: 'thumbnail.png', role: 'thumbnail', type: 'image/png', derived: true } };
const HEX = /^[0-9a-f]{64}$/;
const manifestText = (manifest) => `${lines(manifest, (v) => lines(v))}\n`;
const utf8 = new TextEncoder(), fromUtf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const refuse = (why) => { throw new FormError(why); };

// ------------------------------------------------------------------------------------------------------------ bytes and streams
const TABLES = (() => { // CRC-32, eight bytes at a time
    const t = Array.from({ length: 8 }, () => new Int32Array(256));
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; t[0][n] = c; }
    for (let n = 0; n < 256; n++) for (let k = 1; k < 8; k++) t[k][n] = (t[k - 1][n] >>> 8) ^ t[0][t[k - 1][n] & 255];
    return t;
})();
export function crc32(b) {
    const [t0, t1, t2, t3, t4, t5, t6, t7] = TABLES, whole = b.length - (b.length % 8);
    let c = -1, i = 0;
    for (; i < whole; i += 8) { c ^= b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24); c = t7[c & 255] ^ t6[(c >>> 8) & 255] ^ t5[(c >>> 16) & 255] ^ t4[c >>> 24] ^ t3[b[i + 4]] ^ t2[b[i + 5]] ^ t1[b[i + 6]] ^ t0[b[i + 7]]; }
    for (; i < b.length; i++) c = (c >>> 8) ^ t0[(c ^ b[i]) & 255];
    return ~c >>> 0;
}
export const sha256 = async (bytes) => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
export const toHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
/** Bytes through a CompressionStream or its opposite, `most` at most. Written straight into it: by way of a Blob and a Response
 *  Chromium takes 2 to 10 times as long. */
async function through(stream, bytes, most = Infinity) {
    const writer = stream.writable.getWriter(), reader = stream.readable.getReader(), parts = [];
    let size = 0;
    const written = Promise.all([writer.write(bytes), writer.close()]);
    written.catch(() => {}); // the reader gets the same error
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        if ((size += value.length) > most) { reader.cancel().catch(() => {}); refuse('An entry is longer than its header says.'); }
    }
    await written;
    return parts.length === 1 ? parts[0] : join(parts, size);
}
function join(parts, size) { const all = new Uint8Array(size); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } return all; }
export const deflate = (bytes) => through(new CompressionStream('deflate-raw'), bytes);
export const inflate = (bytes, most) => through(new DecompressionStream('deflate-raw'), bytes, most);
/** Runs `work` on every item, a few side by side, and gives the results in order. */
export async function each(items, work) {
    const out = new Array(items.length);
    let next = 0;
    const run = async () => { while (next < items.length) { const i = next++; out[i] = await work(items[i], i); } };
    await Promise.all(Array.from({ length: Math.min(AT_ONCE, items.length) }, run));
    return out;
}

// -------------------------------------------------------------------------------------------------------------------------- ZIP
const LOCAL = 0x04034b50, CENTRAL = 0x02014b50, END = 0x06054b50, HEAD = 30;
/** The 26 bytes that both headers of an entry share: version 2.0, names in UTF-8, one fixed date, sizes, no extra field. */
function shared(view, at, { name, method, crc, packed, size }) {
    view.setUint16(at, 20, true); view.setUint16(at + 2, 0x0800, true); view.setUint16(at + 4, method, true); view.setUint32(at + 6, 0x00210000, true); // 1 January 1980
    view.setUint32(at + 10, crc, true); view.setUint32(at + 14, packed.length, true); view.setUint32(at + 18, size, true); view.setUint16(at + 22, name.length, true);
}
function localHeader(entry) { const b = new Uint8Array(HEAD + entry.name.length), v = new DataView(b.buffer); v.setUint32(0, LOCAL, true); shared(v, 4, entry); b.set(entry.name, HEAD); return b; }
function directory(entries) {
    const b = new Uint8Array(entries.reduce((n, e) => n + 46 + e.name.length, 22)), v = new DataView(b.buffer);
    let at = 0, offset = 0;
    for (const e of entries) {
        v.setUint32(at, CENTRAL, true); v.setUint16(at + 4, 20, true); shared(v, at + 6, e); v.setUint32(at + 42, offset, true); b.set(e.name, at + 46);
        at += 46 + e.name.length; offset += HEAD + e.name.length + e.packed.length;
    }
    v.setUint32(at, END, true); v.setUint16(at + 8, entries.length, true); v.setUint16(at + 10, entries.length, true); v.setUint32(at + 12, at, true); v.setUint32(at + 16, offset, true);
    return b;
}
/** An entry ready for the archive. Deflated, unless that does not make it smaller. */
export async function entryOf(path, bytes, compress = true) {
    const small = compress ? await deflate(bytes) : bytes, method = small.length < bytes.length ? 8 : 0;
    return { path, name: utf8.encode(path), method, crc: crc32(bytes), size: bytes.length, packed: method ? small : bytes };
}
/** The parts of an archive: each entry with its header, then the directory. */
export const zip = (entries) => [...entries.flatMap((e) => [localHeader(e), e.packed]), directory(entries)];
const equal = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
/** Cuts an archive into its entries while the bytes arrive. */
class Cutter {
    constructor(left) { this.parts = []; this.have = 0; this.entries = []; this.paths = new Set(); this.left = left; this.head = null; }
    add(part) { this.parts.push(part); this.have += part.length; }
    /** The next `n` bytes, which stay, or null if they have not arrived. */
    peek(n) { if (this.have < n) return null; if (this.parts[0].length < n) this.parts = [join(this.parts, this.have)]; return this.parts[0].subarray(0, n); }
    drop(n) { this.parts[0] = this.parts[0].subarray(n); this.have -= n; if (!this.parts[0].length) this.parts.shift(); }
    /** The next entry that has arrived in full, or null. */
    next() {
        const head = this.head ?? this.readHead();
        if (!head || this.have < head.length + head.packedSize) return null; // without joining parts, so that a large entry is joined once
        const all = this.peek(head.length + head.packedSize), entry = { ...head, packed: all.subarray(head.length) };
        if (!equal(localHeader(entry), all.subarray(0, head.length))) refuse(`The header of ${head.path} is not as Plumbline writes it.`);
        this.drop(all.length); this.head = null; this.entries.push(entry);
        return entry;
    }
    readHead() {
        const first = this.peek(HEAD);
        if (!first) return null;
        const v = new DataView(first.buffer, first.byteOffset, HEAD);
        if (v.getUint32(0, true) !== LOCAL) return null; // the directory, or nothing that belongs to an archive: see `end`
        const method = v.getUint16(8, true), crc = v.getUint32(14, true), packedSize = v.getUint32(18, true), size = v.getUint32(22, true), nameLength = v.getUint16(26, true), named = this.peek(HEAD + nameLength);
        if (method !== 0 && method !== 8) refuse('An entry is packed in an unknown way.');
        if (method ? packedSize >= size : packedSize !== size) refuse('An entry is not smaller than before it was packed, or has two sizes.');
        if (size > this.left.bytes) refuse('The file holds more bytes than allowed.');
        if (!named) return null;
        const name = named.slice(HEAD), path = String.fromCharCode(...name);
        if (!PATH.test(path)) refuse('An entry has a name that is not allowed.');
        if (this.paths.has(path)) refuse(`${path} stands twice.`);
        this.paths.add(path); this.left.bytes -= size;
        if (/^(document$|content\/|display\/)/.test(path) && (this.left.recordBytes -= size) < 0) refuse('The records take more bytes than allowed.');
        return (this.head = { path, name, method, crc, packedSize, size, length: HEAD + nameLength });
    }
    end() {
        if (this.head || !this.have || !equal(directory(this.entries), this.peek(this.have))) refuse('The file is cut off, or its directory does not fit its entries.');
    }
}
let strict;
/** Does this engine refuse bytes behind the end of a deflate stream? The standard demands it, but Node 22 passes over them. */
export const refusesMore = () => (strict ??= inflate(new Uint8Array([3, 0, 0]), 1).then(() => false, () => true));
async function bytesOf(entry) {
    let bytes;
    if (!entry.method) bytes = entry.packed.slice(); // a view would keep the whole file
    else try { bytes = await inflate(entry.packed, entry.size); } catch (e) { throw e instanceof FormError ? e : new FormError(`${entry.path} cannot be unpacked.`); }
    if (entry.method && !(await refusesMore()) && (await inflate(entry.packed.subarray(0, -1), entry.size).then(() => true, () => false))) refuse(`${entry.path} has bytes behind its end.`);
    if (bytes.length !== entry.size || crc32(bytes) !== entry.crc) refuse(`${entry.path} is damaged.`);
    return bytes;
}

// ------------------------------------------------------------------------------------------------------------------------- write
/** How often each definition is shown, counted from the root through all instances. */
function shownTimes({ root, definitions, instances }) {
    const placed = new Map(), times = {};
    for (const i of Object.values(instances)) { if (!placed.has(i.parent)) placed.set(i.parent, []); placed.get(i.parent).push(i.definition); }
    const inside = new Map(); // definition: times of each below it
    const below = (id, depth) => {
        if (inside.has(id) || depth > 32) return inside.get(id) ?? new Map();
        const all = new Map([[id, 1]]);
        inside.set(id, new Map()); // a definition inside itself, which the checks of D010 refuse, must not hang a save
        for (const child of placed.get(id) ?? []) for (const [d, n] of below(child, depth + 1)) all.set(d, (all.get(d) ?? 0) + n);
        inside.set(id, all);
        return all;
    };
    for (const [id, n] of below(root, 0)) if (definitions[id]) times[definitions[id].version] = (times[definitions[id].version] ?? 0) + n;
    return times;
}
/** Writes a file: { document, contents: { version label: record }, displays?: { version label: part }, assets?: { SHA-256: bytes },
 *  thumbnail?, others?: [{ path, role, type?, derived?, data }], ext?, schema?, requires, generator }. Gives the parts of the file
 *  in order, for a Blob. `kept` holds the entries of earlier saves: contents by version label, because equal labels mean equal content. */
export async function write(file, kept = new Map()) {
    const { document, contents, displays = {}, assets = {}, thumbnail, others = [], ext = {}, schema = SCHEMA, requires, generator } = file;
    const labels = [...new Set(Object.values(document.definitions).map((d) => d.version))], made = await each(labels, async (label) => {
        let one = kept.get(label);
        if (!one) { if (!Object.hasOwn(contents, label)) refuse(`The content ${label} is missing.`); const bytes = encode(pack(contents[label])), [entry, hash] = await Promise.all([entryOf(`content/${label}`, bytes), sha256(bytes)]); kept.set(label, one = { entry, hash, sha256: toHex(hash) }); }
        if (one.kernel !== requires.kernel) one.display = undefined; // another release may draw it in another way
        if (!one.display && displays[label]) one.kernel = requires.kernel, one.display = await entryOf(`display/${label}`, encode([one.hash, requires.kernel, RULE, displays[label]]));
        return one;
    });
    const times = shownTimes(document), order = made.map((one, i) => ({ one, label: labels[i], weight: (times[labels[i]] ?? 0) / (one.entry.size + (one.display?.size ?? 0)) }));
    order.sort((a, b) => b.weight - a.weight || (a.label < b.label ? -1 : 1));
    const definitions = Object.fromEntries(Object.entries(document.definitions).map(([id, d]) => [id, { ...d, sha256: kept.get(d.version).sha256 }]));
    const form = pack({ ...document, definitions }), record = encode(form), named = new Set(form[0]); // an asset stays while the record names it
    const list = [{ ...OWN.document, data: record }, ...(thumbnail ? [{ ...OWN.thumbnail, data: thumbnail }] : []), ...others];
    const listed = await each(list, async ({ data, ...entry }) => ({ ...entry, sha256: toHex(await sha256(data)) }));
    const manifest = utf8.encode(manifestText({ format: 'plumbline', schema, requires, generator, ext, entries: listed }));
    const entries = [await entryOf('mimetype', utf8.encode(MEDIA_TYPE), false), await entryOf('manifest.json', manifest)];
    if (thumbnail) entries.push(await entryOf('thumbnail.png', thumbnail, false));
    entries.push(await entryOf('document', record));
    for (const { one } of order) { entries.push(one.entry); if (one.display) entries.push(one.display); }
    entries.push(...(await each(Object.keys(assets).filter((name) => named.has(name)).sort(), async (name) => { const path = `assets/${name}`; if (!kept.has(path)) kept.set(path, await entryOf(path, assets[name])); return kept.get(path); })), ...(await each(others, ({ path, data }) => entryOf(path, data))));
    return { parts: zip(entries), entries, sha256: listed[0].sha256 };
}

// -------------------------------------------------------------------------------------------------------------------------- read
/** Reads a file from a Blob, bytes, or a stream of bytes, and gives back what `write` took, with `notices`. Each entry is used as
 *  soon as it is there: `on.document(document)` comes first, then `on.content(label, record, display)`, whose display part may
 *  be undefined. Refuses, with a FormError, a file that is not as `write` leaves it, apart from the order of entries. */
export async function read(source, { on = {}, kernel, limits = LIMITS } = {}) {
    const left = { ...limits }, cutter = new Cutter(left), file = { contents: {}, displays: {}, assets: {}, others: [], notices: [] }, expected = new Map([['manifest.json', { role: 'manifest' }]]), running = new Set(), held = new Map();
    const hashes = new Set(), expectedAssets = new Set();
    let waiting = [], failed = null, assets = new Set();
    const handlers = {
        manifest: async (bytes) => {
            const text = fromUtf8.decode(bytes), m = JSON.parse(text);
            if (m?.format !== 'plumbline') refuse('The file is no Plumbline document.');
            if (!(m.requires?.read <= SCHEMA)) refuse(`The file needs a reader of schema ${m.requires?.read}.`);
            if (!(m.requires.write <= SCHEMA)) file.notices.push(`Only a writer of schema ${m.requires.write} can save the file without loss.`);
            if (text !== manifestText(m) || text.includes('"__proto__":') || Object.keys(m).sort().join() !== 'entries,ext,format,generator,requires,schema') refuse('The manifest is not as Plumbline writes it.');
            Object.assign(file, { schema: m.schema, requires: m.requires, generator: m.generator, ext: m.ext });
            for (const entry of m.entries) {
                const { path, role, sha256 } = entry, own = Object.hasOwn(OWN, role) ? OWN[role] : Object.values(OWN).find((e) => e.path === path);
                if (!PATH.test(path) || expected.has(path) || /^(mimetype|content|display|assets)(\/|$)/.test(path) || !HEX.test(sha256)) refuse('The manifest lists an entry that is not allowed.');
                if (typeof role !== 'string' || (own ? inline(entry) !== inline({ ...own, sha256 }) : Object.hasOwn(handlers, role))) refuse('The manifest lists an entry in a wrong way.');
                expected.set(path, entry);
            }
            if (!expected.has('document')) refuse('The manifest lists no document record.');
        },
        document: async (bytes) => {
            const form = decode(bytes, limits.values), document = unpack(form, left);
            assets = new Set(form[0]);
            for (const d of Object.values(document.definitions)) {
                const path = `content/${d.version}`, before = expected.get(path);
                if (typeof d.version !== 'string' || !PATH.test(path) || !HEX.test(d.sha256) || (before && before.sha256 !== d.sha256)) refuse('A definition does not name its content.');
                expected.set(path, { role: 'content', label: d.version, sha256: d.sha256 }); expected.set(`display/${d.version}`, { role: 'display', label: d.version });
                hashes.add(d.sha256); delete d.sha256;
            }
            for (const text of assets) if (HEX.test(text) && !hashes.has(text)) expectedAssets.add(text); // who knows the record knows whether these are assets
            file.document = document;
            on.document?.(document);
        },
        content: async (bytes, { label }) => { file.contents[label] = unpack(decode(bytes, limits.values), left); if (on.content) give(label); },
        display: async (bytes, { label }) => {
            let part;
            try { const [hash, release, rule, lists, ...more] = decode(bytes, limits.values); if (more.length || toHex(hash) !== expected.get(`content/${label}`).sha256 || rule !== RULE || release !== (kernel ?? release)) refuse('It belongs to another content, kernel or rule.'); part = lists; } catch (e) { file.notices.push(`display/${label} was dropped: ${e.message}`); }
            if (part) file.displays[label] = part;
            held.set(label, true); if (on.content) give(label);
        },
        thumbnail: async (bytes) => { file.thumbnail = bytes; },
        asset: async (bytes, { sha256: name }) => { file.assets[name] = bytes; },
    };
    const fail = (e) => { throw e instanceof FormError ? e : new FormError(`The file cannot be read: ${e.message}`); };
    const give = (label) => { if (file.contents[label] && held.has(label)) { held.delete(label); on.content(label, file.contents[label], file.displays[label]); } };
    const expect = ({ path }) => expected.get(path) ?? (path.startsWith('assets/') && assets.has(path.slice(7)) ? { role: 'asset', sha256: path.slice(7) } : null);
    async function use(entry, what) {
        const bytes = await bytesOf(entry);
        if (what.sha256 && toHex(await sha256(bytes)) !== what.sha256) refuse(`${entry.path} does not have the hash that the file names.`);
        if (Object.hasOwn(handlers, what.role)) await handlers[what.role](bytes, what);
        else { const { sha256: _, ...rest } = what; file.others.push({ ...rest, data: bytes }); }
        entry.used = true;
        if (what.role === 'manifest' || what.role === 'document') { const now = waiting; waiting = []; now.forEach(start); }
    }
    function start(entry) {
        const what = expect(entry);
        if (!what) { waiting.push(entry); return; }
        const job = use(entry, what).catch((e) => { failed ??= e; }).finally(() => running.delete(job));
        running.add(job);
    }
    for await (const part of partsOf(source)) {
        cutter.add(part);
        for (let entry = cutter.next(); entry && !failed; entry = cutter.next()) {
            if (cutter.entries.length === 1) { if (entry.path !== 'mimetype' || entry.method || !equal(entry.packed, utf8.encode(MEDIA_TYPE)) || crc32(entry.packed) !== entry.crc) refuse('The file is no Plumbline document.'); continue; }
            start(entry);
            while (running.size >= AT_ONCE) await Promise.race(running);
        }
        if (failed) fail(failed);
    }
    cutter.end();
    while (running.size) await Promise.all(running);
    if (failed) fail(failed);
    if (waiting.length) refuse(`Nothing in the file names ${waiting[0].path}.`);
    for (const [path, { role }] of expected) if (role !== 'display' && !cutter.paths.has(path)) refuse(`${path} is missing.`);
    for (const name of expectedAssets) if (!file.assets[name]) file.notices.push(`assets/${name} is missing.`);
    if (on.content) for (const label in file.contents) if (!cutter.paths.has(`display/${label}`)) on.content(label, file.contents[label]);
    return file;
}
async function* partsOf(source) {
    if (source instanceof Uint8Array) { yield source; return; }
    if (typeof source.arrayBuffer === 'function') { yield new Uint8Array(await source.arrayBuffer()); return; }
    const reader = source.getReader();
    try { for (;;) { const { done, value } = await reader.read(); if (done) return; yield value; } } finally { reader.cancel().catch(() => {}); }
}
