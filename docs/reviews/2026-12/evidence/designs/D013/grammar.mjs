// Prototype of the grammar proposed in D013. Not product code.
const FT = 0.3048, IN = 0.0254;
export const UNITS = {
  ftin: { bare: IN, imperial: true, frac: true }, in: { bare: IN, imperial: true, frac: true }, ft: { bare: FT, imperial: true },
  m: { bare: 1, suffix: ' m', keep: true }, cm: { bare: 0.01, suffix: ' cm' }, mm: { bare: 0.001, suffix: ' mm' },
};
export const MAX = 10000;
const no = (code) => ({ ok: false, code });
const yes = (value) => ({ ok: true, value });
const VULGAR = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' };
export function normalize(t) {
  return t.replace(/[½¼¾⅛⅜⅝⅞]/g, (c) => ' ' + VULGAR[c]).replace(/[\u2018\u2019\u2032]/g, "'").replace(/[\u201c\u201d\u2033]/g, '"')
    .replace(/''/g, '"').replace(/[\u2010-\u2013\u2212]/g, '-').replace(/[\u00a0\u2009\u202f]/g, ' ').replace(/×/g, 'x').toLowerCase().trim();
}
// One length. dec: which marks are decimal here ('.' always, ',' when the caller says so); own: the user's own decimal mark.
export function length(text, ctx, comma) {
  let s = text.trim().replace(/^~\s*/, '');
  if (!s) return no('value.empty');
  const tok = []; let i = 0;
  while (i < s.length) {
    const r = s.slice(i);
    let m;
    if ((m = /^\s+/.exec(r))) { tok.push({ t: 'sp' }); }
    else if ((m = /^(?:\d+(?:[.,]\d*)?|[.,]\d+)/.exec(r))) {
      const mark = /[.,]/.exec(m[0])?.[0];
      if (mark === ',' && !comma) return no('value.format');
      if (mark && mark !== ctx.decimal && /^\d{1,3}[.,]\d{3}$/.test(m[0])) return no('value.ambiguous');
      tok.push({ t: 'n', v: parseFloat(m[0].replace(',', '.')), int: !mark });
    }
    else if ((m = /^(mm|cm|m|feet|foot|ft|inches|inch|in|'|")/.exec(r))) tok.push({ t: 'u', v: { "'": 'ft', feet: 'ft', foot: 'ft', '"': 'in', inch: 'in', inches: 'in' }[m[0]] || m[0] });
    else if ((m = /^[-+/]/.exec(r))) tok.push({ t: m[0] });
    else return no('value.format');
    i += m[0].length;
  }
  let sign = 1, k = 0;
  if (tok[k]?.t === '-' || tok[k]?.t === '+') { sign = tok[k].t === '-' ? -1 : 1; k++; }
  while (tok[k]?.t === 'sp') k++;
  const terms = [];            // { v, u|null, frac }
  let joined = false;
  while (k < tok.length) {
    // number: n | n/n | n [sp|-] n/n
    const a = tok[k]; if (a?.t !== 'n') return no('value.format');
    let v = a.v, frac = false; k++;
    const fracAt = (p) => tok[p]?.t === 'n' && tok[p].int && tok[p + 1]?.t === '/' && tok[p + 2]?.t === 'n' && tok[p + 2].int && tok[p + 2].v > 0;
    if (tok[k]?.t === '/') { if (!fracAt(k - 1)) return no('value.format'); v = a.v / tok[k + 1].v; frac = true; k += 2; }
    else if (a.int) { let p = k; while (tok[p]?.t === 'sp') p++; if (tok[p]?.t === '-') p++; if (p > k && fracAt(p)) { v += tok[p].v / tok[p + 2].v; frac = true; k = p + 3; } }
    let p = k; while (tok[p]?.t === 'sp') p++;
    let u = null; if (tok[p]?.t === 'u') { u = tok[p].v; k = p + 1; }
    terms.push({ v, u, frac });
    let sawSpace = false; while (tok[k]?.t === 'sp') { k++; sawSpace = true; }
    if (k >= tok.length) break;
    if (tok[k].t === '-' || tok[k].t === '+') { k++; joined = true; while (tok[k]?.t === 'sp') k++; if (k >= tok.length || u !== 'ft') return no('value.format'); }
    else if (!u) return no('value.format');
  }
  if (!terms.length) return no('value.format');
  const F = { m: 1, cm: 0.01, mm: 0.001, ft: FT, in: IN }, imp = (u) => u === 'ft' || u === 'in';
  let sum = 0;
  if (terms.length === 1) {
    const t = terms[0];
    if (t.frac && (t.u ? !imp(t.u) : !UNITS[ctx.length].imperial)) return no('value.needs-unit');
    sum = t.v * (t.u ? F[t.u] : UNITS[ctx.length].bare);
  } else {
    if (terms[0].u === 'ft') {
      if (terms.length !== 2 || !(terms[1].u === 'in' || terms[1].u === null)) return no('value.format');
      sum = terms[0].v * FT + terms[1].v * IN;
    } else {
      let last = Infinity;
      for (const t of terms) { if (!t.u || imp(t.u) || t.frac || F[t.u] >= last) return no('value.format'); last = F[t.u]; sum += t.v * last; }
    }
  }
  if (!Number.isFinite(sum) || Math.abs(sum) > MAX) return no('value.too-large');
  return yes({ kind: 'length', meters: sign * sum, bare: terms.every((t) => !t.u) });
}
export function parts(s, ctx, n) {
  let bits, comma = true;
  if (/[;x]/.test(s)) bits = s.split(/[;x]/);
  else if (ctx.decimal === ',') { bits = s.split(/(?<!\d),|,(?!\d)/); }
  else { bits = s.split(','); comma = false; }
  if (bits.length > n) return no('value.too-many');
  const out = bits.map((b) => (b.trim() ? length(b, ctx, comma) : null));
  const bad = out.find((o) => o && !o.ok); if (bad) return bad;
  const given = out.filter((o) => o && o.value.meters !== 0);
  if (given.some((o) => o.value.bare) && given.some((o) => !o.value.bare)) return no('value.needs-unit');
  return yes(out.map((o) => (o ? o.value.meters : null)));
}
export function parseValue(text, accepts, ctx) {
  const s = normalize(text); if (!s || s.length > 64) return no('value.format');
  let first = null; const hits = [];
  const take = (r) => { if (r.ok) hits.push(r.value); else if (r.code !== 'value.format' || !first) first = first && first !== 'value.format' ? first : r.code; };
  const num = (t) => { const m = /^[-+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.exec(t.trim()); if (!m) return null; if (/^[-+]?\d{1,3}[.,]\d{3}$/.test(m[0]) && !m[0].includes(ctx.decimal)) return 'amb'; return parseFloat(m[0].replace(',', '.')); };
  for (const k of accepts) {
    if (k === 'length') { const r = length(s, ctx, true); if (r.ok && accepts.includes('factor') && r.value.bare) continue; take(r); }
    if (k === 'pair') { const r = parts(s, ctx, 2); take(r.ok ? yes({ kind: 'pair', meters: r.value }) : r); }
    if (k === 'point') { const m = /^([[<])(.*)([\]>])$/.exec(s); if (!m || (m[1] === '[') !== (m[3] === ']')) { take(no('value.format')); continue; } const r = parts(m[2], ctx, 3); take(r.ok && r.value.length === 3 && !r.value.includes(null) ? yes({ kind: 'point', frame: m[1] === '[' ? 'absolute' : 'relative', meters: r.value }) : r.ok ? no('value.format') : r); }
    if (k === 'angle') { const q = s.split(':'); if (q.length === 2) { const a = num(q[0]), b = num(q[1]); take(typeof a === 'number' && typeof b === 'number' && b > 0 ? yes({ kind: 'angle', radians: Math.atan(a / b) }) : no('value.format')); } else { const v = num(s.replace(/\s*°$/, '')); take(v === 'amb' ? no('value.ambiguous') : v === null ? no('value.format') : yes({ kind: 'angle', radians: v * Math.PI / 180 })); } }
    if (k === 'factor') { const v = num(s); take(v === 'amb' ? no('value.ambiguous') : v === null || !(v > 0) ? no('value.format') : yes({ kind: 'factor', factor: v })); }
    if (k === 'count') { const m = /^(?:(\d+)\s*[x*]|[x*]\s*(\d+))$/.exec(s), d = /^(?:\/\s*(\d+)|(\d+)\s*\/)$/.exec(s); const n = +(m?.[1] || m?.[2] || d?.[1] || d?.[2] || 0); take(n >= 1 && n <= 500 ? yes({ kind: 'count', mode: m ? 'repeat' : 'divide', count: n }) : no('value.format')); }
  }
  if (hits.length > 1) return { ok: false, code: 'TWO-READINGS', hits };
  return hits.length ? yes(hits[0]) : no(first || 'value.format');
}
export function formatLength(meters, ctx, mark = true) {
  const u = UNITS[ctx.length], n = ctx.precision, a = Math.abs(meters);
  let text, shown;
  if (u.frac) {
    const d = 2 ** n; let k = Math.round(a / IN * d); shown = k / d * IN;
    const feet = ctx.length === 'ftin' ? Math.floor(k / (12 * d)) : 0; k -= feet * 12 * d;
    const inch = Math.floor(k / d); let num = k - inch * d, den = d; while (num && num % 2 === 0) { num /= 2; den /= 2; }
    const fr = num ? `${num}/${den}` : '', ip = inch || fr ? `${inch || ''}${inch && fr ? ' ' : ''}${fr}"` : '';
    text = feet ? `${feet}'${ip ? ' ' + ip : ''}` : ip || '0"';
  } else {
    const f = ctx.length === 'ft' ? FT : u.bare; let t = (a / f).toFixed(n); shown = +t * f;
    if (!u.keep && ctx.length !== 'ft' && t.includes('.')) t = t.replace(/\.?0+$/, '');
    text = t.replace('.', ctx.decimal) + (u.suffix || ' ft');
  }
  const neg = meters < 0 && shown > 0 ? '-' : '';
  return (mark && Math.abs(shown - a) > 1e-6 ? '~' : '') + neg + text;
}
