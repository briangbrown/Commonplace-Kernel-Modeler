// What does the reader refuse? Files that are cut, changed byte by byte, put together wrongly, or spelled in a second way. Nothing may
// be read as something else, fail without a FormError, or hang.
// Run: PLUMBLINE=.. MODELS=.. [CASES=<number of random changes>] node refuse.mjs [files|forms|drawings]
// The cases in which a few bytes ask for much memory are kept back.
import { createHash } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';
import { entryOf, read, write, zip } from './archive.mjs';
import { FormError, decode, encode } from './cbor.mjs';
import { unpackDisplay } from './display.mjs';
import { STAMPS, displaysOf, fileOf } from './files.mjs';
import { load } from './models.mjs';
import { pack, unpack } from './tables.mjs';
import { toText } from './text.mjs';

const random = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const bytesOf = (parts) => new Uint8Array(Buffer.concat(parts.map((p) => (Array.isArray(p) ? Uint8Array.from(p) : p)))), utf8 = (text) => new TextEncoder().encode(text);
let bad = 0, slowest = 0;
const say = (good, ...words) => { if (!good) bad++; console.log(good ? 'good' : 'BAD ', ...words); };
/** What a file says: everything that `read` gives, as one text. */
const meaning = (file) => `${toText(file)}${file.thumbnail ? sha256(file.thumbnail) : ''}${JSON.stringify(Object.entries(file.displays).map(([label, part]) => [label, sha256(encode(part))]))}${JSON.stringify(file.others.map(({ data, ...o }) => [o, sha256(data)]))}${file.notices}`;
/** 'refused', or what the file says; anything but a FormError counts as a failure of the reader. */
async function outcome(bytes, options) {
    const began = performance.now();
    try { return meaning(await read(bytes, options)); } catch (e) { if (!(e instanceof FormError)) { say(false, 'not a FormError:', e.stack); } return 'refused'; } finally { slowest = Math.max(slowest, performance.now() - began); }
}
/** A file of some 3 KB with one of everything: a root and a small part, an instance, an asset, a picture, an entry of a later release. */
async function smallModel() {
    const mixed = load('mixed'), [label] = Object.keys(mixed.contents).sort((a, b) => JSON.stringify(mixed.contents[a]).length - JSON.stringify(mixed.contents[b]).length);
    const asset = utf8('a picture, said to be'), name = sha256(asset), contents = { [label]: mixed.contents[label] };
    const document = { id: 'aaaaaaaaaaaaaaaaaaaa', name: 'Small', settings: { 'units.length': 'mm' }, root: 'aaaaaaaaaaaa-0', definitions: { 'aaaaaaaaaaaa-0': { id: 'aaaaaaaaaaaa-0', kind: 'root', version: label, attributes: { logo: name } } }, instances: {}, objects: {}, version: { id: 'aaaaaaaaaaaa-1', parents: [] } };
    return { ...STAMPS, document, contents, displays: await displaysOf({ contents }), assets: { [name]: asset }, thumbnail: utf8('no picture either, but the reader does not look'), others: [{ path: 'later/thing', role: 'acme:thing', data: utf8('[1,2,3]') }], ext: { acme: 1 } };
}
/** Takes a file apart into { path: bytes }, lets `alter` change that, and puts it together with hashes that fit again. */
async function altered(model, alter, { keepHashes = false, stored = [], arrange = (entries) => entries } = {}) {
    const { entries } = await write(model), parts = new Map();
    for (const e of entries) parts.set(e.path, e.method ? new Uint8Array(inflateRawSync(e.packed)) : e.packed);
    const before = new Map(parts), again = (await alter(parts)) ?? parts;
    if (!keepHashes) {
        const change = (path, edit) => { const was = parts.get(path); if (was && was === before.get(path)) parts.set(path, edit(was)); };
        change('document', (b) => { const d = unpack(decode(b)); for (const one of Object.values(d.definitions)) { const content = parts.get(`content/${one.version}`); if (content) one.sha256 = sha256(content); } return encode(pack(d)); });
        change('manifest.json', (b) => { let text = new TextDecoder().decode(b); for (const [path, bytes] of parts) if (before.has(path)) text = text.replaceAll(sha256(before.get(path)), sha256(bytes)); return utf8(text); });
    }
    const list = [];
    for (const [path, bytes] of again) list.push(await entryOf(path, bytes, path !== 'mimetype' && path !== 'thumbnail.png' && !stored.includes(path)));
    return bytesOf(zip(arrange(list)));
}

