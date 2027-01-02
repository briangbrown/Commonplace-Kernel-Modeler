// How large is each model: in today's design, in the new form and its parts, with tables in JSON in place of CBOR, and as text?
// Run: PLUMBLINE=.. MODELS=.. node sizes.mjs [saved|<model> ...]
import { gzipSync } from 'node:zlib';
import { deflate, read, write } from './archive.mjs';
import { encode } from './cbor.mjs';
import { STAMPS, displaysOf, fileOf } from './files.mjs';
import { load, saved } from './models.mjs';
import { pack } from './tables.mjs';
import { inline, toBase64, toText } from './text.mjs';
import { todaysFile } from './today.mjs';

const utf8 = (text) => new TextEncoder().encode(text), sum = (list) => list.reduce((a, b) => a + b, 0), lengthOf = (parts) => sum(parts.map((p) => p.length));
const asJson = (v) => (v instanceof Uint8Array ? toBase64(v) : Array.isArray(v) ? v.map(asJson) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([name, x]) => [name, asJson(x)])) : v);
async function sizesOf(model, file) {
    const { entries, parts } = await write(file), packed = (test) => sum(entries.filter((e) => test(e.path)).map((e) => e.packed.length)), plain = (test) => sum(entries.filter((e) => test(e.path)).map((e) => e.size)), starts = (head) => (path) => path.startsWith(head);
    const records = [model.document, ...Object.values(model.contents)], forms = records.map(pack), json = [], jsonPlain = [], own = [];
    for (const form of forms) { const text = utf8(inline(asJson(form))); jsonPlain.push(text.length); json.push((await deflate(text)).length); own.push((await deflate(encode(form))).length); }
    const today = await todaysFile(model), text = utf8(toText(file)), rest = (e) => !/^(document$|content|display|assets|thumbnail)/.test(e);
    return {
        faces: sum(Object.values(model.contents).map((c) => c.mesh.faces.length)), today: today.bytes, 'today, records before packing': today.plain,
        'new, without display parts': lengthOf((await write({ ...file, displays: {} })).parts), 'new, whole file': lengthOf(parts),
        document: packed((p) => p === 'document'), contents: packed(starts('content/')), 'display parts': packed(starts('display/')), 'assets, thumbnail': packed((p) => /^(assets|thumb)/.test(p)), 'headers, manifest, directory': lengthOf(parts) - packed((p) => !rest(p)), 'records before packing': plain((p) => p === 'document' || p.startsWith('content/')), 'display parts before packing': plain(starts('display/')),
        'records, packed': sum(own), 'records as tables in JSON, packed': sum(json), 'records as tables in JSON': sum(jsonPlain), text: text.length, 'text, gzip': gzipSync(text).length,
    };
}
const ready = async (name) => [load(name), await read(await fileOf(name))];
const names = process.argv.length > 2 ? process.argv.slice(2) : ['saved', 'shapes', 'mixed', 'house', 'house-sessions', 'building', 'building-sessions'], rows = {};
for (const name of names) {
    if (name !== 'saved') { rows[name] = await sizesOf(...(await ready(name))); continue; }
    const all = [];
    for (const model of await saved()) { const { parts } = await write({ ...model, ...STAMPS, displays: await displaysOf(model) }); all.push(await sizesOf(model, await read(new Uint8Array(Buffer.concat(parts))))); }
    rows[`saved (${all.length})`] = Object.fromEntries(Object.keys(all[0]).map((what) => [what, sum(all.map((one) => one[what]))]));
}
console.log(`| Bytes | ${Object.keys(rows).join(' | ')} |\n| --- |${' ---: |'.repeat(Object.keys(rows).length)}`);
for (const what of Object.keys(Object.values(rows)[0])) console.log(`| ${what} | ${Object.values(rows).map((row) => row[what].toLocaleString('en-US')).join(' | ')} |`);
