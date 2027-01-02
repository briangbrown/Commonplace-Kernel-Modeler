// What does it cost to refuse a second spelling: by the rules in the reader, or by writing the records again and comparing? Also the
// same tables in JSON in place of CBOR. Each run is a new process: its first pass over all entries, and the median of ten more.
// Run: PLUMBLINE=.. MODELS=.. node rules.mjs [model] [runs]
import { spawnSync } from 'node:child_process';
import { decode, encode } from './cbor.mjs';
import { load } from './models.mjs';
import { differs } from './page.mjs';
import { pack, unpack } from './tables.mjs';
import { inline } from './text.mjs';

const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
/** The reader of cbor.mjs without its checks. */
function looseDecode(b) {
    const view = new DataView(b.buffer, b.byteOffset, b.length), texts = new TextDecoder();
    let at = 0;
    const argument = (i) => { if (i < 24) return i; const from = at; at += 1 << (i - 24); return i === 24 ? b[from] : i === 25 ? view.getUint16(from) : i === 26 ? view.getUint32(from) : view.getUint32(from) * 0x100000000 + view.getUint32(from + 4); };
    const text = (n) => { const from = at; at += n; if (n > 31) return texts.decode(b.subarray(from, at)); let s = ''; for (let i = from; i < at; i++) { if (b[i] > 127) return texts.decode(b.subarray(from, at)); s += String.fromCharCode(b[i]); } return s; };
    const half = (h) => { const e = (h >> 10) & 31, f = h & 1023; return (h & 0x8000 ? -1 : 1) * (e ? (1024 + f) * 2 ** (e - 25) : f * 2 ** -24); };
    const any = () => {
        const first = b[at++], info = first & 31;
        switch (first >> 5) {
            case 0: return argument(info);
            case 1: return -1 - argument(info);
            case 2: { const n = argument(info); at += n; return b.slice(at - n, at); }
            case 3: return text(argument(info));
            case 4: { const out = new Array(argument(info)); for (let i = 0; i < out.length; i++) { const x = b[at]; if (x < 24) { out[i] = x; at++; } else out[i] = any(); } return out; }
            case 5: { const out = {}; for (let n = argument(info); n > 0; n--) { const name = text(argument(b[at++] & 31)); out[name] = any(); } return out; }
        }
        if (info < 23) return info === 22 ? null : info === 21;
        const from = at; at += 1 << (info - 24);
        return info === 27 ? view.getFloat64(from) : info === 26 ? view.getFloat32(from) : half(view.getUint16(from));
    };
    return any();
}
/** The reader of tables.mjs without its checks. */
function looseUnpack([heads, places, counts, column]) {
    const last = new Array(heads.length).fill(0), texts = new Array(places.length);
    for (let i = 0, h = 0; i < texts.length; i++) { h += places[i]; texts[i] = counts[i] === null ? heads[h] : heads[h] + (last[h] += counts[i]).toString(36); }
    const total = (list) => { let n = 0; for (const x of list) n += x; return n; };
    const rows = ([kind, a, b, c], n) => {
        if (kind === 'v') return a;
        if (kind === 't') { const out = new Array(n); for (let i = 0, p = 0; i < n; i++) out[i] = texts[p += a[i]]; return out; }
        if (kind === 'w') { const items = rows(b, a * n), out = new Array(n); for (let r = 0; r < n; r++) { const list = out[r] = new Array(a); for (let i = 0, at = r; i < a; i++, at += n) list[i] = items[at]; } return out; }
        if (kind === 'l') { const items = rows(b, total(a)); let at = 0; return a.map((x) => items.slice(at, at += x)); }
        if (kind === 'm') { const n2 = total(a), names = rows(b, n2), items = rows(c, n2); let at = 0; return a.map((x) => { const out = {}; for (const end = at + x; at < end; at++) out[names[at]] = items[at]; return out; }); }
        const out = new Array(n); for (let r = 0; r < n; r++) out[r] = {};
        for (const name in a) {
            if (a[name][0] !== 'g') { const values = rows(a[name], n); for (let r = 0; r < n; r++) out[r][name] = values[r]; continue; }
            const [, bits, inner] = a[name], has = []; for (let r = 0; r < n; r++) if (bits[r >> 3] & (1 << (r & 7))) has.push(r);
            const values = rows(inner, has.length); for (let i = 0; i < has.length; i++) out[has[i]][name] = values[i];
        }
        return out;
    };
    return rows(column, 1)[0];
}
const same = (a, b) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
/** Bytes stand in JSON as lists of numbers here, which costs more letters but no step of its own. */
const plain = (v) => (v instanceof Uint8Array ? [...v] : Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([name, x]) => [name, plain(x)])) : v);

const [model = 'house-sessions', runs = 7, which] = process.argv.slice(2);
const ways = {
    'CBOR, without rules': (e) => looseUnpack(looseDecode(e.cbor)),
    'CBOR, with the rules (the form)': (e) => unpack(decode(e.cbor)),
    'CBOR, written again and compared': (e) => { const record = looseUnpack(looseDecode(e.cbor)); if (!same(encode(pack(record)), e.cbor)) throw Error('another spelling'); return record; },
    'JSON, without rules': (e) => looseUnpack(JSON.parse(e.json)),
    'JSON, written again and compared': (e) => { const record = looseUnpack(JSON.parse(e.json)); if (inline(plain(pack(record))) !== e.json) throw Error('another spelling'); return record; },
};
if (which) {
    const { document, contents } = load(model), entries = [document, ...Object.values(contents)].map((record) => { const form = pack(record); return { cbor: encode(form), json: inline(plain(form)) }; }), way = ways[which], times = [];
    if (differs(way(entries[0]), document)) throw Error('read wrongly');
    for (let i = 0; i < 11; i++) { const t = performance.now(); for (const e of entries) way(e); times.push(performance.now() - t); }
    console.log(JSON.stringify([times[0], median(times.slice(1))]));
} else {
    const all = {};
    for (let i = 0; i < +runs; i++) for (const way in ways) (all[way] ??= []).push(JSON.parse(spawnSync(process.execPath, [import.meta.filename, model, 1, way], { encoding: 'utf8' }).stdout));
    console.log(`${model}, ms in Node for all records, median of ${runs} processes: first pass, later passes`);
    for (const way in all) console.log(`${way}: ${median(all[way].map(([x]) => x)).toFixed(0)}, ${median(all[way].map(([, x]) => x)).toFixed(0)}`);
}
