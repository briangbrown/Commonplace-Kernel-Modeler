// CBOR (RFC 8949) in the deterministic form of its section 4.2.1, cut down to what the format needs: maps with text names, lists,
// text, byte strings, finite numbers, true, false and null. A value has one spelling: encode writes it, decode refuses every other.
export class FormError extends Error {}
const refuse = (why) => { throw new FormError(why); };

const DEPTH = 128; // of the lists and maps of the form; tables.mjs holds the records themselves to 32
const FORBIDDEN = '__proto__'; // as a name it would reach the prototype of an object
const view = new DataView(new ArrayBuffer(8));
const toBytes = new TextEncoder();
const toText = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const PLAIN = /^[\x00-\x7f]*$/;

/** The order of names in a map: by the bytes of their encoding, which puts the shorter name first. */
export function compareNames(a, b) {
    if (PLAIN.test(a) && PLAIN.test(b)) return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
    const x = toBytes.encode(a), y = toBytes.encode(b);
    if (x.length !== y.length) return x.length - y.length;
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i];
    return 0;
}

/** The 16 bits of a number as a half-size float, or -1 if it would lose something. `x` is a 32-bit float. */
function half(x) {
    if (x === 0) return Object.is(x, -0) ? 0x8000 : 0;
    view.setFloat32(0, x);
    const bits = view.getUint32(0), sign = (bits >>> 16) & 0x8000, exponent = ((bits >>> 23) & 255) - 127, fraction = bits & 0x7fffff;
    if (exponent >= -14 && exponent <= 15) return fraction & 0x1fff ? -1 : sign | ((exponent + 15) << 10) | (fraction >>> 13);
    if (exponent < -24 || exponent > 15) return -1;
    const shift = -exponent - 1, whole = fraction | 0x800000; // a subnormal half
    return whole & ((1 << shift) - 1) ? -1 : sign | (whole >>> shift);
}

class Writer {
    constructor() { this.names = new Map(); this.grow(1 << 16); this.at = 0; }
    grow(size) { const old = this.bytes; this.bytes = new Uint8Array(size); if (old) this.bytes.set(old.subarray(0, this.at)); this.view = new DataView(this.bytes.buffer); }
    room(n) { if (this.at + n > this.bytes.length) this.grow(Math.max(this.bytes.length * 2, this.at + n)); }
    /** The first byte of an item and its argument, as short as possible. */
    head(major, n) {
        this.room(9);
        const top = major << 5, { bytes, view } = this;
        if (n < 24) bytes[this.at++] = top | n;
        else if (n < 0x100) { bytes[this.at++] = top | 24; bytes[this.at++] = n; }
        else if (n < 0x10000) { bytes[this.at++] = top | 25; view.setUint16(this.at, n); this.at += 2; }
        else if (n < 0x100000000) { bytes[this.at++] = top | 26; view.setUint32(this.at, n); this.at += 4; }
        else { bytes[this.at++] = top | 27; view.setUint32(this.at, Math.floor(n / 0x100000000)); view.setUint32(this.at + 4, n >>> 0); this.at += 8; }
    }
    raw(bytes) { this.room(bytes.length); this.bytes.set(bytes, this.at); this.at += bytes.length; }
    text(text) {
        if (text.length < 24 && PLAIN.test(text)) { // most are short and plain
            this.head(3, text.length); this.room(text.length);
            for (let i = 0; i < text.length; i++) this.bytes[this.at++] = text.charCodeAt(i);
            return;
        }
        if (!text.isWellFormed()) refuse('A text holds half of a surrogate pair.');
        const bytes = toBytes.encode(text);
        this.head(3, bytes.length); this.raw(bytes);
    }
    name(text) {
        let bytes = this.names.get(text);
        if (!bytes) { const from = this.at; this.text(text); bytes = this.bytes.slice(from, this.at); this.at = from; this.names.set(text, bytes); }
        this.raw(bytes);
    }
    number(x) {
        if (Number.isSafeInteger(x) && !Object.is(x, -0)) return x < 0 ? this.head(1, -1 - x) : this.head(0, x);
        if (!Number.isFinite(x)) refuse('A number is not finite.');
        this.room(9);
        if (Math.fround(x) === x) {
            const short = half(x);
            if (short < 0) { this.bytes[this.at] = 0xfa; this.view.setFloat32(this.at + 1, x); this.at += 5; }
            else { this.bytes[this.at] = 0xf9; this.view.setUint16(this.at + 1, short); this.at += 3; }
        } else { this.bytes[this.at] = 0xfb; this.view.setFloat64(this.at + 1, x); this.at += 9; }
    }
    any(v) {
        if (typeof v === 'number') return this.number(v);
        if (typeof v === 'string') return this.text(v);
        if (v === null || typeof v === 'boolean') { this.room(1); this.bytes[this.at++] = v === null ? 0xf6 : v ? 0xf5 : 0xf4; return; }
        if (typeof v !== 'object') refuse(`There is no form for a value of type ${typeof v}.`);
        if (Array.isArray(v)) { this.head(4, v.length); for (let i = 0; i < v.length; i++) this.any(v[i]); return; }
        if (v instanceof Uint8Array) { this.head(2, v.length); this.raw(v); return; }
        const names = Object.keys(v).filter((name) => v[name] !== undefined).sort(compareNames);
        this.head(5, names.length);
        for (const name of names) { if (name === FORBIDDEN) refuse(`${FORBIDDEN} is not allowed as a name.`); this.name(name); this.any(v[name]); }
    }
}
/** The bytes of a value. */
export function encode(value) { const w = new Writer(); w.any(value); return w.bytes.slice(0, w.at); }

