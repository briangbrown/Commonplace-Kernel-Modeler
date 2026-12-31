import { parseValue, formatLength, UNITS } from './grammar.mjs';
import { readFileSync } from 'node:fs';
const src = readFileSync(process.env.PLUMBLINE + '/app.js', 'utf8');
const a = src.indexOf('function parseLength('), b = src.indexOf('function formatLength(');
const old = new Function('FT', 'IN', 'state', src.slice(a, b) + '; return parseLength;')(0.3048, 0.0254, { units: 'ftin' });
const FT = 0.3048, IN = 0.0254;
const C = (length, decimal = '.', precision = 4) => ({ length, decimal, precision });
let bad = 0, rows = 0;
const near = (x, y) => (x === null || y === null ? x === y : Math.abs(x - y) < 1e-12 * Math.max(1, Math.abs(y)));
function row(text, accepts, ctx, want) {
  rows++;
  const r = parseValue(text, accepts, ctx);
  let got = r.ok ? (r.value.meters ?? r.value.radians ?? r.value.factor ?? (r.value.mode + r.value.count)) : r.code;
  const ok = typeof want === 'string' ? got === want : Array.isArray(want) ? Array.isArray(got) && got.length === want.length && got.every((g, i) => near(g, want[i])) : typeof got === 'number' && near(got, want);
  if (!ok) { bad++; console.log('BAD', JSON.stringify(text), accepts.join(), ctx.length + ctx.decimal, 'got', got, 'want', want); }
}
const L = ['length'], P = ['pair'], fi = C('ftin'), m = C('m'), mm = C('mm'), mc = C('m', ',');
for (const [t, w] of [[`12'6"`, 12.5 * FT], [`5' 3 1/2"`, 63.5 * IN], [`5'3`, 63 * IN], [`1.5'`, 1.5 * FT], ['6 1/2', 6.5 * IN], ['1/2', .5 * IN], ['12ft', 12 * FT], ['6 in', 6 * IN], ['2.4m', 2.4], ['300mm', .3],
  [`12'-6"`, 12.5 * FT], [`12'-6 1/2"`, 150.5 * IN], [`6-1/2"`, 6.5 * IN], [`10'+6"`, 10.5 * FT], ['12 ft 6 in', 12.5 * FT], ['12ft 6in', 12.5 * FT], ['8ft6in', 8.5 * FT], ['12’6”', 12.5 * FT], ['12′ 6″', 12.5 * FT], ['3m 20cm', 3.2], ['2,4m', 2.4],
  [`5'-3 1/2"`, 63.5 * IN], ['1/2in', .5 * IN], ['1 1/2 in', 1.5 * IN], [`5''`, 5 * IN], ['5.', 5 * IN], ['+5', 5 * IN], [`-5'-6"`, -66 * IN], ['6½"', 6.5 * IN], [`12'-6`, 12.5 * FT], ["1 1/2'", 1.5 * FT], ['~5\'', 5 * FT],
  ['12-6', 'value.format'], ['2+3', 'value.format'], ['3m20', 'value.format'], [`6"5'`, 'value.format'], ['1,200', 'value.ambiguous'], ['9'.repeat(60), 'value.too-large'], ['9999999999', 'value.too-large'], ['1/0', 'value.format'], ['abc', 'value.format']]) row(t, L, fi, w);
for (const [t, w] of [['1/2', 'value.needs-unit'], ['3 1/2', 'value.needs-unit'], ['3 1/2"', 3.5 * IN], ['2,4', 2.4], ['1,5m', 1.5], ['2.4', 2.4]]) row(t, L, m, w);
for (const [t, w] of [['1,200', 1.2], ['1.200', 'value.ambiguous'], ['2.4', 2.4], ['2,4', 2.4], [',5', .5]]) row(t, L, mc, w);
for (const [t, w] of [['8,10', [8, 10]], ['8;10', [8, 10]], ['8x10', [8, 10]], ['2,4;3,5', [2.4, 3.5]], ['2.4;3.5', [2.4, 3.5]], ['2.4,3.5', [2.4, 3.5]], ["20',14'", [20 * FT, 14 * FT]], ["8'x10'", [8 * FT, 10 * FT]], ['3,5,2', 'value.too-many'], ['1,5m', 'value.needs-unit'], ["8',10", 'value.needs-unit'], [',10', [null, 10]], ['8,', [8, null]], ['8', [8]]]) row(t, P, m, w);
for (const [t, w] of [['8,10', [8.1]], ['8;10', [8, 10]], ['8x10', [8, 10]], ['2,4;3,5', [2.4, 3.5]], ["20',14'", [20 * FT, 14 * FT]], ['3,5,2', 'value.format'], ['1,5m', [1.5]], ['2,4x3', [2.4, 3]]]) row(t, P, mc, w);
row('5x', ['length', 'count', 'point'], m, 'repeat5'); row('/5', ['length', 'count', 'point'], m, 'divide5'); row('[1,2,3]', ['length', 'count', 'point'], m, [1, 2, 3]); row('<1,5;2;0>', ['length', 'count', 'point'], mc, [1.5, 2, 0]); row("[3',0,0]", ['point'], m, [3 * FT, 0, 0]);
row('6:12', ['angle', 'count'], m, Math.atan(.5)); row('45°', ['angle', 'count'], m, Math.PI / 4); row('90', ['angle', 'count'], m, Math.PI / 2); row('2', ['factor', 'length'], m, 2); row("10'", ['factor', 'length'], m, 10 * FT);
console.log('table rows', rows, 'bad', bad);

