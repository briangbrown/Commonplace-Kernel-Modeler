// Parse-only check of the Mermaid blocks in a Markdown file, in plain Node (no browser).
// Usage: node parse.mjs <file.md>
import { readFileSync } from 'node:fs';
const file = process.argv[2];
const text = readFileSync(file, 'utf8');
const blocks = [...text.matchAll(/^```mermaid\n([\s\S]*?)^```/gm)].map(m => m[1]);
console.log('mermaid blocks found:', blocks.length);
let mermaid;
try { mermaid = (await import('mermaid')).default; }
catch (e) { console.log('IMPORT FAILED:', String(e && e.message || e).split('\n')[0]); process.exit(2); }
let bad = 0;
for (const [i, b] of blocks.entries()) {
    try {
        const r = await mermaid.parse(b);
        console.log(`block ${i + 1}: parses`, JSON.stringify(r).slice(0, 120));
    } catch (e) { bad++; console.log(`block ${i + 1}: FAILS:`, String(e && e.message || e).split('\n').slice(0, 4).join(' / ')); }
}
// negative control: a deliberately broken diagram must fail
try { await mermaid.parse('flowchart LR\n    A[unclosed --> B\n'); console.log('negative control: PARSED (check is not trustworthy)'); }
catch (e) { console.log('negative control: fails as it should'); }
process.exit(bad ? 1 : 0);