const parts = {
    async files() {
        const model = await smallModel(), good = bytesOf((await write(model)).parts), says = await outcome(good), count = { cut: 0, changed: 0, harmless: 0, moved: 0 };
        say(says !== 'refused' && says === (await outcome(good)), 'a small file of', good.length, 'bytes is read');
        for (let n = 0; n < good.length; n++) { if ((await outcome(good.slice(0, n))) !== 'refused') say(false, 'cut after', n, 'bytes, and read'); count.cut++; }
        for (let i = 0; i < good.length; i++) for (const change of [(x) => x ^ 1, (x) => x ^ 128, (x) => x ^ 255, (x) => (x + 1) & 255, () => 0]) {
            const b = good.slice(); b[i] = change(b[i]);
            if (b[i] === good[i]) continue;
            const got = await outcome(b); count.changed++;
            if (got === says) count.harmless++; else if (got !== 'refused') say(false, 'byte', i, 'changed, and read as something else');
        }
        for (let i = 0; i <= good.length; i++) for (const b of [[...good.slice(0, i), 0, ...good.slice(i)], [...good.slice(0, i), ...good.slice(i + 1)], [...good.slice(0, i), good[i] ?? 80, ...good.slice(i)]]) {
            if (b.length === good.length) continue;
            const got = await outcome(new Uint8Array(b)); count.moved++;
            if (got !== 'refused') say(false, 'a byte more or less at', i, 'and read', got === says ? 'the same' : 'as something else');
        }
        say(true, `cut at ${count.cut} places: all refused`);
        say(true, `${count.changed} bytes changed: ${count.changed - count.harmless} refused, ${count.harmless} without effect (unused bits at the end of a deflate stream), none read as something else`);
        say(true, `${count.moved} bytes put in, taken out or doubled: all refused`);
        // one for each rule of the archive, the manifest and the links between entries
        const label = Object.keys(model.contents)[0], content = `content/${label}`, display = `display/${label}`, asset = `assets/${Object.keys(model.assets)[0]}`, head = (b, path) => { const at = Buffer.from(b).indexOf(path) - 30; return [new DataView(b.buffer, b.byteOffset), at, Buffer.from(b).lastIndexOf(path) - 46]; };
        const json = (edit) => (p) => { const m = JSON.parse(new TextDecoder().decode(p.get('manifest.json'))); const text = edit(m) ?? m; p.set('manifest.json', utf8(typeof text === 'string' ? text : lines(text))); };
        const { lines: byLine } = await import('./text.mjs'), lines = (m) => `${byLine(m, (v) => byLine(v))}\n`;
        const doc = (edit) => (p) => { const d = unpack(decode(p.get('document'))); edit(d); p.set('document', encode(pack(d))); const m = JSON.parse(new TextDecoder().decode(p.get('manifest.json'))); m.entries[0].sha256 = sha256(p.get('document')); p.set('manifest.json', utf8(lines(m))); };
        const whole = (edit) => async () => { const b = good.slice(); return edit(b) ?? b; };
        const names = ['../x', '/x', 'x/', 'a//b', 'a/./b', 'a/../b', 'a\\b', 'C:x', '', 'é', 'a b', '__proto__', 'a/__proto__', 'x'.repeat(201), 'content/x', 'assets/x', 'display/x'];
        const cases = {
            'an entry twice': () => altered(model, () => {}, { arrange: (l) => [...l.slice(0, 5), l[4], ...l.slice(5)] }),
            'an entry that nothing names': () => altered(model, (p) => { p.set('more', utf8('x')); }),
            'an asset that nothing names': () => altered(model, (p) => { p.set(`assets/${'0'.repeat(64)}`, utf8('x')); }),
            'a content that nothing names': () => altered(model, (p) => { p.set('content/other', p.get(content)); }),
            ...Object.fromEntries(['document', content, 'later/thing', 'thumbnail.png', 'manifest.json', 'mimetype'].map((path) => [`without ${path.split('/')[0]}`, () => altered(model, (p) => { p.delete(path); }, { keepHashes: true })])),
            ...Object.fromEntries(['document', content, asset, 'later/thing', 'thumbnail.png'].map((path) => [`another ${path.split('/')[0]} than its hash`, () => altered(model, (p) => { const b = p.get(path).slice(); b[b.length - 1] ^= 1; p.set(path, b); }, { keepHashes: true })])),
            ...Object.fromEntries(names.map((name) => [`an entry named "${name.slice(0, 20)}"`, () => altered(model, (p) => { json((m) => { m.entries.at(-1).path = name; })(p); p.set(name, p.get('later/thing')); p.delete('later/thing'); })])),
            'mimetype is not first': () => altered(model, () => {}, { arrange: ([a, b, ...l]) => [b, a, ...l] }),
            'mimetype with other text': () => altered(model, (p) => { p.set('mimetype', utf8('application/vnd.plumbline+zap')); }),
            'a byte before': whole((b) => bytesOf([new Uint8Array(1), b])), 'a byte after': whole((b) => bytesOf([b, new Uint8Array(1)])), 'the file twice': whole((b) => bytesOf([b, b])),
            'another name in the directory': whole((b) => { const [, , at] = head(b, content); b[at + 46] ^= 1; }), 'another size in the directory': whole((b) => { const [v, , at] = head(b, content); v.setUint32(at + 24, 1, true); }),
            'another offset in the directory': whole((b) => { const [v, , at] = head(b, content); v.setUint32(at + 42, 0, true); }), 'another CRC in the directory': whole((b) => { const [v, , at] = head(b, content); v.setUint32(at + 16, 1, true); }),
            'sizes after the data (flag 8)': whole((b) => { const [v, at] = head(b, content); v.setUint16(at + 6, 0x0808, true); }), 'encrypted (flag 1)': whole((b) => { const [v, at] = head(b, content); v.setUint16(at + 6, 0x0801, true); }),
            'another date': whole((b) => { const [v, at] = head(b, content); v.setUint16(at + 12, 0x5a21, true); }), 'a method that nobody knows': whole((b) => { const [v, at] = head(b, content); v.setUint16(at + 8, 93, true); }),
            'a comment': whole((b) => { new DataView(b.buffer).setUint16(b.length - 2, 1, true); return bytesOf([b, new Uint8Array(1)]); }),
            'a larger size than the data': whole((b) => { const [v, at, central] = head(b, content); for (const p of [at + 22, central + 24]) v.setUint32(p, v.getUint32(p, true) + 1, true); }),
            'a smaller size than the data': whole((b) => { const [v, at, central] = head(b, content); for (const p of [at + 22, central + 24]) v.setUint32(p, v.getUint32(p, true) - 1, true); }),
            'bytes behind the packed data': async () => { const { entries } = await write(model), e = entries.find((x) => x.path === content); return bytesOf(zip(entries.map((x) => (x === e ? { ...e, packed: bytesOf([e.packed, new Uint8Array(2)]) } : x)))); },
            'packed data that does not end': async () => { const { entries } = await write(model), e = entries.find((x) => x.path === content); return bytesOf(zip(entries.map((x) => (x === e ? { ...e, packed: e.packed.slice(0, -1) } : x)))); },
            'packed, though it grew': async () => { const { entries } = await write(model); return bytesOf(zip(entries.map((x) => (x.path === asset ? { ...x, method: 8, packed: bytesOf([new Uint8Array([1, x.size, 0, ~x.size, 255]), x.packed]) } : x)))); },
            'a manifest with spaces': () => altered(model, json((m) => JSON.stringify(m, null, 1)), { keepHashes: true }), 'a manifest in another order': () => altered(model, json((m) => lines(m).replace('"format":"plumbline",\n', '').replace(/\n}\n$/, ',\n"format":"plumbline"\n}\n')), { keepHashes: true }),
            'a name twice in the manifest': () => altered(model, json((m) => lines(m).replace('"format":"plumbline"', '"format":"plumbline",\n"format":"plumbline"')), { keepHashes: true }), 'a member of the manifest that nobody knows': () => altered(model, json((m) => { m.more = 1; }), { keepHashes: true }),
            'an entry twice in the manifest': () => altered(model, json((m) => { m.entries.push(m.entries.at(-1)); }), { keepHashes: true }), 'an entry of the format with more members': () => altered(model, json((m) => { m.entries[0].more = 1; }), { keepHashes: true }),
            'the document record as another role': () => altered(model, json((m) => { m.entries[0].role = 'acme:document'; }), { keepHashes: true }), 'another entry as the document record': () => altered(model, json((m) => { m.entries.at(-1).role = 'document'; }), { keepHashes: true }),
            'a display part in the manifest': () => altered(model, json((m) => { m.entries.push({ path: display, role: 'display', sha256: '0'.repeat(64) }); }), { keepHashes: true }),
            'a reader of schema 3 is needed': () => altered(model, json((m) => { m.requires.read = 3; }), { keepHashes: true }), 'another format': () => altered(model, json((m) => { m.format = 'plumb'; }), { keepHashes: true }),
            'a manifest that is no map': () => altered(model, json(() => '[]'), { keepHashes: true }), 'a manifest that is no JSON': () => altered(model, json(() => '{'), { keepHashes: true }),
            'a definition without a hash': () => altered(model, doc((d) => { delete Object.values(d.definitions)[0].sha256; }), { keepHashes: true }), 'a definition without a version': () => altered(model, doc((d) => { delete Object.values(d.definitions)[0].version; }), { keepHashes: true }),
            'one label with two hashes': () => altered(model, doc((d) => { d.definitions.b = { ...Object.values(d.definitions)[0], id: 'b', sha256: '0'.repeat(64) }; }), { keepHashes: true }), 'a label that is no name': () => altered(model, doc((d) => { Object.values(d.definitions)[0].version = '../x'; }), { keepHashes: true }),
            'a document record without definitions': () => altered(model, doc((d) => { delete d.definitions; }), { keepHashes: true }),
        };
        let refused = 0;
        for (const [what, make] of Object.entries(cases)) if ((await outcome(await make())) === 'refused') refused++; else say(false, what, 'was read');
        say(refused === Object.keys(cases).length, `${refused} of ${Object.keys(cases).length} files refused that break one rule each: ${Object.keys(cases).join('; ')}`);
        // display parts are dropped, and the file is good
        const kept = (await read(good)).displays[label], drops = {
            'a display part of another content': (d) => { d[0] = new Uint8Array(32); }, 'of another kernel': (d) => { d[1] = '9.9.9'; }, 'of another rule': (d) => { d[2] = 99; }, 'with more members': (d) => { d.push(1); }, 'that is no list': () => 5,
        };
        let dropped = 0;
        for (const [what, edit] of Object.entries(drops)) { const file = await read(await altered(model, (p) => { const d = decode(p.get(display)); p.set(display, encode(edit(d) ?? d)); }), { kernel: '0.2.2' }); if (!file.displays[label] && file.notices.length === 1) dropped++; else say(false, what, 'was not dropped'); }
        say(dropped === 5 && kept, `${dropped} of 5 display parts dropped with a notice, and the file read: ${Object.keys(drops).join('; ')}`);
        const without = await read(await altered(model, (p) => { p.delete(asset); }, { keepHashes: true }));
        say(without.notices.length === 1, 'a missing asset gives a notice, because only who knows the record can tell it from another text');
        // any order after the first is good
        const mixedUp = await altered(model, () => {}, { arrange: ([first, ...l]) => [first, ...l.reverse()] });
        say((await outcome(mixedUp)) === says, 'the entries in reverse order are read as the same');
        say(slowest < 2000, `the slowest case took ${slowest.toFixed(0)} ms`);
    },

    /** Entries alone, so that no hash stands before the rules of CBOR and of the tables. */
    async forms() {
        const mixed = load('mixed'), records = [mixed.document, ...Object.values(mixed.contents)].sort((a, b) => JSON.stringify(a).length - JSON.stringify(b).length), r = random(7), count = { refused: 0, other: 0, same: 0 };
        const limits = () => ({ values: 1e6, letters: 1e7 });
        /** Either refused, or the one spelling of what it says. */
        const test = (bytes, what) => {
            const began = performance.now();
            let record;
            try { record = unpack(decode(bytes, 1e6), limits()); } catch (e) { if (!(e instanceof FormError)) say(false, what, 'not a FormError:', e.stack.slice(0, 400)); count.refused++; return true; } finally { slowest = Math.max(slowest, performance.now() - began); }
            if (Buffer.compare(encode(pack(record)), bytes)) { say(false, what, 'has a second spelling'); return false; }
            count.other++;
            return false;
        };
        const small = encode(pack(records[0]));
        for (let i = 0; i < small.length; i++) for (let x = 1; x < 256; x++) { const b = small.slice(); b[i] ^= x; test(b, `byte ${i}`); }
        say(true, `an entry of ${small.length} bytes, every byte to every other value: ${count.refused} refused, ${count.other} are the one spelling of another record`);
        for (let n = 0; n < small.length; n++) if (!test(small.slice(0, n), 'cut')) say(false, 'cut after', n);
        count.refused = count.other = 0;
        // changes of the form itself, in many places at once
        const nodes = (v, out = [], up = null, at = null) => { if (up) out.push([up, at]); if (v && typeof v === 'object' && !(v instanceof Uint8Array)) for (const k of Object.keys(v)) nodes(v[k], out, v, Array.isArray(v) ? +k : k); return out; };
        const any = (list) => list[Math.floor(r() * list.length)], copy = (v) => (v instanceof Uint8Array ? v.slice() : Array.isArray(v) ? v.map(copy) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copy(x)])) : v);
        const values = [0, 1, -1, 2, 3, 0.5, -0, null, true, false, '', 'a', 'a_1', 'a_', [], {}, [[]], [{}], { a: 1 }, 4294967296, 1e300, new Uint8Array(1), new Uint8Array([255]), ['v', []], ['v', [1]], ['t', [0]], ['s', {}], ['w', 1, ['v', [1]]], ['l', [1], ['v', [1]]], ['g', new Uint8Array([1]), ['v', [1]]], 'v', 't', 's', 'w', 'l', 'm', 'g'];
        const changes = [
            ([up, at]) => { up[at] = copy(any(values)); },
            ([up, at]) => { if (typeof up[at] === 'number') up[at] += any([1, -1, 2, -2, 64, 0.5]); },
            ([up, at]) => { if (Array.isArray(up)) up.splice(at, 1); else delete up[at]; },
            ([up, at]) => { if (Array.isArray(up)) up.splice(at, 0, copy(up[at])); else up[`${at}x`] = copy(up[at]); },
            ([up, at]) => { if (Array.isArray(up) && at + 1 < up.length) [up[at], up[at + 1]] = [up[at + 1], up[at]]; },
            ([up, at], all) => { const [from, k] = any(all); up[at] = copy(from[k]); },
        ];
        const CASES = +process.env.CASES || 300000;
        const forms = records.map(pack);
        for (let i = 0; i < CASES; i++) {
            const form = copy(forms[i % 5 ? 0 : i % forms.length]), all = nodes(form);
            for (let n = 1 + Math.floor(r() * 3); n > 0; n--) any(changes)(any(all), all);
            let bytes; try { bytes = encode(form); } catch { continue; }
            test(bytes, `change ${i}`);
        }
        say(true, `${CASES} forms with one to three changes: ${count.refused} refused, ${count.other} are the one spelling of another record`);
        // one for each rule
        const text = (v) => { const b = utf8(v); return [0x60 + b.length, ...b]; }, item = (bytes) => bytes;
        const rows = (column, heads = [], places = [], counts = []) => encode([heads, places, counts, column]), one = (inner) => ['s', { a: inner }];
        const cases = {
            'a number longer than needed': item([0x84, 0x80, 0x80, 0x80, 0x82, ...text('v'), 0x81, 0x18, 0x05]), 'a float that is whole': item([0x84, 0x80, 0x80, 0x80, 0x82, ...text('v'), 0x81, 0xf9, 0x3c, 0]), 'a float of 64 bits that fits 32': item([0x84, 0x80, 0x80, 0x80, 0x82, ...text('v'), 0x81, 0xfb, 0x3f, 0xe0, 0, 0, 0, 0, 0, 0]),
            'not a number': item([0x84, 0x80, 0x80, 0x80, 0x82, ...text('v'), 0x81, 0xf9, 0x7e, 0]), 'undefined': item([0x84, 0x80, 0x80, 0x80, 0x82, ...text('v'), 0x81, 0xf7]), 'a tag': item([0x84, 0x80, 0x80, 0x80, 0x82, ...text('v'), 0x81, 0xc1, 0]),
            'a list without a length': item([0x84, 0x80, 0x80, 0x80, 0x82, ...text('v'), 0x9f, 1, 0xff]), 'bytes left over': [...rows(['v', [1]]), 0], 'a text that is not UTF-8': item([0x84, 0x81, 0x61, 0xff, 0x81, 0, 0x81, 0xf6, 0x82, ...text('t'), 0x81, 0]),
            'names of a map out of order': item([0x84, 0x80, 0x80, 0x80, 0x82, ...text('s'), 0xa2, ...text('b'), 0x82, ...text('v'), 0x81, 1, ...text('a'), 0x82, ...text('v'), 0x81, 1]), 'a name twice': item([0x84, 0x80, 0x80, 0x80, 0x82, ...text('s'), 0xa2, ...text('a'), 0x82, ...text('v'), 0x81, 1, ...text('a'), 0x82, ...text('v'), 0x81, 1]),
            '__proto__ as a name': item([0x84, 0x80, 0x80, 0x80, 0x82, ...text('s'), 0xa1, ...text('__proto__'), 0x82, ...text('v'), 0x81, 1]), '__proto__ as a name of a record': rows(['m', [1], ['t', [0]], one(['v', [1]])], ['__proto__'], [0], [null]),
            'lists too deep': item([...Array(5000).fill(0x81), 0]), 'a record too deep': rows(Array.from({ length: 33 }).reduce((c) => ['w', 1, c], ['v', [1]])), 'a value too deep': rows(['v', [Array.from({ length: 33 }).reduce((c) => [c], [])]]),
            'a text that is not used': rows(['v', [1]], ['a'], [0], [null]), 'the beginning of a text that is not used': rows(['t', [0]], ['a', 'b'], [0], [null]), 'a text twice': rows(['w', 2, ['t', [0, 1]]], ['a', 'a'], [0, 1], [null, null]), 'an id twice': rows(['w', 2, ['t', [0, 1]]], ['a_'], [0, 0], [1, 0]),
            'texts out of order': rows(['w', 2, ['t', [1, -1]]], ['a', 'b'], [0, 1], [null, null]), 'an id as another text': rows(['t', [0]], ['a_1'], [0], [null]), 'a count behind what is no beginning': rows(['t', [0]], ['ab'], [0], [1]), 'a count below 0': rows(['t', [0]], ['a_'], [0], [-1]), 'a count of eleven digits': rows(['t', [0]], ['a_'], [0], [36 ** 10]),
            'texts as values': rows(['v', ['a']]), 'records as values': rows(['v', [{ a: 1 }]]), 'lists as values': rows(['v', [[1]]]), 'numbers as texts': rows(['t', [0.5]], ['a'], [0], [null]), 'numbers among steps of texts': rows(['t', [null]], ['a'], [0], [null]),
            'lists of one length as lists of many': rows(['l', [1], ['v', [1]]]), 'empty lists as lists of one length': rows(['w', 0, ['v', []]]), 'a record of records as a record': rows(one(one(['v', [1]]))), 'records by id that are no records': rows(['m', [1], ['t', [0]], ['v', [1]]], ['a'], [0], [null]), 'empty records as records': rows(['s', {}]), 'no records by id': rows(['m', [0], ['t', []], ['v', []]]),
            'more rows than one': rows(['v', [1, 2]]), 'no row': rows(['v', []]), 'a length below 0': rows(['w', 2, ['l', [3, -1], ['v', [1, 2]]]]), 'a member that all rows have, marked': rows(one(['g', new Uint8Array([1]), ['v', [1]]])), 'a member that no row has': rows(one(['g', new Uint8Array([0]), ['v', []]])),
            'a mark for a row that is not there': rows(['w', 2, ['s', { a: ['v', [1, 1]], b: ['g', new Uint8Array([5]), ['v', [1]]] }]]), 'a mark that is too long': rows(['w', 2, ['s', { a: ['v', [1, 1]], b: ['g', new Uint8Array([1, 0]), ['v', [1]]] }]]), 'a mark outside a record': rows(['w', 2, ['g', new Uint8Array([1]), ['v', [1]]]]),
            'a kind that nobody knows': rows(['x', [1]]), 'a kind with more members': rows(['v', [1], 1]), 'a column that is no list': rows(5), 'a form with five parts': encode([[], [], [], ['v', [1]], 1]), 'bytes in a record': rows(['v', [new Uint8Array(1)]]), 'names out of order in records by id': rows(['m', [2], ['t', [0, 1]], ['s', { a: ['v', [1, 1]] }]], ['b', 'a'], [0, 1], [null, null]),
        };
        let refused = 0;
        for (const [what, bytes] of Object.entries(cases)) if (test(new Uint8Array(bytes), what)) refused++; else say(false, what, 'was read');
        say(refused === Object.keys(cases).length, `${refused} of ${Object.keys(cases).length} entries refused that break one rule each: ${Object.keys(cases).join('; ')}`);
        say(slowest < 2000, `the slowest case took ${slowest.toFixed(0)} ms`);
    },

    /** Display parts with changes: dropped, or buffers in which every place exists. */
    async drawings() {
        const r = random(11), count = { refused: 0, other: 0 }, any = (list) => list[Math.floor(r() * list.length)], tests = [];
        for (const name of ['shapes', 'mixed']) { const model = load(name), file = await read(await fileOf(name)); for (const label in file.displays) tests.push([file.displays[label], model.contents[label].mesh]); }
        const CASES = +process.env.CASES || 60000;
        for (let i = 0; i < CASES; i++) {
            const [part, mesh] = any(tests), copy = part.map((list) => list.slice());
            for (let n = 1 + Math.floor(r() * 2); n > 0; n--) {
                const which = Math.floor(r() * 19), list = Array.isArray(copy[which]) ? copy[which] : copy, at = Math.floor(r() * (list.length + 1));
                any([() => { list[at] = any([0, -1, 1, 2, 1e9, 0.5, null, 'a', 2 ** 40, NaN]); }, () => { if (typeof list[at] === 'number') list[at] += any([1, -1, 2, 1000, -1000]); }, () => list.splice(at, 1), () => list.splice(at, 0, list[at] ?? 0), () => { copy[which] = any([null, [], 5, 'a', {}]); }])();
            }
            const began = performance.now();
            try {
                const d = unpackDisplay(copy, mesh), points = d.positions.length / 3;
                if (!d.corners.every((v) => v < points) || d.starts.at(-1) !== d.corners.length || !d.faces.every((f) => f < mesh.faces.length) || !d.edges.every((e) => e < mesh.halfEdges.length) || d.pointStarts.at(-1) * 3 !== d.points.length) say(false, 'case', i, 'points outside its tables');
                count.other++;
            } catch (e) { if (!(e instanceof FormError)) say(false, 'case', i, e.stack.slice(0, 400)); count.refused++; } finally { slowest = Math.max(slowest, performance.now() - began); }
        }
        say(true, `${CASES} display parts with one or two changes: ${count.refused} dropped, ${count.other} drawn with every place inside its tables`);
        say(slowest < 2000, `the slowest case took ${slowest.toFixed(0)} ms`);
    },
};
const [what, ...rest] = process.argv.slice(2);
for (const name of what ? [what] : Object.keys(parts)) { slowest = 0; await parts[name](rest); }
process.exit(bad ? 1 : 0);
