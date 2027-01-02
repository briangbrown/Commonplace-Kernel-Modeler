// A record as columns, and back. Every member of a record becomes a column with the member's name, known or not, so no list of
// members exists that could be out of date. FORM.md has the rules. They leave no choice: equal records give equal columns, and
// `unpack` refuses what `pack` would not have written. A file is small beside its records, so `unpack` also counts what it makes.
import { FormError, compareNames } from './cbor.mjs';

export const DEPTH = 32; // maps and lists in each other, in a record
const MOST = 36 ** 10 - 1; // the largest count of an id: ten digits
const ID = /^([0-9A-Za-z_-]{0,63}[_-])(0|[1-9a-z][0-9a-z]{0,9})$/, HEAD = /^[0-9A-Za-z_-]{0,63}[_-]$/;
const TEXT = 1, LIST = 2, MAP = 3, OTHER = 4;
const refuse = (why) => { throw new FormError(why); };
const typeOf = (v) => (typeof v === 'string' ? TEXT : v === null || typeof v !== 'object' ? OTHER : Array.isArray(v) ? LIST : MAP);
/** The type that all values share, or OTHER. */
function sharedType(values) { const type = typeOf(values[0]); for (let i = 1; i < values.length; i++) if (typeOf(values[i]) !== type) return OTHER; return type; }
const isEmpty = (v) => { if (Array.isArray(v)) return v.length === 0; for (const name in v) if (v[name] !== undefined) return false; return true; };
/** Values that stand as they are: no deeper than allowed, and no bytes, which only the form itself uses. */
function checkPlain(v, depth) {
    if (v === null || typeof v !== 'object') return;
    if (depth > DEPTH) refuse(`A record is more than ${DEPTH} levels deep.`);
    if (v instanceof Uint8Array) refuse('A record holds bytes.');
    for (const x of Array.isArray(v) ? v : Object.values(v)) checkPlain(x, depth + 1);
}

