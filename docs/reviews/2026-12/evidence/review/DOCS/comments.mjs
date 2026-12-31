// Comment and readability census of app.js and the other hand-written sources. Static; reads only.
import fs from 'node:fs';
const ROOT = process.env.PLUMBLINE;
const census = (rel) => {
    const src = fs.readFileSync(`${ROOT}/${rel}`, 'utf8');
    const lines = src.split('\n');
    const len = lines.map((l) => l.length);
    const sorted = [...len].sort((a, b) => a - b);
    const pct = (p) => sorted[Math.floor((sorted.length - 1) * p)];
    const blockDoc = (src.match(/\/\*\*[\s\S]*?\*\//g) || []);
    const lineComments = lines.filter((l) => /(^|\s)\/\/ /.test(l) && !/https?:\/\//.test(l.split('//')[0] + '//')).length;
    const banners = lines.filter((l) => /^\/\* ─+ .* ─+ \*\/$/.test(l) || /^\/\* ── .* ── \*\/$/.test(l)).length;
    // named function declarations and whether the line above ends a doc comment
    const decl = []; 
    lines.forEach((l, i) => {
        const m = l.match(/^(?:async )?function (\w+)\(/) || l.match(/^const (\w+) = (?:async )?\(.*\) =>/) || l.match(/^const (\w+) = (?:async )?\w+ =>/) || l.match(/^class (\w+)/);
        if (m) { let j = i - 1; const prev = lines[j] || ''; decl.push({ name: m[1], line: i + 1, doc: /\*\/\s*$/.test(prev) && (/^\s*\/\*\*/.test(prev) || lines.slice(Math.max(0, j - 6), j + 1).some((x) => /^\s*\/\*\*/.test(x))) }); }
    });
    const methods = []; // object-literal and class methods at 4-space indent
    lines.forEach((l, i) => { const m = l.match(/^    (?:async )?(\w+)\((.*)\) \{/); if (m && !['if', 'for', 'while', 'switch', 'catch', 'function'].includes(m[1])) { const prev = lines[i - 1] || ''; methods.push({ name: m[1], line: i + 1, doc: /\*\/\s*$/.test(prev) }); } });
    return {
        file: rel, lines: lines.length, chars: src.length,
        maxLine: Math.max(...len), over120: len.filter((n) => n > 120).length, over160: len.filter((n) => n > 160).length, over200: len.filter((n) => n > 200).length,
        medianLine: pct(0.5), p90Line: pct(0.9),
        docBlocks: blockDoc.length, docBlocksWithTags: blockDoc.filter((b) => /@(param|returns?|type|typedef|throws|example)\b/.test(b)).length,
        lineComments, banners,
        topLevel: decl.length, topLevelDocumented: decl.filter((d) => d.doc).length,
        methods: methods.length, methodsDocumented: methods.filter((d) => d.doc).length,
        undocumentedTopLevel: decl.filter((d) => !d.doc).map((d) => `${d.name}@${d.line}`),
        workaroundMarks: lines.map((l, i) => ({ i: i + 1, m: l.match(/[Ww]orkarounds? (\d)(?: and (\d))?/) })).filter((x) => x.m).map((x) => ({ line: x.i, n: [x.m[1], x.m[2]].filter(Boolean).join('+') })),
        todo: lines.filter((l) => /\b(TODO|FIXME|HACK|XXX)\b/.test(l)).length,
        tsCheck: /@ts-check/.test(src),
        longest: lines.map((l, i) => ({ i: i + 1, n: l.length })).sort((a, b) => b.n - a.n).slice(0, 5),
    };
};
const files = ['app.js', 'index.html', 'tests/acceptance.mjs', 'build/site.mjs', 'build/vendor-entry.js', '_headers', 'wrangler.toml', 'README.md'];
for (const f of files) {
    const c = census(f);
    if (f === 'app.js' || f === 'tests/acceptance.mjs') {
        console.log(`\n== ${f}: ${c.lines} lines, ${c.chars} chars`);
        console.log(`   line length: median ${c.medianLine}, p90 ${c.p90Line}, max ${c.maxLine}; >120: ${c.over120}, >160: ${c.over160}, >200: ${c.over200}; longest: ${c.longest.map((x) => `${x.n}@${x.i}`).join(', ')}`);
        console.log(`   /** */ blocks: ${c.docBlocks} (with @param/@returns/@type tags: ${c.docBlocksWithTags}); // comment lines: ${c.lineComments}; section banners: ${c.banners}; TODO/FIXME: ${c.todo}; @ts-check: ${c.tsCheck}`);
        console.log(`   top-level functions/consts/classes: ${c.topLevel}, with a doc comment directly above: ${c.topLevelDocumented} (${(100 * c.topLevelDocumented / c.topLevel).toFixed(0)}%)`);
        console.log(`   4-space-indent methods: ${c.methods}, with a doc comment above: ${c.methodsDocumented}`);
        console.log(`   workaround marks: ${c.workaroundMarks.map((w) => `#${w.n}@${w.line}`).join(' ')}`);
        if (f === 'app.js') console.log(`   undocumented top-level (first 60): ${c.undocumentedTopLevel.slice(0, 60).join(' ')}`);
    } else console.log(`\n== ${f}: ${c.lines} lines; // comments ${c.lineComments}; max line ${c.maxLine}`);
}
