// node relay.mjs: a simulation, no kernel. A relay accepts a commit only if it was made on the newest one.
// Each person commits at random moments (exponential, mean `every`), sees the relay's news after `lag` s, and needs `work` s to apply news before sending again.
// rule "race": a refused person tries again. rule "turn": the relay keeps the next place for the first person it refused, for up to `turn` s.
function run({ people, seconds, rule, turn = 2, seed = 1 }) {
  let s = seed; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32; const exp = (m) => -Math.log(1 - rnd()) * m;
  const q = []; const at = (t, f) => { let i = q.length; q.push(null); while (i > 0 && q[i - 1].t > t) { q[i] = q[i - 1]; i--; } q[i] = { t, f }; };
  let head = 0, hold = null; const P = people.map((p, i) => ({ ...p, i, known: 0, waiting: [], busy: false, waits: [], tries: [] })); const parked = [];
  const news = (n, t) => { for (const p of P) at(t + p.lag, (u) => { p.known = Math.max(p.known, n); }); };
  function arrive(p, base, tries, t) {
    if (hold && hold.p !== p && t < hold.until) { parked.push([p, base, tries]); return; }
    if (hold && t >= hold.until) hold = null;
    if (base === head) { head++; news(head, t); hold = null; at(t + p.lag, (u) => { const start = p.waiting.shift(); p.waits.push(u - start); p.tries.push(tries); p.known = Math.max(p.known, head); p.busy = false; pump(p, u); }); const next = parked.splice(0); for (const [a, b, c] of next) arrive(a, b, c, t); }
    else { if (rule === 'turn' && !hold) hold = { p, until: t + turn }; const h = head; at(t + p.lag + p.work, (u) => { p.known = Math.max(p.known, h); send(p, tries + 1, u); }); }
  }
  function send(p, tries, t) { const base = p.known; at(t + p.lag, (u) => arrive(p, base, tries, u)); }
  function pump(p, t) { if (p.busy || !p.waiting.length) return; p.busy = true; send(p, 1, t); }
  const edit = (p) => (t) => { if (t > seconds) return; p.waiting.push(t); pump(p, t); at(t + exp(p.every), edit(p)); }; for (const p of P) at(exp(p.every), edit(p));
  let guard = 0; while (q.length && guard++ < 5e6) { const e = q.shift(); if (e.t > seconds * 1.5) break; e.f(e.t); }
  return P.map((p) => { const w = [...p.waits].sort((a, b) => a - b), tr = p.tries; return { who: p.name, commits: tr.length, unsent: p.waiting.length, 'sent twice or more %': +(100 * tr.filter((x) => x > 1).length / (tr.length || 1)).toFixed(1), 'most tries': Math.max(0, ...tr), 'median wait s': +(w[w.length >> 1] ?? NaN).toFixed(2), '99th s': +(w[Math.floor(w.length * 0.99)] ?? NaN).toFixed(2), 'longest s': +(w.at(-1) ?? NaN).toFixed(2) }; });
}
const person = (name, every = 5, lag = 0.05, work = 0.1) => ({ name, every, lag, work });
const show = (title, r) => { console.log('\n' + title); console.table(r); };
const five = Array.from({ length: 5 }, (_, i) => person('p' + (i + 1)));
show('five people, one commit each 5 s, 0.1 s round trip, 0.1 s to apply; race', run({ people: five, seconds: 7200, rule: 'race' }));
show('the same; turn', run({ people: five, seconds: 7200, rule: 'turn' }));
const slow = [person('far, slow to merge', 5, 0.15, 1.5), person('agent, 10 commits a second', 0.1, 0.01, 0.02)];
show('one person far away whose merge takes 1.5 s, beside an agent close to the relay; race', run({ people: slow, seconds: 1800, rule: 'race' }));
show('the same; turn', run({ people: slow, seconds: 1800, rule: 'turn' }));
