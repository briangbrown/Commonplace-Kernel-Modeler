// A strict, deterministic CBOR codec for the subset we need: RFC 8949, section 4.2.1 (core deterministic encoding), and RFC 8746 tags.
// Writes and accepts one form only: shortest heads, definite lengths, map keys in bytewise order of their encoding and never twice,
// whole numbers of at most 2^53-1 as integers, every other number as the shortest float that keeps its value, -0 as f9 8000,
// no NaN or infinity, text that is well-formed UTF-8, and five typed arrays. Anything else is refused. Not a product: a measured sketch.
const F = new DataView(new ArrayBuffer(8)), F32 = new Float32Array(1), TE = new TextEncoder(), TD = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
export const TAGS = new Map([[69, Uint16Array], [70, Uint32Array], [77, Int16Array], [78, Int32Array], [86, Float64Array]]);
const TAG_OF = new Map([...TAGS].map(([t, c]) => [c, t]));
/** The 16 bits of a value as a half float, or -1 when it does not fit exactly. */
function half(x) {
    if (x === 0) return Object.is(x, -0) ? 0x8000 : 0;
    F.setFloat32(0, x); const b = F.getUint32(0), s = (b >>> 16) & 0x8000, e = ((b >>> 23) & 255) - 127, m = b & 0x7fffff;
    if (e >= -14 && e <= 15) return m & 0x1fff ? -1 : s | ((e + 15) << 10) | (m >>> 13);
    if (e < -14 && e >= -24) { const shift = -e - 1, full = m | 0x800000; return full & ((1 << shift) - 1) ? -1 : s | (full >>> shift); } // subnormal
    return -1;
}
const byteOrder = (a, b) => { const n = Math.min(a.length, b.length); for (let i = 0; i < n; i++) if (a[i] !== b[i]) return a[i] - b[i]; return a.length - b.length; };
const KEYS = new Map();
function keyBytes(k) { let b = KEYS.get(k); if (!b) { const e = new Enc(k.length * 3 + 9); e.text(k); b = e.done().slice(); if (KEYS.size < 4096) KEYS.set(k, b); } return b; }
class Enc {
    constructor(size) { this.b = new Uint8Array(size); this.v = new DataView(this.b.buffer); this.p = 0; }
    room(n) { if (this.p + n > this.b.length) { const b = new Uint8Array(Math.max(this.b.length * 2, this.p + n)); b.set(this.b.subarray(0, this.p)); this.b = b; this.v = new DataView(b.buffer); } }
    head(major, n) {
        this.room(9); const t = major << 5;
        if (n < 24) this.b[this.p++] = t | n;
        else if (n < 256) { this.b[this.p++] = t | 24; this.b[this.p++] = n; }
        else if (n < 65536) { this.b[this.p++] = t | 25; this.v.setUint16(this.p, n); this.p += 2; }
        else if (n < 4294967296) { this.b[this.p++] = t | 26; this.v.setUint32(this.p, n); this.p += 4; }
        else { this.b[this.p++] = t | 27; this.v.setUint32(this.p, Math.floor(n / 4294967296)); this.v.setUint32(this.p + 4, n >>> 0); this.p += 8; }
    }
    text(s) {
        const n = s.length;
        if (n < 64) { // most are short and plain: try without an encoder
            this.head(3, n); this.room(n); const b = this.b; let p = this.p, i = 0;
            for (; i < n; i++) { const c = s.charCodeAt(i); if (c > 127) break; b[p++] = c; }
            if (i === n) { this.p = p; return; }
            this.p -= n < 24 ? 1 : 2;
        }
        if (!s.isWellFormed()) throw Error('text is not well formed');
        const u = TE.encode(s); this.head(3, u.length); this.room(u.length); this.b.set(u, this.p); this.p += u.length;
    }
    number(x) {
        if (Number.isSafeInteger(x) && !Object.is(x, -0)) return x >= 0 ? this.head(0, x) : this.head(1, -1 - x);
        if (!Number.isFinite(x)) throw Error('number is not finite');
        this.room(9); F32[0] = x;
        if (F32[0] === x) { const h = half(x); if (h >= 0) { this.b[this.p++] = 0xf9; this.v.setUint16(this.p, h); this.p += 2; return; } this.b[this.p++] = 0xfa; this.v.setFloat32(this.p, x); this.p += 4; return; }
        this.b[this.p++] = 0xfb; this.v.setFloat64(this.p, x); this.p += 8;
    }
    any(v) {
        switch (typeof v) {
            case 'string': return this.text(v);
            case 'number': return this.number(v);
            case 'boolean': this.room(1); this.b[this.p++] = v ? 0xf5 : 0xf4; return;
            case 'object': break;
            default: throw Error(`no form for ${typeof v}`);
        }
        if (v === null) { this.room(1); this.b[this.p++] = 0xf6; return; }
        if (Array.isArray(v)) { this.head(4, v.length); for (let i = 0; i < v.length; i++) this.any(v[i]); return; }
        if (ArrayBuffer.isView(v)) {
            const tag = TAG_OF.get(v.constructor);
            if (tag) this.head(6, tag); else if (!(v instanceof Uint8Array)) throw Error('no form for this view');
            if (v instanceof Float64Array) for (let i = 0; i < v.length; i++) if (!Number.isFinite(v[i])) throw Error('number is not finite');
            this.head(2, v.byteLength); this.room(v.byteLength); this.b.set(new Uint8Array(v.buffer, v.byteOffset, v.byteLength), this.p); this.p += v.byteLength; return;
        }
        const keys = Object.keys(v); this.head(5, keys.length);
        if (keys.length > 1) keys.sort(order);
        for (const k of keys) { const b = keyBytes(k); this.room(b.length); this.b.set(b, this.p); this.p += b.length; this.any(v[k]); }
    }
    done() { return this.b.subarray(0, this.p); }
}
const ASCII = /^[\x00-\x7f]*$/, ascii = new Map(), plain = (k) => { let a = ascii.get(k); if (a === undefined) { a = ASCII.test(k); if (ascii.size < 4096) ascii.set(k, a); } return a; };
const order = (a, b) => plain(a) && plain(b) ? a.length - b.length || (a < b ? -1 : a > b ? 1 : 0) : byteOrder(keyBytes(a), keyBytes(b));
export function encode(v, hint = 65536) { const e = new Enc(hint); e.any(v); return e.done(); }