class Reader {
    constructor(bytes, most) { this.bytes = bytes; this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length); this.at = 0; this.owed = 0; this.left = most; }
    no(why) { refuse(`${why}, at byte ${this.at}.`); }
    /** Every item takes a byte or more. So a length is refused if the items still owed by the lists around it would not fit, and no
     *  claim of a length takes more memory than the bytes can fill. */
    need(n) { if (n > this.bytes.length - this.at - this.owed) this.no('The data ends too early'); }
    /** The same for the items of a list or map, which also count against the limit. */
    items(n) { this.need(n); if ((this.left -= n) < 0) this.no('The data holds more values than allowed'); this.owed += n; }
    argument(info) {
        if (info < 24) return info;
        if (info > 27) this.no('A length is not given at the start');
        const size = 1 << (info - 24), { view, at } = this;
        this.need(size); this.at += size;
        const n = size === 1 ? view.getUint8(at) : size === 2 ? view.getUint16(at) : size === 4 ? view.getUint32(at) : view.getUint32(at) * 0x100000000 + view.getUint32(at + 4);
        if (n < (size === 1 ? 24 : 2 ** (size * 4))) this.no('A number or length is written longer than needed');
        if (n > Number.MAX_SAFE_INTEGER) this.no('A whole number is too large');
        return n;
    }
    text(n) {
        this.need(n);
        const { bytes, at } = this, end = this.at = at + n;
        if (n < 32) { let s = ''; for (let i = at; i < end; i++) { if (bytes[i] > 127) return this.long(at, end); s += String.fromCharCode(bytes[i]); } return s; }
        return this.long(at, end);
    }
    long(at, end) { try { return toText.decode(this.bytes.subarray(at, end)); } catch { return this.no('A text is not valid UTF-8'); } }
    float(info) {
        const size = 1 << (info - 24), { view, at } = this;
        this.need(size); this.at += size;
        let x, longer = false;
        if (size === 2) { const b = view.getUint16(at), e = (b >> 10) & 31, f = b & 1023; x = (b & 0x8000 ? -1 : 1) * (e === 31 ? Infinity : e ? (1024 + f) * 2 ** (e - 25) : f * 2 ** -24); }
        else if (size === 4) { x = view.getFloat32(at); longer = half(x) >= 0; }
        else { x = view.getFloat64(at); longer = Math.fround(x) === x; }
        if (!Number.isFinite(x)) this.no('A number is not finite');
        if (longer || (Number.isSafeInteger(x) && !Object.is(x, -0))) this.no('A number is written longer than needed');
        return x;
    }
    any(depth) {
        this.need(1);
        const first = this.bytes[this.at++], major = first >> 5, info = first & 31;
        switch (major) {
            case 0: return this.argument(info);
            case 1: { const n = -1 - this.argument(info); return Number.isSafeInteger(n) ? n : this.no('A whole number is too large'); }
            case 2: { const n = this.argument(info); this.need(n); this.at += n; return this.bytes.slice(this.at - n, this.at); }
            case 3: return this.text(this.argument(info));
            case 4: return this.list(this.argument(info), depth);
            case 5: return this.map(this.argument(info), depth);
            case 7:
                if (info === 20 || info === 21) return info === 21;
                if (info === 22) return null;
                if (info >= 25 && info <= 27) return this.float(info);
        }
        return this.no('A kind of value that the format does not use');
    }
    list(n, depth) {
        if (depth >= DEPTH) this.no('Lists and maps lie too deep in each other');
        this.items(n);
        const out = new Array(n), { bytes } = this;
        for (let i = 0; i < n; i++) { this.owed--; const b = bytes[this.at]; if (b < 24) { out[i] = b; this.at++; } else out[i] = this.any(depth + 1); }
        return out;
    }
    map(n, depth) {
        if (depth >= DEPTH) this.no('Lists and maps lie too deep in each other');
        this.items(2 * n);
        const out = {};
        for (let i = 0, last; i < n; i++) {
            this.owed--;
            const first = this.bytes[this.at++];
            if (first >> 5 !== 3) this.no('A name is not text');
            const name = this.text(this.argument(first & 31));
            if (i && compareNames(last, name) >= 0) this.no('The names of a map are out of order, or one stands twice');
            if (name === FORBIDDEN) this.no(`${FORBIDDEN} is not allowed as a name`);
            this.owed--;
            out[name] = this.any(depth + 1); last = name;
        }
        return out;
    }
}
/** The value that the bytes hold, with `most` items in lists and maps. Refuses, with a FormError, all that `encode` would not have
 *  written. */
export function decode(bytes, most = Infinity) { const r = new Reader(bytes, most), value = r.any(0); if (r.at !== bytes.length) r.no('Bytes are left over'); return value; }
