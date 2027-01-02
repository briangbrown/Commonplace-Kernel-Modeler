// The form "columns 1": plain data as canonical bytes, and back. No dependencies, no code generation.
// Plain data is what JSON text can carry: null, booleans, finite doubles (also -0), strings, lists, objects.
//   encode(value) -> Uint8Array        equal data gives equal bytes, whatever the order of members in memory
//   decode(bytes) -> value             refuses what is not this form; every value takes a byte or more, so the bytes bound the memory
export const VERSION = 1, DEPTH = 64;
export class FormError extends Error {}
const no = (why) => { throw new FormError(why); };
const NULL = 0, FALSE = 1, TRUE = 2, NUMBER = 3, STRING = 4, LIST = 5, OBJECT = 6, ABSENT = 7, MIXED = 8, AS_IS = 9;
const PARTS = 1e7; // a round number is a whole number of 0.0000001, in meters a tenth of a micrometer
const f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer), LOW = new Uint8Array(new Uint16Array([1]).buffer)[0] ? 0 : 1, HIGH = 1 - LOW;
const kindOf = (v) => {
    switch (typeof v) {
        case 'string': return STRING;
        case 'number': return NUMBER;
        case 'undefined': return ABSENT;
        case 'boolean': return v ? TRUE : FALSE;
        case 'object': return v === null ? NULL : Array.isArray(v) ? LIST : OBJECT;
        default: return no(`A ${typeof v} is not plain data`);
    }
};
const proto = Object.prototype, own = proto.hasOwnProperty;
const toUtf8 = new TextEncoder(), fromUtf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }); // once: a browser makes them slowly

// ---- writing ----------------------------------------------------------------------------------------------------------

const zigzag = (d) => d < 0 ? -2 * d - 1 : 2 * d; // the sign in the lowest bit
class Out {
    constructor() { this.bytes = new Uint8Array(1 << 14); this.at = 0; }
    room(n) { if (this.at + n > this.bytes.length) { const b = new Uint8Array(Math.max(this.bytes.length * 2, this.at + n)); b.set(this.bytes.subarray(0, this.at)); this.bytes = b; } }
    whole(v) { this.room(8); this.put(v); }
    put(v) { // seven bits a byte, the lowest first
        const b = this.bytes;
        while (v > 127) { b[this.at++] = (v % 128) | 128; v = Math.floor(v / 128); }
        b[this.at++] = v;
    }
    wholes(list) { this.room(list.length * 8); for (let i = 0; i < list.length; i++) this.put(list[i]); }
    /** Places in a table, each as the distance from the one before, sign in the lowest bit. */
    places(list, rank) {
        this.room(list.length * 5);
        let last = 0;
        for (let i = 0; i < list.length; i++) { const p = rank[list[i]], d = p - last; last = p; this.put(zigzag(d)); }
    }
    doubles(list) { const at = this.at; this.room(list.length * 8); const view = new DataView(this.bytes.buffer); for (let i = 0; i < list.length; i++) view.setFloat64(at + i * 8, list[i], true); this.at += list.length * 8; }
    raw(b) { this.whole(b.length); this.room(b.length); this.bytes.set(b, this.at); this.at += b.length; }
}

