// Which code of the application the tests ran (D005). It is a report: nothing fails on a number in it.
//   PLUMBLINE_COVERAGE=<folder> npm run test:node     the tests note there what they ran, and so do the browser tests
//   node build/coverage.mjs <folder>                  the report of everything noted in the folder, as a table
// The browser engine counts by place in the script that it ran. A script with a source map beside it, as `app.js` in `dist/`
// has, is reported as the sources that the map names.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { SourceMap } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(import.meta.dirname, '..');
/** The code of the application, by its path in the repository. */
const OURS = /^src\/.+(?<!\.d)\.[jt]s$/;
const BANNER = /^\/\* ─+ (\d+\. .+?) ─+ \*\/$/;

/** @typedef {{ url: string, functions: { functionName: string, ranges: { startOffset: number, endOffset: number, count: number }[] }[] }} Script What V8 answers */
/** @typedef {{ sha256: string, run: number[][], functions: [number, string][], exact: boolean }} Noted What ran of a file, as places in its text */
/** @typedef {{ layer: string, files: Record<string, Noted> }} Part */

const hash = (text) => createHash('sha256').update(text).digest('hex');
const startsOf = (text) => [0, ...[...text.matchAll(/\n/g)].map((m) => m.index + 1)];

/** What ran of a script, one number for each place in its text. Inner functions and blocks come after what they are in. */
function ran({ functions }, length) {
    const run = new Uint8Array(length);
    for (const { ranges } of functions)
        for (const { startOffset, endOffset, count } of ranges) run.fill(count ? 1 : 0, startOffset, endOffset);
    return run;
}

/** Where the places of a built script come from: for each place the source and the place in it, or nothing. */
function originsOf(root, file, text) {
    const map = JSON.parse(fs.readFileSync(`${file}.map`, 'utf8')),
        sources = new SourceMap(map),
        from = new Map(
            map.sources.map((source, i) => {
                const name = path.relative(root, path.resolve(path.dirname(file), map.sourceRoot ?? '', source));
                const content = map.sourcesContent[i];
                return [source, { file: name, text: content, starts: startsOf(content) }];
            }),
        );
    return text.split('\n').flatMap((line, l) =>
        Array.from({ length: line.length + 1 }, (_, column) => {
            const { originalSource, originalLine, originalColumn, name } = /** @type {any} */ (
                    sources.findEntry(l, column)
                ),
                source = from.get(originalSource);
            return source && OURS.test(source.file)
                ? { source, at: source.starts[originalLine] + originalColumn, name }
                : null;
        }),
    );
}

/**
 * For each source, the stretch of its text that each place in the map stands for: from there to the next, or to the line
 * that the next is in. So types, imports and `export`, which a built script does not hold, go with the code beside them.
 */
function stretchesOf(origins) {
    const places = new Map();
    for (const o of origins) if (o) places.set(o.source, (places.get(o.source) ?? new Set()).add(o.at));
    for (const [source, found] of places) {
        const sorted = [...found].sort((a, b) => a - b),
            from = sorted.map((at, i) => {
                const line = source.text.lastIndexOf('\n', at - 1) + 1;
                return i ? (line > sorted[i - 1] ? line : at) : 0;
            });
        places.set(source, new Map(sorted.map((at, i) => [at, [from[i], from[i + 1] ?? source.text.length]])));
    }
    return places;
}

/**
 * What the sources call a function of a built script, whose names are shortened. Nothing when that is not sure.
 * The name comes first in the function, but for `async` and `function`, or right before it. The map has the old one there.
 */
function nameOf(functionName, start, { text, origins }) {
    const first = start + /^(?:async )?(?:function\*? ?)?/.exec(text.slice(start, start + 20))[0].length,
        before = /[=:]/.test(text[start - 1]) ? start - 1 - functionName.length : first;
    const at = [first, before].find((place) => text.startsWith(functionName, place));
    return functionName && at !== undefined ? (origins[at]?.name ?? functionName) : '';
}

