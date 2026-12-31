// Checks each checkable README.md claim against the code. Static; reads only.
import fs from 'node:fs';
const ROOT = process.env.PLUMBLINE;
const read = (f) => fs.readFileSync(`${ROOT}/${f}`, 'utf8');
const readme = read('README.md'), app = read('app.js'), pkg = JSON.parse(read('package.json')), site = read('build/site.mjs'), html = read('index.html'), test = read('tests/acceptance.mjs');
const rows = [];
const claim = (what, ok, detail = '') => rows.push({ what, ok, detail });

// tools table
const table = {};
for (const l of readme.split('\n')) {
    const c = l.split('|').map((s) => s.trim());
    if (c.length >= 6 && c[1] && c[1] !== 'Key' && !/^-+$/.test(c[1])) { table[c[1]] = c[2]; table[c[3]] = c[4]; }
}
const code = {};
for (const m of app.matchAll(/^tools\.(\w+) = \{\s*\n?\s*name: '([^']*)', key: '([^']*)'/gm)) code[m[3]] = m[2];
for (const m of app.matchAll(/^tools\.(\w+) = \{ name: '([^']*)', key: '([^']*)'/gm)) code[m[3]] = m[2];
code.Z = 'Zoom to fit'; code.G = 'Make group';      // app.js:2450-2451 and the keydown handler
const keysR = Object.keys(table).sort(), keysC = Object.keys(code).sort();
claim('README tools table lists the same keys as the code', JSON.stringify(keysR) === JSON.stringify(keysC), `README ${keysR.length}: ${keysR.join(' ')} | code ${keysC.length}: ${keysC.join(' ')}`);
const nameDiff = keysR.filter((k) => code[k] && !table[k].toLowerCase().startsWith(code[k].toLowerCase().split(' ')[0]));
claim('README tool names start with the in-app names', nameDiff.length === 0, nameDiff.map((k) => `${k}: README "${table[k]}" vs app "${code[k]}"`).join('; '));

claim('"48 steps" matches UNDO_CAP', /UNDO_CAP = 48/.test(app) && /48 steps/.test(readme));
claim('Rotate "snaps to 15°" matches Math.PI / 12', /step = Math\.PI \/ 12/.test(app) && /15°/.test(readme));
for (const s of ['build', 'test', 'build:site']) claim(`npm script "${s}" named in README exists`, !!pkg.scripts[s] && readme.includes(`npm run ${s}`) || (s === 'test' && readme.includes('npm test')));
claim('README names the serve script', readme.includes('npm run serve'), `package.json has "serve": ${pkg.scripts.serve}`);
const siteFiles = JSON.parse(site.match(/const FILES = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
claim('"copies the five files" matches build/site.mjs', siteFiles.length === 5, siteFiles.join(', '));
claim('"The app is three static files" (line 11) is consistent with "five files" (line 46)', false, 'both statements appear; five are copied, three are fetched at run time, plus _headers and the license list');
claim('?sample and ?empty are read by the code', /params\.has\('sample'\)/.test(app) && /params\.has\('empty'\)/.test(app));
claim('kernel version in README equals the pinned dependency', readme.includes('0.2.0') && pkg.dependencies['@commonplace-technologies/kernel'] === '0.2.0');
claim('Playwright is not a dependency (as README says)', !pkg.dependencies.playwright && !pkg.devDependencies.playwright, 'no version is pinned anywhere in the repository');
const marks = new Set([...app.matchAll(/[Ww]orkarounds? (\d)(?: and (\d))?/g)].flatMap((m) => [m[1], m[2]].filter(Boolean)));
claim('every workaround number 1-8 is marked in app.js', [1, 2, 3, 4, 5, 6, 7, 8].every((n) => marks.has(String(n))), [...marks].sort().join(','));
claim('the numbered workaround list the README refers to is in the repository', /Workaround 1|1\. \*\*Walls beside a floor/.test(readme), 'README.md:85-86 says "listed for 0.2.0"; no list in any tracked file');

// bindings handled in code and whether any user-visible text names them
const visible = readme + '\n' + html + '\n' + [...app.matchAll(/hint: '((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]).join('\n');
const bindings = [
    ['Ctrl+Z (undo)', /Ctrl\+Z/], ['Ctrl+Y (redo)', /Ctrl\+Y/], ['Ctrl+Shift+Z (redo)', /Ctrl\+Shift\+Z|Shift\+Ctrl\+Z/], ['Ctrl+S (save)', /Ctrl\+S/], ['Ctrl+A (select all)', /Ctrl\+A|select all/i],
    ['Delete / Backspace (erase selection)', /\bDelete\b|Backspace/], ['Enter (apply typed value)', /Enter/], ['Esc', /Esc/], ['Arrow keys (axis lock)', /[Aa]rrow/], ['Shift (hold axis)', /Shift[^.]*\b(keeps?|holds?)\b[^.]*axis|holding Shift[^.]*axis/],
    ['Cmd as an alternative to Ctrl (macOS)', /Cmd|⌘|Command/], ['x / * suffix or prefix for copies (5x, x5, 5*)', /5x/], ['/ for divide (/5, 5/)', /\/5/],
    ['middle or right drag orbits', /[Mm]iddle or right drag/], ['double-click repeats Push/Pull', /double-click a face to repeat|Double-click repeats/i], ['double-click empty space leaves a group', /double-click.*(empty|outside)/i],
    ['test flag --shots', /--shots/], ['test flag --only', /--only/],
];
console.log('README claims');
for (const r of rows) console.log(`  ${r.ok ? 'ok  ' : 'NO  '} ${r.what}${r.detail ? '  [' + r.detail + ']' : ''}`);
console.log('\nBindings and flags handled in code: named in README / in index.html tooltips / in a tool hint?');
const hints = [...app.matchAll(/hint: '((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]).join('\n');
for (const [name, re] of bindings) console.log(`  ${name.padEnd(48)} README ${re.test(readme) ? 'yes' : 'no '}  tooltip ${re.test(html) ? 'yes' : 'no '}  hint ${re.test(hints) ? 'yes' : 'no '}  test-header ${re.test(test.split('\n').slice(0, 4).join('\n')) ? 'yes' : 'no'}`);
console.log('\nREADME sections:', readme.split('\n').filter((l) => l.startsWith('#')).map((l) => l.replace(/^#+ /, '')).join(' | '));
console.log('README words:', readme.split(/\s+/).filter(Boolean).length, ' mentions of: license', /licen[sc]e/i.test(readme), '| contribut', /contribut/i.test(readme), '| window.plumbline', /window\.plumbline|plumbline\./.test(readme), '| browser support', /Firefox|Safari|Chrome|browser support/i.test(readme), '| file format', /format/i.test(readme), '| node version', /Node(\.js)? \d/.test(readme), '| security', /security policy|SECURITY/i.test(readme));