export function encode(value) {
    const strings = new Map(), numbers = new Map(), steps = []; // steps: what to write after the tables, in order
    let minus = -1;                                             // the number of -0, which a Map does not tell from 0
    const text = (s) => { let p = strings.get(s); if (p === undefined) strings.set(s, p = strings.size); return p; };
    const number = (v) => {
        if (v === 0 && 1 / v < 0) { if (minus < 0) { minus = numbers.size; numbers.set('-0', minus); } return minus; }
        let p = numbers.get(v);
        if (p === undefined) { if (!Number.isFinite(v)) no(`${v} is not plain data`); numbers.set(v, p = numbers.size); }
        return p;
    };
    column([value], 0);
    const out = new Out();
    out.whole(VERSION);
    const rankOfString = writeStrings(out, [...strings.keys()]), rankOfNumber = writeNumbers(out, [...numbers.keys()], minus);
    for (const [kind, list] of steps) if (kind === STRING) out.places(list, rankOfString); else if (kind === NUMBER) out.places(list, rankOfNumber); else if (kind === AS_IS) out.doubles(list); else out.wholes(list);
    return out.bytes.slice(0, out.at);

    function column(list, depth, members) { // members: of objects, which may lack one
        const n = list.length, kinds = new Array(n);
        if (!n) return;
        if (depth > DEPTH) no('The data is nested too deep');
        let seen = 0;
        for (let i = 0; i < n; i++) seen |= 1 << (kinds[i] = kindOf(list[i]));
        if (!members && seen & 1 << ABSENT) no('undefined is not plain data');
        const mixed = seen & (seen - 1) || seen < 1 << NUMBER, of = (kind) => mixed ? list.filter((_, i) => kinds[i] === kind) : list;
        if (!mixed && kinds[0] === NUMBER && isNoise(list)) return steps.push([0, [AS_IS]], [AS_IS, list]);
        steps.push([0, mixed ? [MIXED] : [kinds[0]]]);
        if (mixed) steps.push([0, kinds]); // and then the values of each kind together
        if (seen & 1 << NUMBER) steps.push([NUMBER, of(NUMBER).map(number)]);
        if (seen & 1 << STRING) steps.push([STRING, of(STRING).map(text)]);
        if (seen & 1 << LIST) lists(of(LIST), depth + 1);
        if (seen & 1 << OBJECT) objects(of(OBJECT), depth + 1);
    }
    function lists(rows, depth) {
        const n = rows.length, size = rows[0].length;
        if (size && size < n && size <= 16 && rows.every((r) => r.length === size)) { // one column for each place
            steps.push([0, [size]]);
            for (let i = 0; i < size; i++) column(rows.map((r) => r[i]), depth);
        } else {
            const sizes = rows.map((r) => r.length), items = rows.flat(1); // flat leaves holes out
            if (items.length !== sizes.reduce((a, b) => a + b)) no('A list with a hole is not plain data');
            steps.push([0, [0]], [0, sizes]);
            column(items, depth);
        }
    }
    function objects(rows, depth) {
        const names = new Set(), n = rows.length;
        let last = [];
        for (const r of rows) {
            const p = Object.getPrototypeOf(r), keys = Object.keys(r);
            if (p !== proto && p !== null) no('An object of a class is not plain data');
            let i = keys.length === last.length ? 0 : -1;
            while (i >= 0 && i < keys.length) i = keys[i] === last[i] ? i + 1 : -1;
            if (i < 0) for (const k of last = keys) names.add(k);
        }
        let keys = [...names].sort();
        if (keys.length > 16) { // perhaps not records, but a table by id
            const members = rows.map((r) => Object.keys(r).filter((k) => r[k] !== undefined).sort());
            const all = members.flat(), used = new Set(all);
            if (used.size > 16 && all.length < 4 * used.size) {
                steps.push([0, [0]], [0, members.map((m) => m.length)]);
                column(all, depth);
                return column(rows.flatMap((r, i) => members[i].map((k) => r[k])), depth);
            }
        }
        const columns = keys.map((k) => k in proto ? rows.map((r) => own.call(r, k) ? r[k] : undefined) : rows.map((r) => r[k]));
        keys = keys.filter((_, i) => !columns[i].every((v) => v === undefined) || (columns[i] = null));
        if (!keys.length) return steps.push([0, [0]], [0, new Array(n).fill(0)]);
        steps.push([0, [keys.length]], [STRING, keys.map(text)]);
        for (const c of columns) if (c) column(c, depth, true);
    }
}

/** An id is a beginning and a counter: up to ten digits of base 36 at its end. */
function splitId(s) {
    let i = s.length, n = 0;
    if (i > 64) return null;
    for (let unit = 1, end = Math.max(0, i - 10); i > end; i--, unit *= 36) {
        const c = s.charCodeAt(i - 1), d = c > 96 && c < 123 ? c - 87 : c > 47 && c < 58 ? c - 48 : -1;
        if (d < 0) break;
        n += d * unit;
    }
    return i < s.length ? { head: s.slice(0, i), size: s.length - i, n } : null;
}
function writeStrings(out, list) {
    const groups = new Map(), rest = [], rank = new Uint32Array(list.length);
    for (let at = 0; at < list.length; at++) {
        const id = splitId(list[at]);
        if (!id) { rest.push(at); continue; }
        const key = String.fromCharCode(id.size) + id.head;
        let g = groups.get(key);
        if (!g) groups.set(key, g = { ...id, key, n: [], at: [] });
        g.n.push(id.n); g.at.push(at);
    }
    let place = 0;
    const ids = [];
    for (const g of groups.values()) if (g.at.length < 3) rest.push(...g.at); else ids.push(g);
    ids.sort((a, b) => a.key < b.key ? -1 : 1);
    out.whole(ids.length);
    for (const g of ids) {
        const order = g.n.map((_, i) => i).sort((a, b) => g.n[a] - g.n[b]);
        writeText(out, g.head); out.whole(g.size); out.whole(order.length);
        let last = 0;
        out.room(order.length * 8);
        for (const i of order) { out.put(g.n[i] - last); last = g.n[i]; rank[g.at[i]] = place++; }
    }
    rest.sort((a, b) => list[a] < list[b] ? -1 : 1);
    const texts = rest.map((at) => { rank[at] = place++; return list[at]; });
    out.whole(texts.length); out.wholes(texts.map((s) => s.length)); writeText(out, texts.join(''));
    return rank;
}
function writeText(out, s) { // UTF-8, or the code units themselves where a surrogate stands alone
    if (s.isWellFormed()) { out.whole(0); return out.raw(toUtf8.encode(s)); }
    out.whole(1); out.raw(Uint8Array.from({ length: s.length * 2 }, (_, i) => s.charCodeAt(i >> 1) >> (i & 1) * 8));
}

