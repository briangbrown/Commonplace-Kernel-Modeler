// The text twin: one JSON text with the same records as the archive, for people, agents and comparing. Names are sorted, a record
// stands on one line, -0 stays, and bytes are base64. Derived entries are left out. It reads back to the same records and hashes.
import { FormError } from './cbor.mjs';

const refuse = (why) => { throw new FormError(why); };
const isList = Array.isArray, isHolder = (v) => v !== null && typeof v === 'object';
const namesOf = (map) => Object.keys(map).filter((name) => map[name] !== undefined).sort();
/** A value on one line. */
export function inline(v) {
    if (isList(v)) return `[${v.map(inline).join(',')}]`;
    if (isHolder(v)) return `{${namesOf(v).map((name) => `${JSON.stringify(name)}:${inline(v[name])}`).join(',')}}`;
    return Object.is(v, -0) ? '-0' : JSON.stringify(v); // which would write -0 as 0
}
/** A list or map with each item on a line of its own, as `write` gives it. */
export function lines(v, write = inline) {
    if (!isHolder(v) || !Object.keys(v).length) return inline(v);
    return isList(v) ? `[\n${v.map((x) => write(x)).join(',\n')}\n]` : `{\n${namesOf(v).map((name) => `${JSON.stringify(name)}:${write(v[name], name)}`).join(',\n')}\n}`;
}
export const toBase64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };
const fromBase64 = (text) => { try { return Uint8Array.from(atob(text), (c) => c.charCodeAt(0)); } catch { return refuse('The data of an asset is not base64.'); } };

const FORMAT = 'plumbline-text';
/** The text of what `read` gives, or of what `write` takes. */
export function toText({ schema, requires, generator, ext = {}, document, contents, assets = {}, others = [] }) {
    const own = others.filter((o) => !o.derived).map(({ data, ...entry }) => ({ ...entry, data: toBase64(data) }));
    const parts = {
        format: inline(FORMAT), schema: inline(schema), requires: inline(requires), generator: inline(generator), ext: inline(ext),
        document: lines(document, (v) => lines(v)),
        contents: lines(contents, (content) => lines(content, (v, name) => lines(v, name === 'mesh' ? (table) => lines(table) : inline))),
        others: lines(own), assets: lines(assets, (bytes) => `"${toBase64(bytes)}"`),
    };
    return `{\n${Object.entries(parts).map(([name, text]) => `"${name}":${text}`).join(',\n')}\n}\n`;
}
/** The records of a text, as `write` takes them. Spaces and the order of names are free, because people edit it. */
export function fromText(text) {
    let all;
    try { all = JSON.parse(text); } catch (e) { refuse(`The text is not JSON: ${e.message}`); }
    if (!isHolder(all) || all.format !== FORMAT) refuse('The text is no Plumbline document.');
    let names = 0; // JSON.parse keeps the last of two equal names without a word
    for (const [, colon] of text.matchAll(/"(?:[^"\\]|\\.)*"\s*(:?)/g)) if (colon) names++;
    const count = (v) => (isList(v) ? v.reduce((n, x) => n + count(x), 0) : isHolder(v) ? Object.values(v).reduce((n, x) => n + 1 + count(x), 0) : 0);
    if (names !== count(all)) refuse('A name stands twice in one record.');
    const { format, assets = {}, others = [], ...rest } = all;
    return { ...rest, assets: Object.fromEntries(Object.entries(assets).map(([name, data]) => [name, fromBase64(data)])), others: others.map((o) => ({ ...o, data: fromBase64(o.data) })) };
}