// Every string of up to 5 tokens: does any string accepted today get a different size?
const T = ['5', '12', '.5', '1/2', '1', ' ', "'", '"', '-', '/', 'm', 'ft', 'in', 'mm', ',', '.'];
let n = 0, both = 0, diff = 0, nowRefused = {}, gained = 0;
for (const u of ['ftin', 'm', 'mm']) (function rec(s, d) {
  if (s) { n++; const o = old(s, u), r = parseValue(s, L, C(u)); if (o !== null && isFinite(o)) { if (r.ok) { both++; if (!near(r.value.meters, o)) { if (diff++ < 8) console.log('DIFF', u, JSON.stringify(s), o, r.value.meters); } } else { (nowRefused[r.code] ??= []).push(u + ' ' + s); } } else if (r.ok) gained++; }
  if (d) for (const t of T) rec(s + t, d - 1);
})('', 5);
console.log('strings', n, 'accepted by both', both, 'different size', diff, 'newly accepted', gained, 'now refused', Object.fromEntries(Object.entries(nowRefused).map(([k, v]) => [k, [v.length, v.slice(0, 6)]])));

// Two kinds of one tool must never both accept a string.
let two = 0, tried = 0; const T2 = ['5', '12', '1/2', ' ', "'", 'x', '/', ':', ',', ';', '[', ']', 'm', '*', '-'];
for (const acc of [['length', 'count', 'point'], ['angle', 'count'], ['factor', 'length'], ['pair'], ['length', 'point']]) for (const dec of ['.', ',']) (function rec(s, d) { if (s) { tried++; const r = parseValue(s, acc, C('m', dec)); if (r.code === 'TWO-READINGS') { if (two++ < 5) console.log('TWO', acc, s); } } if (d) for (const t of T2) rec(s + t, d - 1); })('', 5);
console.log('kind check strings', tried, 'two readings', two);

// Printed text reads back to the same printed text.
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
let trips = 0, fail = 0, marked = 0;
for (const length of Object.keys(UNITS)) for (const decimal of ['.', ',']) for (let precision = 0; precision <= 6; precision++) for (let i = 0; i < 2000; i++) {
  const v = (rnd() - .3) * 10 ** (rnd() * 6 - 3); const ctx = { length, decimal, precision }; const t = formatLength(v, ctx); const r = parseValue(t, L, ctx); trips++;
  if (t[0] === '~') marked++;
  if (!r.ok || formatLength(r.value.meters, ctx) !== t.replace(/^~/, '')) { if (fail++ < 8) console.log('TRIP', length, decimal, precision, v, t, r); }
}
console.log('round trips', trips, 'fail', fail, 'marked', marked);
const t0 = performance.now(); for (let i = 0; i < 100000; i++) parseValue(`12'-6 1/2"`, ['length', 'count', 'point'], fi); console.log('us per parse', ((performance.now() - t0) / 100).toFixed(2));
// Locale facts
const mark = (l) => new Intl.NumberFormat(l).formatToParts(1.5).find((p) => p.type === 'decimal').value;
console.log(Object.fromEntries(['en-US', 'en-GB', 'de', 'de-CH', 'fr', 'fr-CA', 'es-ES', 'es-MX', 'pt-BR', 'en-ZA', 'sv', 'ja'].map((l) => [l, mark(l) + new Intl.Locale(l).maximize().region])), new Intl.Locale('en').maximize().region, Math.fround(10000) , 2 ** (13 - 23), 2 ** (14 - 23));
