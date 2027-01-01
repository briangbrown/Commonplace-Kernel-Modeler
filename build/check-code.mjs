// Checks the code (D005): format, lint, complexity, types and layers.
//   npm run check:code
// Biome formats and lints by biome.jsonc, and the TypeScript compiler checks types by tsconfig.json, and
// the TypeScript files in src/ strictly, by src/tsconfig.json (D002).
// build/check-structure.mjs checks the layers of src/ by src/layers.json.
// build/complexity.json lists the functions that are more complex than biome.jsonc allows. The list may
// only shrink: a function over the limit that is not in it fails the check, and so does one in it that is not over.
// An entry moves with its function to another file (D002).
// A comment that would hide a finding fails it too: an editor offers one as the quick repair of every rule.
// So does a wrong entry, or one too many, in the list of tests in quarantine, tests/quarantine.json.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkQuarantine } from '../tests/quarantine.mjs';
import { checkStructure } from './check-structure.mjs';

const EXCEPTIONS = 'build/complexity.json';
const COMPLEXITY = 'lint/complexity/noExcessiveCognitiveComplexity';

const WORDS_BEFORE = 'export|default|async|return|await|const|let|function|class|static|get|set';
const HEAD = new RegExp(`^(?:(?:${WORDS_BEFORE}) )*'?([\\w$.#-]+)`);
const NO_NAME = /^(?:if|for|while|switch|case|try|do|return|await|default|async|function)$/;

/** In a comment, these hide a finding: on the next line, in a part of the file or in all of it. */
const HIDES = /(?:biome|@ts)-(?:ignore|nocheck|expect-error)[\w-]*/;
const CODE = '**/*.{js,cjs,mjs,jsx,ts,cts,mts,tsx,css,html,json,jsonc}';
const NOT_CHECKED = ['node_modules', 'dist', 'test-results', 'out', 'docs/reviews'];

/** Runs a tool from node_modules in the folder `root`. Answers what it wrote, and whether it was content. */
function run(root, tool, ...args) {
    const file = path.join(root, 'node_modules', tool);
    const options = { cwd: root, encoding: 'utf8', maxBuffer: Infinity };
    const { status, stdout, stderr } = spawnSync(process.execPath, [file, ...args], options);
    return { passed: status === 0, stdout, stderr };
}

/**
 * The name of the function that starts on a line, after the names around it: `ops > push > transact`.
 * They are read from the indentation. A function without a name has the name of the call it is given to.
 */
export function functionName(lines, line) {
    const names = [];
    let indent = Infinity;
    for (let i = line - 1; i >= 0 && indent > 0; i--) {
        const text = lines[i].trimStart(),
            own = lines[i].length - text.length;
        if (!text || own >= indent) continue;
        // what a bracket closes was opened on a line with the same indentation
        const closes = /^[)\]}]/.test(text);
        indent = closes ? own + 1 : own;
        const [, name] = text.match(HEAD) ?? [];
        if (closes || !name || NO_NAME.test(name)) continue;
        // the event is on the line below when the function is not the last thing given to the call
        const event = name.endsWith('addEventListener') && /\('(\w+)/.exec(text + lines[i + 1]?.trim())?.[1];
        names.unshift(event ? `${name} ${event}` : name);
    }
    return names.join(' > ');
}

/** The functions over the limit that are not listed, and the listed ones that are not over it. */
function checkComplexity(root, diagnostics) {
    const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
    const listed = JSON.parse(read(EXCEPTIONS)),
        found = [];
    for (const { message, location } of diagnostics) {
        const file = location.path,
            line = location.start.line,
            name = functionName(read(file).split('\n'), line);
        const at = listed[file]?.indexOf(name) ?? -1;
        if (at >= 0) listed[file].splice(at, 1);
        else
            found.push({
                file,
                line,
                message: `${COMPLEXITY}: ${name}: ${message} Split it: ${EXCEPTIONS} takes no new entry, unless one moves with its function`,
            });
    }
    for (const [file, names] of Object.entries(listed)) {
        for (const name of names)
            found.push({
                file: EXCEPTIONS,
                line: 1,
                message: `${file}: ${name} is not over the limit, or is gone: take it off the list`,
            });
    }
    return found;
}