/** How many of the smallest steps of a double lie between v and the round number r / 1e7; far when it has no such form. */
function ulps(v, r) {
    if (Math.abs(r) > 2 ** 52 || (r === 0 && !Object.is(v, 0))) return 1e9;
    f64[0] = v; const high = u32[HIGH], low = u32[LOW];
    f64[0] = r / PARTS; return (high - u32[HIGH]) * 4294967296 + (low - u32[LOW]);
}
/** A long column whose numbers are neither round nor repeated, such as the points of a large curved surface: a table would only cost. */
function isNoise(list) {
    if (list.length < 256) return false;
    const some = new Set(list.slice(0, 256).filter((v) => Math.abs(ulps(v, Math.round(v * PARTS))) >= 64));
    for (const v of list) if (!Number.isFinite(v)) return false; // refused later, with its value
    return some.size > 192;
}
function writeNumbers(out, list, minus) {
    const rank = new Uint32Array(list.length), round = [], rest = [];
    if (minus >= 0) list[minus] = -0;
    list.forEach((v, at) => { const r = Math.round(v * PARTS), e = ulps(v, r); if (e > -64 && e < 64) round.push({ v, at, r, e }); else rest.push({ v, at }); });
    round.sort((a, b) => a.v - b.v); rest.sort((a, b) => a.v - b.v);
    let last = 0, place = 0;
    out.whole(round.length);
    out.wholes(round.map(({ r, at }, i) => { const d = r - last; last = r; rank[at] = place++; return i ? d : zigzag(d); }));
    out.wholes(round.map(({ e }) => zigzag(e)));
    out.whole(rest.length);
    out.doubles(rest.map(({ v, at }) => { rank[at] = place++; return v; }));
    return rank;
}

// ---- reading ----------------------------------------------------------------------------------------------------------

