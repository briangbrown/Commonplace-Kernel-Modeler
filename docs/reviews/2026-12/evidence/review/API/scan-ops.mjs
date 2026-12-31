// Static scan of app.js: for each member of `ops` (lines 361-591), which pieces of live UI
// state or display it reads or writes, directly.   node scan-ops.mjs
import fs from 'node:fs';
const src = fs.readFileSync(process.env.PLUMBLINE + '/app.js', 'utf8').split('\n');
const start = src.findIndex((l) => l.startsWith('const ops = {')), end = src.findIndex((l, i) => i > start && l === '};');
const members = [];
for (let i = start + 1; i < end; i++) {
    const m = src[i].match(/^    ([a-zA-Z]+)\(([^)]*)\) \{/);
    if (m) members.push({ name: m[1], params: m[2], line: i + 1 });
}
members.forEach((m, k) => { m.end = (members[k + 1]?.line ?? end + 1) - 1; m.body = src.slice(m.line - 1, m.end).join('\n'); });
const probes = { 'ctx()': /\bctx\(\)/g, selection: /\bselection\b|clearSelection\(/g, 'state.': /\bstate\./g, setStatus: /setStatus\(/g, 'doc.': /\bdoc\./g, 'defOf(': /defOf\(/g,
    'THREE (M4/V3)': /\bnew M4\(|\.clone\(\)\.multiply|\.transformDirection|\bvec\(|\bV3\b/g, transact: /transact\(/g, 'tx.k (kernel steps)': /tx\.k\(/g, 'tx.app (app steps)': /tx\.app\(|addInstance\(|removeInstance\(|addDef\(|tx\.setColors|groupFrom\(/g, 'tx.note': /tx\.note\(/g };
const rows = members.map((m) => ({ op: m.name, lines: `${m.line}-${m.end}`, params: m.params, ...Object.fromEntries(Object.entries(probes).map(([k, re]) => [k, (m.body.match(re) || []).length])) }));
console.log(JSON.stringify({ opsAt: [start + 1, end + 1], count: members.length }));
for (const r of rows) console.log(JSON.stringify(r));
// The shared runner every op goes through.
const fn = (name) => { const a = src.findIndex((l) => l.startsWith(`function ${name}(`)); let b = a; while (src[b] !== '}') b++; return { at: [a + 1, b + 1], body: src.slice(a, b + 1).join('\n') }; };
for (const name of ['transact', 'undoAction', 'redoAction', 'exportText', 'openText', 'serializeDoc', 'deserializeDoc']) {
    const f = fn(name);
    console.log(JSON.stringify({ fn: name, lines: f.at.join('-'), setStatus: (f.body.match(/setStatus\(/g) || []).length, syncView: (f.body.match(/syncView\(/g) || []).length, clearPreview: (f.body.match(/clearPreview\(/g) || []).length,
        activeTool: (f.body.match(/activeTool\(/g) || []).length, dom: (f.body.match(/\$\(/g) || []).length, state: (f.body.match(/\bstate\./g) || []).length, selection: (f.body.match(/\bselection\b/g) || []).length, placements: (f.body.match(/\bplacements\b/g) || []).length, ctx: (f.body.match(/\bctx\(\)/g) || []).length }));
}