class Dec {
    constructor(b, limits) { this.b = b; this.v = new DataView(b.buffer, b.byteOffset, b.byteLength); this.p = 0; this.depth = limits.depth; this.items = limits.items; this.keys = new Map(); }
    no(why) { throw Error(`${why} at byte ${this.p}`); }
    need(n) { if (n > this.b.length - this.p) this.no('cut off'); }
    arg(info) {
        if (info < 24) return info;
        let n;
        if (info === 24) { this.need(1); n = this.b[this.p++]; if (n < 24) this.no('not shortest'); return n; }
        if (info === 25) { this.need(2); n = this.v.getUint16(this.p); this.p += 2; if (n < 256) this.no('not shortest'); return n; }
        if (info === 26) { this.need(4); n = this.v.getUint32(this.p); this.p += 4; if (n < 65536) this.no('not shortest'); return n; }
        if (info === 27) { this.need(8); const h = this.v.getUint32(this.p); n = h * 4294967296 + this.v.getUint32(this.p + 4); this.p += 8; if (!h) this.no('not shortest'); if (n > Number.MAX_SAFE_INTEGER) this.no('too large'); return n; }
        return this.no('indefinite length or reserved');
    }
    text(n) {
        this.need(n); const b = this.b, p = this.p, e = p + n; this.p = e;
        if (n < 40) { let s = ''; for (let i = p; i < e; i++) { const c = b[i]; if (c > 127) return TD.decode(b.subarray(p, e)); s += String.fromCharCode(c); } return s; }
        return TD.decode(b.subarray(p, e));
    }
    any(depth) {
        if (--this.items < 0) this.no('too many items');
        this.need(1); const at = this.p, h = this.b[this.p++], major = h >> 5, info = h & 31;
        switch (major) {
            case 0: return this.arg(info);
            case 1: { const n = -1 - this.arg(info); if (n < -Number.MAX_SAFE_INTEGER) this.no('too large'); return n; }
            case 2: { const n = this.arg(info); this.need(n); const s = this.b.subarray(this.p, this.p + n); this.p += n; return s; }
            case 3: return this.text(this.arg(info));
            case 4: {
                if (depth >= this.depth) this.no('too deep');
                const n = this.arg(info); this.need(n); const a = []; // each item takes a byte or more, so n cannot lie
                for (let i = 0; i < n; i++) a.push(this.any(depth + 1)); return a;
            }
            case 5: {
                if (depth >= this.depth) this.no('too deep');
                const n = this.arg(info); this.need(n * 2); const o = {}; let last = -1, lastEnd = 0;
                for (let i = 0; i < n; i++) {
                    const from = this.p; this.need(1); const k = this.b[this.p++]; if (k >> 5 !== 3) this.no('key is not text');
                    const key = this.text(this.arg(k & 31));
                    if (i && this.before(last, lastEnd, from, this.p) >= 0) this.no('keys out of order or repeated');
                    last = from; lastEnd = this.p;
                    if (key === '__proto__') this.no('forbidden key');
                    o[key] = this.any(depth + 1);
                }
                return o;
            }
            case 6: {
                const Type = TAGS.get(this.arg(info)); if (!Type) this.no('unknown tag');
                this.need(1); const h2 = this.b[this.p++]; if (h2 >> 5 !== 2) this.no('typed array without bytes');
                const n = this.arg(h2 & 31); this.need(n); if (n % Type.BYTES_PER_ELEMENT) this.no('typed array of a broken length');
                const a = new Type(this.b.slice(this.p, this.p + n).buffer); this.p += n;
                if (Type === Float64Array) for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) this.no('number is not finite');
                return a;
            }
            default: {
                if (info === 20) return false; if (info === 21) return true; if (info === 22) return null;
                let x;
                if (info === 25) { this.need(2); const b = this.v.getUint16(this.p), e = (b >> 10) & 31, m = b & 1023; if (e === 31) this.no('number is not finite'); x = (b & 0x8000 ? -1 : 1) * (e ? (1024 + m) * 2 ** (e - 25) : m * 2 ** -24); this.p += 2; }
                else if (info === 26) { this.need(4); x = this.v.getFloat32(this.p); this.p += 4; if (half(x) >= 0) this.no('not shortest'); }
                else if (info === 27) { this.need(8); x = this.v.getFloat64(this.p); this.p += 8; if (Math.fround(x) === x) this.no('not shortest'); }
                else this.p = at, this.no('unknown simple value');
                if (!Number.isFinite(x)) this.no('number is not finite');
                if (Number.isSafeInteger(x) && !Object.is(x, -0)) this.no('whole number as float');
                return x;
            }
        }
    }
    before(a, aEnd, b, bEnd) { const B = this.b, n = Math.min(aEnd - a, bEnd - b); for (let i = 0; i < n; i++) { const d = B[a + i] - B[b + i]; if (d) return d; } return (aEnd - a) - (bEnd - b); }
}
export function decode(b, limits = { depth: 32, items: 5e7 }) { const d = new Dec(b, limits), v = d.any(0); if (d.p !== b.length) d.no('bytes left over'); return v; }
