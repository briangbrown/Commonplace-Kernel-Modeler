// Read-only counts for the DOCS review: acceptance groups, longest uncommented blocks,
// message lengths, the console/test interface. Launches nothing. Usage: node census.mjs
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = process.env.PLUMBLINE;
const app = fs.readFileSync(`${ROOT}/app.js`, 'utf8').split('\n');
const tests = fs.readFileSync(`${ROOT}/tests/acceptance.mjs`, 'utf8').split('\n');

console.log('== acceptance groups (static count of call sites) ==');
let cur = null; const groups = [];
tests.forEach((l, i) => {
    const m = l.match(/^await run\((\d+), '([^']*)'/);
    if (m) { cur = { id: +m[1], title: m[2], line: i + 1, checks: 0, direct: 0, ui: 0 }; groups.push(cur); }
    if (!cur) return;
    cur.checks += (l.match(/\bcheck\(/g) || []).length;
    cur.direct += (l.match(/\bops\.\w+\(|K\.draw\.|plumbline\.openText|plumbline\.exportText|plumbline\.commands\.new\(\)/g) || []).length;
    cur.ui += (l.match(/await (click|hover|type|tool|key)\(|page\.mouse\.|page\.keyboard\.|page\.click\(|page\.selectOption\(|touch\(/g) || []).length;
});
for (const g of groups) console.log(`  ${String(g.id).padStart(2)}  line ${String(g.line).padStart(3)}  checks ${String(g.checks).padStart(2)}  pointer/keyboard calls ${String(g.ui).padStart(3)}  direct API calls ${String(g.direct).padStart(2)}  ${g.title}`);
console.log(`  total check() call sites: ${groups.reduce((n, g) => n + g.checks, 0)}; direct API calls: ${groups.reduce((n, g) => n + g.direct, 0)}; groups with none: ${groups.filter((g) => !g.direct).map((g) => g.id).join(',')}`);
console.log(`  comment lines in the test file: ${tests.filter((l) => /^\s*\/\/ /.test(l) || /\s\/\/ /.test(l)).length} of ${tests.length - 1}`);
const used = new Set(tests.flatMap((l) => [...l.matchAll(/plumbline\.([a-zA-Z]+)/g)].map((m) => m[1])));
console.log(`  window.plumbline members named in the test file: ${used.size} (${[...used].sort().join(' ')})`);

console.log('\n== window.plumbline members ==');
const from = app.findIndex((l) => l.startsWith('window.plumbline = {')), to = app.findIndex((l, i) => i > from && l.startsWith('};'));
const body = app.slice(from, to + 1).join('\n'); const inner = body.slice(body.indexOf('{') + 1, body.lastIndexOf('}'));
const top = []; let d = 0, buf = '';
for (const ch of inner) { if ('({['.includes(ch)) d++; if (')}]'.includes(ch)) d--; if (ch === ',' && d === 0) { top.push(buf.trim()); buf = ''; } else buf += ch; }
if (buf.trim()) top.push(buf.trim());
const names = top.map((t) => t.match(/^([A-Za-z_]+)/)?.[1]).filter(Boolean);
console.log(`  app.js:${from + 1}-${to + 1}: ${names.length} members: ${names.join(' ')}`);

console.log('\n== longest top-level blocks in app.js and the comment lines inside them ==');
const out = [];
for (let i = 0; i < app.length; i++) {
    if (!/^(async function|function|const|tools\.[a-z]+ =)/.test(app[i]) || !/\{\s*$/.test(app[i])) continue;
    let depth = 0, j = i;
    for (; j < app.length; j++) {
        for (const c of app[j].replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`/g, '')) { if (c === '{') depth++; else if (c === '}') depth--; }
        if (depth <= 0) break;
    }
    const inside = app.slice(i + 1, j);
    out.push({ line: i + 1, len: j - i + 1, comments: inside.filter((l) => /^\s*(\/\/|\/\*\*?|\*)/.test(l)).length, head: app[i].slice(0, 64) });
    i = j;
}
out.sort((a, b) => b.len - a.len);
for (const o of out.slice(0, 12)) console.log(`  app.js:${String(o.line).padEnd(5)} ${String(o.len).padStart(4)} lines, ${String(o.comments).padStart(2)} comment lines   ${o.head}`);

console.log('\n== message lengths (plain literals only) ==');
const inv = JSON.parse(execFileSync('node', [path.join(here, 'inventory.mjs'), '--json'], { encoding: 'utf8', maxBuffer: 1e8 }));
const lit = (a) => (a.match(/^'((?:[^'\\]|\\.)*)'/) || [])[1];
const refusals = inv.refusals.map((x) => ({ line: x.line, t: lit(x.arg) })).filter((x) => x.t);
const statuses = inv.status.map((x) => ({ line: x.line, t: lit(x.arg) })).filter((x) => x.t);
const longest = (a) => [...a].sort((x, y) => y.t.length - x.t.length).slice(0, 3).map((x) => `${x.t.length}@${x.line}`).join(', ');
console.log(`  refusal literals ${refusals.length}: longest ${longest(refusals)}`);
console.log(`  status literals ${statuses.length}: longest ${longest(statuses)}`);
const all = [...refusals.map((x) => x.t), ...statuses.map((x) => x.t), ...inv.notes.map((x) => x.text)];
const count = {}; for (const t of all) count[t] = (count[t] || 0) + 1;
console.log(`  repeated literals: ${Object.entries(count).filter(([, v]) => v > 1).map(([k, v]) => `${v}x "${k}"`).join(' | ')}`);
const shown = inv.tools.map((t) => t.shownChars).sort((a, b) => a - b);
console.log(`  hint length as shown: min ${shown[0]}, median ${(shown[7] + shown[8]) / 2}, max ${shown[15]}; over 100: ${shown.filter((n) => n > 100).length}; over 160: ${shown.filter((n) => n > 160).length} of ${shown.length}`);
