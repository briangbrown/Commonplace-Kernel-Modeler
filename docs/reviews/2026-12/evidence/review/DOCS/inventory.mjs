// Static inventory of everything the running app tells its user.
// Reads app.js and index.html as text; launches nothing. Usage: node inventory.mjs [--json]
import fs from 'node:fs';
const ROOT = process.env.PLUMBLINE;
const app = fs.readFileSync(`${ROOT}/app.js`, 'utf8').split('\n');
const html = fs.readFileSync(`${ROOT}/index.html`, 'utf8').split('\n');
const out = {};

// 1. title attributes and command buttons in index.html
out.htmlTitles = []; out.htmlButtonsNoTitle = [];
html.forEach((l, i) => {
    const t = l.match(/title="([^"]*)"/);
    if (t) out.htmlTitles.push({ line: i + 1, title: t[1] });
    if (/<button/.test(l) && !t) out.htmlButtonsNoTitle.push({ line: i + 1, text: l.replace(/<[^>]+>/g, '').trim(), cmd: (l.match(/data-cmd="([^"]*)"/) || [])[1] });
});
out.htmlStatic = [];
html.forEach((l, i) => {
    if (i < 113) return;                      // body only
    const text = l.replace(/<[^>]+>/g, '').trim();
    if (text) out.htmlStatic.push({ line: i + 1, text });
});

// 2. tools: name, key, measure label, hint
out.tools = [];
for (let i = 0; i < app.length; i++) {
    const m = app[i].match(/^tools\.(\w+) = \{(.*)$/);
    if (!m) continue;
    const blob = app.slice(i, i + 3).join('\n');
    const name = (blob.match(/name: '([^']*)'/) || [])[1];
    const key = (blob.match(/key: '([^']*)'/) || [])[1];
    const measure = (blob.match(/measure: '([^']*)'/) || [])[1] || null;
    const hint = (blob.match(/hint: '((?:[^'\\]|\\.)*)'/) || [])[1];
    out.tools.push({ id: m[1], line: i + 1, name, key, measure, hint, hintChars: hint?.length, shownChars: (name + ' — ' + hint).length });
}

// 3. the SHORTCUTS map, and every key the keydown handler tests
const scLine = app.findIndex((l) => l.startsWith('const SHORTCUTS'));
out.shortcuts = { line: scLine + 1, map: Object.fromEntries([...app[scLine].matchAll(/(?:'( )'|(\w)): '(\w+)'/g)].map((m) => [m[1] || m[2], m[3]])) };
out.shortcutMismatch = out.tools.filter((t) => {
    const k = t.key === 'Space' ? ' ' : t.key.toLowerCase();
    return out.shortcuts.map[k] !== t.id;
}).map((t) => t.id);
const kdStart = app.findIndex((l) => l.includes("window.addEventListener('keydown'"));
const kdEnd = app.findIndex((l, i) => i > kdStart && l.startsWith('});'));
out.keydown = { from: kdStart + 1, to: kdEnd + 1, tests: [] };
for (let i = kdStart; i <= kdEnd; i++) {
    for (const m of app[i].matchAll(/(?:lower|k) === '([^']+)'/g)) out.keydown.tests.push({ line: i + 1, key: m[1], ctrl: /ctrlKey \|\| e\.metaKey/.test(app.slice(kdStart, i + 1).filter((l) => /^    if \(e\.ctrlKey/.test(l)).join('')) && i <= kdStart + 10 });
}

// 4. setStatus call sites
out.status = [];
app.forEach((l, i) => {
    for (const m of l.matchAll(/setStatus\(/g)) {
        if (/function\s+$/.test(l.slice(0, m.index))) continue;   // the definition itself is not a call site
        // take the argument text up to the matching parenthesis
        let depth = 0, j = m.index + 'setStatus'.length, s = '';
        for (; j < l.length; j++) { const ch = l[j]; if (ch === '(') depth++; if (ch === ')') { depth--; if (!depth) break; } s += ch; }
        s = s.slice(1);
        out.status.push({ line: i + 1, arg: s, error: /,\s*true\s*$/.test(s) });
    }
});
// 5. Refusal messages and transaction notes
out.refusals = []; out.notes = [];
app.forEach((l, i) => {
    for (const m of l.matchAll(/new Refusal\(((?:'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|[^)])*)\)/g)) out.refusals.push({ line: i + 1, arg: m[1] });
    for (const m of l.matchAll(/tx\.note\('((?:[^'\\]|\\.)*)'\)/g)) out.notes.push({ line: i + 1, text: m[1] });
});
// 6. console-only messages (the user never sees these)
out.consoleOnly = [];
app.forEach((l, i) => {
    const m = l.match(/console\.(log|info|warn|error)\((.*)$/);
    if (!m) return;
    // 'shown' = the same statement group or the next line also puts a message on the page
    const near = l + '\n' + (app[i + 1] || '');
    const shown = /setStatus\(|textContent\s*=/.test(near);
    out.consoleOnly.push({ line: i + 1, level: m[1], shown, arg: m[2].slice(0, 110) });
});
// 7. snap labels, info-panel row labels, measure labels, misc literals
out.snapLabels = [];
app.forEach((l, i) => { for (const m of l.matchAll(/label: '([^']+)'|, '((?:On|Level|From|Endpoint|Midpoint|Center|Origin)[^']*)'/g)) out.snapLabels.push({ line: i + 1, label: m[1] || m[2] }); });
out.rows = [];
app.forEach((l, i) => { for (const m of l.matchAll(/row\('([^']+)'/g)) out.rows.push({ line: i + 1, label: m[1] }); });
out.measureLabels = [...new Set(app.flatMap((l) => [...l.matchAll(/setMeasure\('([^']+)'/g)].map((m) => m[1])))];
// 8. anything that looks like help, onboarding or a shortcut list
const helpWords = /\b(help|onboard|tutorial|welcome|tour|cheat|shortcut list|about|what's new|documentation|docs|guide)\b/i;
out.helpHits = [];
app.forEach((l, i) => { if (helpWords.test(l)) out.helpHits.push({ file: 'app.js', line: i + 1, text: l.trim().slice(0, 140) }); });
html.forEach((l, i) => { if (helpWords.test(l)) out.helpHits.push({ file: 'index.html', line: i + 1, text: l.trim().slice(0, 140) }); });
out.questionKey = app.some((l) => /['"]\?['"]/.test(l) && /key|lower/.test(l));
out.f1Key = app.some((l) => /'F1'/.test(l));
out.anchors = html.filter((l) => /<a\s/.test(l)).length + app.filter((l) => /<a\s|href=/.test(l) && !/a\.href = url/.test(l)).length;

if (process.argv.includes('--json')) { console.log(JSON.stringify(out, null, 1)); process.exit(0); }
const p = (h) => console.log(`\n## ${h}`);
p(`index.html title attributes: ${out.htmlTitles.length}`); for (const t of out.htmlTitles) console.log(`  index.html:${t.line}  ${t.title}`);
p(`index.html buttons with no title: ${out.htmlButtonsNoTitle.length}`); for (const t of out.htmlButtonsNoTitle) console.log(`  index.html:${t.line}  ${t.text}  [${t.cmd}]`);
p('index.html static text'); for (const t of out.htmlStatic) console.log(`  index.html:${t.line}  ${t.text}`);
p(`tools: ${out.tools.length}`); for (const t of out.tools) console.log(`  app.js:${t.line}  ${t.id.padEnd(7)} key=${String(t.key).padEnd(5)} measure=${String(t.measure).padEnd(10)} hint ${t.hintChars} chars (shown ${t.shownChars})`);
p(`SHORTCUTS map at app.js:${out.shortcuts.line}: ${Object.keys(out.shortcuts.map).length} keys; tools whose key disagrees with the map: ${out.shortcutMismatch.length ? out.shortcutMismatch.join(', ') : 'none'}`);
p(`keydown handler app.js:${out.keydown.from}-${out.keydown.to}: literal key tests`); console.log('  ' + out.keydown.tests.map((t) => `${t.key}@${t.line}`).join('  '));
p(`setStatus call sites: ${out.status.length} (${out.status.filter((s) => s.error).length} flagged as errors)`); for (const s of out.status) console.log(`  app.js:${s.line}  ${s.error ? 'ERR ' : '    '} ${s.arg.slice(0, 170)}`);
p(`Refusal messages: ${out.refusals.length}`); for (const s of out.refusals) console.log(`  app.js:${s.line}  ${s.arg.slice(0, 190)}`);
p(`Transaction notes: ${out.notes.length}`); for (const s of out.notes) console.log(`  app.js:${s.line}  ${s.text}`);
p(`Console calls: ${out.consoleOnly.length}; with nothing shown to the user: ${out.consoleOnly.filter((s) => !s.shown).length}`); for (const s of out.consoleOnly) console.log(`  app.js:${s.line}  ${s.level.padEnd(5)} ${s.shown ? 'also shown ' : 'SILENT     '} ${s.arg}`);
p(`Snap labels`); console.log('  ' + [...new Set(out.snapLabels.map((s) => s.label))].join(' | '));
p(`Info panel row labels`); console.log('  ' + [...new Set(out.rows.map((s) => s.label))].join(' | '));
p(`Measure box labels`); console.log('  ' + out.measureLabels.join(' | '));
p(`Help / onboarding words: ${out.helpHits.length} hits; "?" key handled: ${out.questionKey}; F1 handled: ${out.f1Key}; links (<a>/href) in the page: ${out.anchors}`); for (const h of out.helpHits) console.log(`  ${h.file}:${h.line}  ${h.text}`);