/** Format, lint and complexity. A finding counts whatever its severity. */
export function checkStyle(root) {
    const { passed, stdout, stderr } = run(
        root,
        '@biomejs/biome/bin/biome',
        'check',
        '--reporter=json',
        '--max-diagnostics=none',
    );
    let diagnostics = [];
    try {
        ({ diagnostics } = JSON.parse(stdout));
    } catch {
        /* it did not get as far as a report */
    }
    if (!passed && !diagnostics.length)
        return [{ file: 'biome.jsonc', line: 1, message: `Biome did not run: ${stderr}` }];
    const found = diagnostics
        .filter((d) => d.category !== COMPLEXITY)
        .map(({ category, message, location }) => {
            const words = category === 'format' ? 'not formatted: run `npm run format`' : `${category}: ${message}`;
            return { file: location?.path ?? 'biome.jsonc', line: location?.start?.line || 1, message: words };
        });
    return [
        ...found,
        ...checkComplexity(
            root,
            diagnostics.filter((d) => d.category === COMPLEXITY),
        ),
    ];
}

/** Comments that hide a finding. None is allowed. */
export function checkComments(root) {
    const files = fs.globSync(CODE, { cwd: root, exclude: (name) => NOT_CHECKED.includes(name) });
    const found = [];
    for (const file of files) {
        for (const [i, text] of fs.readFileSync(path.join(root, file), 'utf8').split('\n').entries()) {
            const [comment] = text.match(HIDES) ?? [];
            if (comment)
                found.push({
                    file,
                    line: i + 1,
                    message: `${comment} hides a finding: repair the code instead. A lint rule that does not fit is turned off in biome.jsonc, with its reason`,
                });
        }
    }
    return found;
}

/** What the compiler finds by one configuration. */
function checkProject(root, project) {
    const { passed, stdout, stderr } = run(root, 'typescript/bin/tsc', '--project', project, '--pretty', 'false');
    const found = [];
    for (const text of stdout.trimEnd().split('\n')) {
        const [, file, line, message] = text.match(/^(\S.*?)\((\d+),\d+\): error (.*)/) ?? [];
        if (file) found.push({ file, line: Number(line), message });
        else if (found.length) found.at(-1).message += `\n${text}`;
    }
    if (!passed && !found.length)
        return [{ file: project, line: 1, message: `The compiler did not run: ${stdout}${stderr}` }];
    return found;
}

/**
 * Types. The loose check reads the TypeScript files of src/ too, because app.js imports them. What it says about them does
 * not count: without `strict` it refuses right code, such as `if (!r.ok) throw r.error` on a result that is a union.
 */
export function checkTypes(root) {
    const loose = checkProject(root, 'tsconfig.json').filter((f) => !/^src\/.*\.ts$/.test(f.file));
    return [...loose, ...checkProject(root, 'src/tsconfig.json')];
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const root = path.join(import.meta.dirname, '..');
    const found = [checkComments, checkStyle, checkTypes, checkStructure, checkQuarantine].flatMap((check) =>
        check(root),
    );
    found.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
    for (const { file, line, message } of found) {
        console.log(`error: ${file}:${line}: ${message}`);
        // shown on the changed file in the pull request
        const shown = message.replace(/%/g, '%25').replace(/\n/g, '%0A');
        if (process.env.GITHUB_ACTIONS) console.log(`::error file=${file},line=${line}::${shown}`);
    }
    if (found.length)
        console.log('`npm run format` repairs the format. `npx biome explain <rule>` says what a lint rule wants.');
    console.log(
        `Format, lint, types, layers and quarantine: ${found.length || 'no'} error${found.length === 1 ? '' : 's'}`,
    );
    process.exitCode = found.length ? 1 : 0;
}