/** Collects what one process, or one worker of the browser tests, saw. */
export class Coverage {
    #layer;
    #root;
    #files = new Map();
    #built = new Map();
    constructor(/** @type {'node' | 'browser'} */ layer, root = ROOT) {
        this.#layer = layer;
        this.#root = root;
    }
    #of(file, text, exact) {
        if (!this.#files.has(file))
            this.#files.set(file, { text, run: new Uint8Array(text.length), functions: new Map(), exact });
        return this.#files.get(file);
    }
    /** A script that ran as it is written. `where` says which places of it the script held, when it was not all of them. */
    add(/** @type {Script} */ script, file, text, where = null) {
        const noted = this.#of(file, text, true),
            run = ran(script, text.length);
        for (let i = 0; i < run.length; i++) if (run[i] && (!where || where[i])) noted.run[i] = 1;
        for (const { functionName, ranges } of script.functions)
            if (functionName || ranges[0].startOffset) noted.functions.set(ranges[0].startOffset, functionName);
    }
    /** A script that was served from a folder. */
    addServed(/** @type {Script} */ script, folder) {
        const name = decodeURIComponent(new URL(script.url).pathname).slice(1),
            file = path.join(folder, name);
        if (fs.existsSync(`${file}.map`)) this.#addBuilt(script, file);
        else if (OURS.test(name)) this.add(script, name, fs.readFileSync(file, 'utf8'));
    }
    #addBuilt(script, file) {
        if (!this.#built.has(file)) {
            const text = fs.readFileSync(file, 'utf8'),
                origins = originsOf(this.#root, file, text);
            this.#built.set(file, { text, origins, stretches: stretchesOf(origins) });
        }
        const built = this.#built.get(file),
            { origins, stretches } = built,
            run = ran(script, origins.length);
        origins.forEach((o, i) => {
            if (!o || !run[i]) return;
            const [from, to] = stretches.get(o.source).get(o.at);
            this.#of(o.source.file, o.source.text, false).run.fill(1, from, to);
        });
        for (const { functionName, ranges } of script.functions) {
            const o = origins[ranges[0].startOffset];
            if (o && ranges[0].startOffset)
                this.#of(o.source.file, o.source.text, false).functions.set(
                    o.at,
                    nameOf(functionName, ranges[0].startOffset, built),
                );
        }
    }
    /** Writes what was seen to a file of its own in the folder. */
    write(folder) {
        /** @type {Part} */
        const part = { layer: this.#layer, files: {} };
        for (const [file, { text, run, functions, exact }] of this.#files) {
            const spans = [];
            for (let i = 0; i < run.length; i++)
                if (run[i]) {
                    const end = run.indexOf(0, i);
                    spans.push([i, end < 0 ? run.length : end]);
                    i = spans.at(-1)[1];
                }
            part.files[file] = { sha256: hash(text), run: spans, functions: [...functions], exact };
        }
        fs.mkdirSync(folder, { recursive: true });
        fs.writeFileSync(path.join(folder, `${this.#layer}-${process.pid}.json`), JSON.stringify(part));
    }
}

/** Takes one step of the notes. A fault in it is told and never thrown, because the report must not fail a test (D005). */
export async function noting(/** @type {() => unknown} */ step) {
    try {
        await step();
    } catch (e) {
        console.log(`A step of the coverage notes failed, so the report may lack something that ran: ${e.message}`);
    }
}

/**
 * Notes what the Node tests ran, from the files that Node wrote for NODE_V8_COVERAGE.
 * @param {string} written
 * @param {string} folder
 * @param {{ CUT: string, placesHeld: (text: string) => Uint8Array }} seam Loads one script in part. The rest of it did not run.
 */
export function noteNodeTests(written, folder, { CUT, placesHeld }) {
    const coverage = new Coverage('node');
    for (const name of fs.readdirSync(written)) {
        const { result } = JSON.parse(fs.readFileSync(path.join(written, name), 'utf8'));
        for (const script of /** @type {Script[]} */ (result)) {
            // a copy of app.js with a defect has a question mark in its address
            if (!script.url.startsWith('file:') || script.url.includes('?')) continue;
            const file = path.relative(ROOT, fileURLToPath(script.url));
            if (!OURS.test(file)) continue;
            const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
            coverage.add(script, file, text, script.url === CUT ? placesHeld(text) : null);
        }
    }
    coverage.write(folder);
}

/** The parts of a file that the report lists by themselves: the numbered sections of app.js, until D002 makes files of them. */
function partsOf(file, lines) {
    const banners = lines.flatMap(({ text }, i) =>
        BANNER.test(text) ? [{ name: BANNER.exec(text)[1], from: i }] : [],
    );
    if (!banners.length) return [{ name: file, lines }];
    return banners.map(({ name, from }, i) => ({
        name: `${file}, ${name}`,
        lines: lines.slice(i ? from : 0, banners[i + 1]?.from),
    }));
}