export function decode(bytes) {
    let at = 0;
    const end = bytes.length;
    const whole = () => {
        let v = 0, unit = 1;
        for (;;) {
            if (at >= end) no('The data is cut off');
            const b = bytes[at++];
            if (b < 128) return v + b * unit;
            v += (b - 128) * unit; unit *= 128;
            if (unit > 2 ** 49) no('A number is too long');
        }
    };
    /** A count of things that each take a byte or more: never more than bytes are left. */
    const count = () => { const n = whole(); if (n > end - at) no('The data is cut off'); return n; };
    const part = (n) => { at += n; return bytes.subarray(at - n, at); };
    const wholes = (n) => { const list = new Array(n); for (let i = 0; i < n; i++) list[i] = whole(); return list; };
    const signed = () => { const v = whole(); return v % 2 ? -(v + 1) / 2 : v / 2; };
    if (!end || whole() !== VERSION) no('A newer or unknown form');
    const strings = readStrings(), numbers = readNumbers();
    const value = column(1, 0)[0];
    if (value === undefined || at !== end) no('The data does not end where it should');
    return value;

    function readText() {
        const wide = whole(), b = part(count());
        if (wide > 1 || (wide && b.length % 2)) no('Unknown text');
        if (wide) { let s = ''; for (let i = 0; i < b.length; i += 2) s += String.fromCharCode(b[i] | b[i + 1] << 8); return s; }
        try { return fromUtf8.decode(b); } catch { return no('Text is not UTF-8'); }
    }
    function readStrings() {
        const all = [];
        for (let groups = count(); groups > 0; groups--) {
            const head = readText(), size = whole(), n = count();
            if (size < 1 || size > 10 || head.length > 64) no('Unknown kind of id');
            for (let i = 0, v = 0; i < n; i++) { v += whole(); const d = v.toString(36); if (d.length > size) no('An id is out of range'); all.push(head + (d.length < size ? d.padStart(size, '0') : d)); }
        }
        const sizes = wholes(count()), text = readText();
        let from = 0;
        for (const n of sizes) { all.push(text.slice(from, from + n)); from += n; }
        if (from !== text.length) no('Text does not fit its lengths');
        return all;
    }
    function readNumbers() {
        const n = count(), all = new Array(n);
        for (let i = 0, r = 0; i < n; i++) all[i] = r += i ? whole() : signed();
        for (let i = 0; i < n; i++) {
            f64[0] = all[i] / PARTS;
            const low = u32[LOW] + signed(), over = Math.floor(low / 4294967296);
            u32[LOW] = low; u32[HIGH] += over;
            all[i] = f64[0];
            if (!Number.isFinite(f64[0])) no('A number is not finite');
        }
        return all.concat(doubles(whole()));
    }
    function doubles(n) {
        if (n * 8 > end - at) no('The data is cut off');
        const b = part(n * 8), view = new DataView(b.buffer, b.byteOffset, b.length), list = new Array(n);
        for (let i = 0; i < n; i++) if (!Number.isFinite(list[i] = view.getFloat64(i * 8, true))) no('A number is not finite');
        return list;
    }
    function places(n, table) {
        const list = new Array(n), size = table.length;
        for (let i = 0, p = 0; i < n; i++) {
            const v = at < end && bytes[at] < 128 ? bytes[at++] : whole();
            p += v % 2 ? -(v + 1) / 2 : v / 2;
            if (p < 0 || p >= size) no('A place is outside its table');
            list[i] = table[p];
        }
        return list;
    }
    function column(n, depth) {
        if (!n) return [];
        if (n > end - at) no('The data is cut off');
        if (depth > DEPTH) no('The data is nested too deep');
        const kind = whole();
        if (kind >= NUMBER && kind <= OBJECT) return some(kind, n, depth);
        if (kind === AS_IS) return doubles(n);
        if (kind !== MIXED || n > end - at) no('Unknown kind of value');
        const counts = [0, 0, 0, 0, 0, 0, 0, 0], list = new Array(n), first = at;
        for (; at < first + n; at++) { if (bytes[at] > ABSENT) no('Unknown kind of value'); counts[bytes[at]]++; }
        for (let k = NULL; k <= ABSENT; k++) if (counts[k]) { const found = some(k, counts[k], depth); for (let i = 0, j = 0; i < n; i++) if (bytes[first + i] === k) list[i] = found[j++]; }
        return list;
    }
    function some(kind, n, depth) {
        switch (kind) {
            case NUMBER: return places(n, numbers);
            case STRING: return places(n, strings);
            case LIST: return lists(n, depth + 1);
            case OBJECT: return objects(n, depth + 1);
            default: return new Array(n).fill(kind === NULL ? null : kind === ABSENT ? undefined : kind === TRUE);
        }
    }
    function lists(n, depth) {
        const size = whole(), rows = new Array(n);
        if (size > 16) no('Unknown kind of list');
        if (size) {
            const columns = Array.from({ length: size }, () => full(column(n, depth)));
            const [a, b, c] = columns;
            if (size === 3) for (let i = 0; i < n; i++) rows[i] = [a[i], b[i], c[i]]; // points and directions, which are most
            else for (let i = 0; i < n; i++) { const r = []; for (const d of columns) r.push(d[i]); rows[i] = r; }
            return rows;
        }
        const sizes = wholes(n), items = full(column(sizes.reduce((a, b) => a + b, 0), depth));
        let from = 0;
        for (let i = 0; i < n; i++) rows[i] = items.slice(from, from += sizes[i]);
        return rows;
    }
    function full(list) { if (list.includes(undefined)) no('A list has an empty place'); return list; }
    function objects(n, depth) {
        const names = count(), rows = new Array(n);
        for (let i = 0; i < n; i++) rows[i] = {};
        if (!names) { // a table by id
            const sizes = wholes(n), total = sizes.reduce((a, b) => a + b, 0), keys = column(total, depth), values = full(column(total, depth));
            let j = 0;
            for (let i = 0; i < n; i++) for (let e = j + sizes[i], f = j; j < e; j++) { if (typeof keys[j] !== 'string' || (j > f && keys[j] <= keys[j - 1])) no('Names are not in order'); set(rows[i], keys[j], values[j]); }
            return rows;
        }
        const keys = places(names, strings);
        for (let k = 0; k < names; k++) {
            const key = keys[k], values = column(n, depth);
            if (k && key <= keys[k - 1]) no('Names are not in order');
            if (key === '__proto__' || values.includes(undefined)) for (let i = 0; i < n; i++) set(rows[i], key, values[i]);
            else for (let i = 0; i < n; i++) rows[i][key] = values[i];
        }
        return rows;
    }
    function set(row, key, v) { if (v === undefined) return; if (key === '__proto__') Object.defineProperty(row, key, { value: v, writable: true, enumerable: true, configurable: true }); else row[key] = v; }
}