// ------------------------------------------------------------------------------------------------------------------------- write
/** What a column will be, before any text gets its place: { kind, count, ... }. `count` decides which column comes first. */
function shape(rows, depth) {
    const type = sharedType(rows), n = rows.length;
    if (type === TEXT) return { kind: 't', count: n, rows };
    if (type === OTHER || rows.every(isEmpty)) { for (const v of rows) checkPlain(v, depth); return { kind: 'v', count: n, rows }; }
    if (depth > DEPTH) refuse(`A record is more than ${DEPTH} levels deep.`);
    return type === LIST ? shapeLists(rows, depth) : isKeyed(rows) ? shapeKeyed(rows, depth) : shapeRecords(rows, depth);
}
function shapeLists(rows, depth) {
    const n = rows.length, width = rows[0].length;
    if (rows.every((row) => row.length === width)) {
        const items = new Array(width * n);
        for (let i = 0, at = 0; i < width; i++) for (let row = 0; row < n; row++) items[at++] = rows[row][i];
        return { kind: 'w', count: items.length, width, items: shape(items, depth + 1) };
    }
    const items = [];
    for (const row of rows) for (let i = 0; i < row.length; i++) items.push(row[i]); // a gap in a list arrives as undefined, which encode refuses
    return { kind: 'l', count: items.length, lengths: rows.map((row) => row.length), items: shape(items, depth + 1) };
}
/** Maps whose members are all maps: records by id. */
function isKeyed(rows) { for (const row of rows) for (const name in row) if (row[name] !== undefined && typeOf(row[name]) !== MAP) return false; return true; }
function shapeKeyed(rows, depth) {
    const lengths = [], names = [], values = [];
    for (const row of rows) {
        const own = Object.keys(row).filter((name) => row[name] !== undefined).sort(compareNames);
        lengths.push(own.length);
        for (const name of own) { names.push(name); values.push(row[name]); }
    }
    return { kind: 'm', count: rows.length, lengths, names: shape(names), values: shape(values, depth + 1) };
}
function shapeRecords(rows, depth) {
    const n = rows.length, names = [], columns = [], filled = [], place = new Map();
    for (let row = 0; row < n; row++) {
        const record = rows[row]; let next = 0;
        for (const name in record) {
            const value = record[name];
            if (value === undefined) continue;
            let c = next; // most records have the same members in the same order
            if (names[c] !== name) { c = place.get(name); if (c === undefined) { place.set(name, c = names.length); names.push(name); columns.push(new Array(n).fill(undefined)); filled.push(0); } }
            columns[c][row] = value; filled[c]++; next = c + 1;
        }
    }
    const members = names.map((name, c) => {
        if (filled[c] === n) return { name, column: shape(columns[c], depth + 1) };
        const present = new Uint8Array((n + 7) >> 3), values = [];
        for (let row = 0; row < n; row++) if (columns[c][row] !== undefined) { present[row >> 3] |= 1 << (row & 7); values.push(columns[c][row]); }
        return { name, present, column: shape(values, depth + 1) };
    });
    return { kind: 's', count: n, members: members.sort((a, b) => b.column.count - a.column.count || compareNames(a.name, b.name)) };
}
/** The texts of an entry, each once, in the order in which they are met. */
class Texts {
    constructor() { this.place = new Map(); this.heads = new Map(); this.lastCount = []; this.lastHead = 0; this.headPlaces = []; this.counts = []; }
    put(text) {
        let place = this.place.get(text);
        if (place === undefined) { this.place.set(text, place = this.place.size); this.add(text); }
        return place;
    }
    add(text) {
        const id = ID.exec(text), head = id ? id[1] : text;
        let h = this.heads.get(head);
        if (h === undefined) { this.heads.set(head, h = this.heads.size); this.lastCount.push(0); }
        this.headPlaces.push(h - this.lastHead); this.lastHead = h;
        if (!id) { this.counts.push(null); return; }
        const count = parseInt(id[2], 36);
        this.counts.push(count - this.lastCount[h]); this.lastCount[h] = count;
    }
}
function columnOf(node, texts) {
    switch (node.kind) {
        case 'v': return ['v', node.rows];
        case 't': { const { rows } = node, out = new Array(rows.length); for (let i = 0, last = 0; i < out.length; i++) { const p = texts.put(rows[i]); out[i] = p - last; last = p; } return ['t', out]; }
        case 'w': return ['w', node.width, columnOf(node.items, texts)];
        case 'l': return ['l', node.lengths, columnOf(node.items, texts)];
        case 'm': return ['m', node.lengths, columnOf(node.names, texts), columnOf(node.values, texts)];
        default: { const out = {}; for (const { name, present, column } of node.members) { const c = columnOf(column, texts); out[name] = present ? ['g', present, c] : c; } return ['s', out]; }
    }
}
/** The form of a record: [heads, places of heads, counts, column], ready for `encode`. */
export function pack(record) { const texts = new Texts(), column = columnOf(shape([record], 1), texts); return [[...texts.heads.keys()], texts.headPlaces, texts.counts, column]; }