/** What the parts noted of one file, together, and by layer. */
function joined(file, text, parts) {
    const layers = { node: new Uint8Array(text.length), browser: new Uint8Array(text.length) },
        all = parts.flatMap(({ layer, files }) => (files[file] ? [{ layer, ...files[file] }] : []));
    for (const { layer, run, sha256 } of all) {
        if (sha256 !== hash(text)) throw new Error(`${file} is not the file that the tests ran`);
        for (const [from, to] of run) layers[layer].fill(1, from, to);
    }
    const any = layers.node.map((n, i) => n | layers.browser[i]);
    // a built script gives the place of a function less exactly, so there it counts once a line, where nothing else tells of one
    const line = (at) => text.lastIndexOf('\n', at),
        functions = new Map(all.filter((n) => n.exact).flatMap((n) => n.functions)),
        known = new Set([...functions.keys()].map(line));
    for (const [at, name] of all.filter((n) => !n.exact).flatMap((n) => n.functions))
        if (!known.has(line(at))) functions.set(at, name);
    return { ...layers, any, functions };
}

/** The lines of a text that hold code: not the empty ones, and not those of a comment. */
function codeLines(text) {
    const starts = startsOf(text);
    return text
        .split('\n')
        .map((line, i) => ({ number: i + 1, text: line, from: starts[i], to: starts[i] + line.length }))
        .map((line) => ({ ...line, code: /\w/.test(line.text) && !/^\s*(?:\/\/|\/?\*)/.test(line.text) }));
}
/** Whether all that a line says was run. A brace or a semicolon that is left says nothing. */
const ranWhole = (run, { text, from }) => ![...text.matchAll(/[\w$]/g)].some(({ index }) => !run[from + index]);

const percent = (n, all) => (all ? `${Math.floor((100 * n) / all)} %` : '–');
const inCode = (text) => `\`${text.replaceAll('`', "'")}\``;

/**
 * The report, in the Markdown of GitHub.
 * @param {Part[]} parts
 * @param {Record<string, string>} texts The text of every file of the application
 */
export function report(parts, texts) {
    const rows = [],
        never = [];
    for (const [file, text] of Object.entries(texts)) {
        const { functions, ...run } = joined(file, text, parts),
            lines = codeLines(text);
        for (const part of partsOf(file, lines)) {
            const code = part.lines.filter((l) => l.code),
                count = (/** @type {Uint8Array} */ r) => code.filter((l) => ranWhole(r, l)).length,
                [first, last] = [part.lines[0], part.lines.at(-1)],
                own = [...functions].filter(([at]) => at >= first.from && at <= last.to),
                left = own.filter(([at]) => !run.any[at]);
            rows.push({
                name: part.name,
                counts: [code.length, count(run.any), count(run.node), count(run.browser), own.length, left.length],
            });
            for (const [at, name] of left.sort(([a], [b]) => a - b)) {
                const line = lines.findLast((l) => l.from <= at);
                never.push(`- ${file}:${line.number} ${inCode(name || text.slice(at, Math.min(line.to, at + 80)))}`);
            }
        }
    }
    const total = rows.reduce((sum, { counts }) => sum.map((n, i) => n + counts[i]), [0, 0, 0, 0, 0, 0]);
    const row = (name, [lines, any, node, browser, functions, left]) =>
        `| ${name} | ${lines} | ${[any, node, browser].map((n) => percent(n, lines)).join(' | ')} | ${functions} | ${left} |`;
    const files = (layer) => parts.filter((p) => p.layer === layer).length;
    return [
        '## Which code the tests ran',
        '',
        'This blocks nothing. Code that ran can still be wrong, and a line counts only when all of it ran. docs/architecture/testing.md says what is not counted.',
        `Notes from the Node tests: ${files('node')}. From the browser tests, one for each worker: ${files('browser')}.`,
        '',
        '| File | Lines of code | Ran | In Node tests | In browser tests | Functions | Never ran |',
        '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
        ...rows.map(({ name, counts }) => row(name, counts)),
        row('**All**', total),
        ...(never.length
            ? ['', '<details><summary>Functions that never ran</summary>', '', ...never, '', '</details>']
            : []),
        '',
    ].join('\n');
}

/** Everything noted in a folder and the folders in it. */
export const partsIn = (folder) =>
    fs
        .globSync('**/*.json', { cwd: folder })
        .sort()
        .map((name) => /** @type {Part} */ (JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8'))));

/** The text of every file of the application, whether a test ran it or not. */
export const sources = (root = ROOT) =>
    Object.fromEntries(
        fs
            .globSync('src/**/*', { cwd: root })
            .map((file) => file.replaceAll(path.sep, '/'))
            .filter((file) => OURS.test(file))
            .sort()
            .map((file) => [file, fs.readFileSync(path.join(root, file), 'utf8')]),
    );

if (process.argv[1] === import.meta.filename) {
    const parts = process.argv[2] ? partsIn(process.argv[2]) : [];
    if (!parts.length)
        throw new Error('Name a folder in which the tests noted what they ran: node build/coverage.mjs <folder>');
    console.log(report(parts, sources()));
}