// -------------------------------------------------------------------------------------------------------------------------- read
const isWhole = (n) => Number.isSafeInteger(n) && !Object.is(n, -0);
const listOf = (v, n, what) => (Array.isArray(v) && v.length === n ? v : refuse(`${what} does not have ${n} rows.`));
function readTexts(heads, places, counts) {
    if (!Array.isArray(heads) || !Array.isArray(places)) refuse('The texts are not lists.');
    listOf(counts, places.length, 'The list of counts');
    const last = new Array(heads.length).fill(0), alone = [], counted = [], out = new Array(places.length); // which heads stood alone, and the counts that others had
    let h = 0, met = 0;
    for (let i = 0; i < out.length; i++) {
        const step = places[i], count = counts[i];
        h += step;
        if (!isWhole(step) || h < 0 || h > met || h >= heads.length) refuse('The beginnings of the texts are not in the order of their first use.');
        if (h === met) { met++; if (typeof heads[h] !== 'string') refuse('The beginning of a text is not text.'); }
        if (count === null) { if (alone[h]) refuse('A text stands twice.'); if (ID.test(heads[h])) refuse('An id is written as another text.'); alone[h] = true; out[i] = heads[h]; continue; }
        const n = last[h] += count;
        if (!isWhole(count) || n < 0 || n > MOST) refuse('The count of an id is out of range.');
        const before = counted[h] ??= HEAD.test(heads[h]) ? new Set() : refuse('An id is not in its form.');
        if (before.size === before.add(n).size) refuse('A text stands twice.');
        out[i] = heads[h] + n.toString(36);
    }
    if (met !== heads.length) refuse('The beginning of a text is not used.');
    if (new Set(heads).size !== met) refuse('A text stands twice.');
    return out;
}
/** How many values a column with `n` rows counts, as `shape` counted them. */
function countOf(column, n) {
    if (!Array.isArray(column)) refuse('A column is not a list.');
    if (column[0] === 'w') return column[1] * n;
    if (column[0] !== 'l') return n;
    return Array.isArray(column[1]) ? column[1].reduce((sum, x) => sum + x, 0) : refuse('The lengths are not a list.');
}
/** Which rows have a value: the set bits, of which there are some, but not all. */
function readPresent(bits, n) {
    if (!(bits instanceof Uint8Array) || bits.length !== (n + 7) >> 3) refuse('The mark of the rows with a value is broken.');
    const rows = [];
    for (let i = 0; i < bits.length * 8; i++) if (bits[i >> 3] & (1 << (i & 7))) rows.push(i);
    if (!rows.length || rows.length === n || rows.at(-1) >= n) refuse('The mark of the rows with a value is broken.');
    return rows;
}
class ColumnReader {
    constructor(texts, left) { this.texts = texts; this.left = left; this.met = 0; this.type = OTHER; }
    /** Counts values, or letters, that will be made, before they take memory. */
    spend(what, n) { if (!((this.left[what] -= n) >= 0)) refuse(`The records hold more ${what} than allowed.`); }
    /** The `n` values of a column. Leaves in `type` the type that they share. */
    read(column, n, depth) {
        const [kind, a, b, c] = Array.isArray(column) ? column : refuse('A column is not a list.'), parts = { v: 2, t: 2, s: 2, w: 3, l: 3, m: 4 }[kind];
        if (parts !== column.length) refuse('A column is of no known kind.');
        this.spend('values', n);
        switch (kind) {
            case 'v': return this.values(listOf(a, n, 'A column'), depth);
            case 't': return this.textsOf(listOf(a, n, 'A column'));
            case 's': return this.records(a, n, depth);
            case 'w': return this.lists(a, b, n, depth);
            case 'l': return this.unevenLists(listOf(a, n, 'A column of lengths'), b, depth);
            default: return this.keyed(listOf(a, n, 'A column of lengths'), b, c, depth);
        }
    }
    values(list, depth) {
        for (const v of list) if (typeof v === 'object') checkPlain(v, depth);
        this.type = sharedType(list);
        if (this.type === TEXT || (this.type !== OTHER && !list.every(isEmpty))) refuse('A column is not written in its own kind.');
        return list;
    }
    textsOf(list) {
        const { texts } = this, out = new Array(list.length);
        let letters = 0;
        for (let i = 0, place = 0, met = this.met; i < out.length; i++) {
            const step = list[i];
            place += step;
            if (!isWhole(step) || place < 0 || place > met || place >= texts.length) refuse('A text is not where its first use puts it.');
            if (place === met) this.met = ++met;
            letters += (out[i] = texts[place]).length;
        }
        this.spend('letters', letters);
        this.type = TEXT;
        return out;
    }
    records(columns, n, depth) {
        if (depth > DEPTH) refuse(`A record is more than ${DEPTH} levels deep.`);
        if (typeOf(columns) !== MAP || columns instanceof Uint8Array) refuse('The columns of a record are not a map.');
        const members = Object.keys(columns).map((name) => {
            let column = columns[name], rows = null;
            if (Array.isArray(column) && column[0] === 'g') { if (column.length !== 3) refuse('A column is of no known kind.'); rows = readPresent(column[1], n); column = column[2]; }
            return { name, column, rows, count: countOf(column, rows ? rows.length : n) };
        });
        if (!members.length) refuse('A record without members is not written in its own kind.');
        members.sort((x, y) => y.count - x.count || compareNames(x.name, y.name));
        let out, keyed = true;
        for (const { name, column, rows } of members) {
            const values = this.read(column, rows ? rows.length : n, depth + 1);
            keyed &&= this.type === MAP;
            if (!out) { out = new Array(n); for (let row = 0; row < n; row++) out[row] = {}; }
            if (rows) for (let i = 0; i < rows.length; i++) out[rows[i]][name] = values[i];
            else for (let row = 0; row < n; row++) out[row][name] = values[row];
        }
        if (keyed) refuse('Records by id are not written in their own kind.');
        this.type = MAP;
        return out;
    }
    lists(width, column, n, depth) {
        if (depth > DEPTH) refuse(`A record is more than ${DEPTH} levels deep.`);
        if (!isWhole(width) || width < 1) refuse('The length of lists is no whole number.');
        const items = this.read(column, width * n, depth + 1), out = new Array(n);
        for (let row = 0; row < n; row++) { const list = out[row] = new Array(width); for (let i = 0, at = row; i < width; i++, at += n) list[i] = items[at]; }
        this.type = LIST;
        return out;
    }
    unevenLists(lengths, column, depth) {
        if (depth > DEPTH) refuse(`A record is more than ${DEPTH} levels deep.`);
        if (!lengths.every((x) => isWhole(x) && x >= 0) || lengths.every((x) => x === lengths[0])) refuse('The lengths of lists are broken.');
        const items = this.read(column, countOf(['l', lengths]), depth + 1);
        let at = 0;
        this.type = LIST;
        return lengths.map((length) => items.slice(at, at += length));
    }
    keyed(lengths, names, values, depth) {
        if (depth > DEPTH) refuse(`A record is more than ${DEPTH} levels deep.`);
        const all = countOf(['l', lengths]);
        if (!lengths.every((x) => isWhole(x) && x >= 0) || all < 1) refuse('The lengths of maps are broken.');
        const keys = this.read(names, all, 1);
        if (this.type !== TEXT) refuse('The names of a map are not text.');
        const items = this.read(values, all, depth + 1);
        if (this.type !== MAP) refuse('Records by id are not maps.');
        let at = 0;
        return lengths.map((length) => {
            const map = {};
            for (const end = at + length, from = at; at < end; at++) { if (at > from && compareNames(keys[at - 1], keys[at]) >= 0) refuse('The names of a map are out of order, or one stands twice.'); if (keys[at] === '__proto__') refuse('__proto__ is not allowed as a name.'); map[keys[at]] = items[at]; }
            return map;
        });
    }
}
/** The record of a form that `decode` gave. Refuses, with a FormError, all that `pack` would not have written, and records with more
 *  values, or letters in all texts together, than are `left`. What they take is taken from `left`, so a file can share one. */
export function unpack(form, left = { values: Infinity, letters: Infinity }) {
    if (!Array.isArray(form) || form.length !== 4) refuse('The entry is not a record in columns.');
    const reader = new ColumnReader(readTexts(form[0], form[1], form[2]), left), [record] = reader.read(form[3], 1, 1);
    if (reader.met !== reader.texts.length) refuse('A text is not used.');
    return record;
}
