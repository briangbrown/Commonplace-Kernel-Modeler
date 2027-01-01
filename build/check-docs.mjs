// Checks what a machine can check in the documentation (D027): links, identifiers,
// structure, limits, spelling, and the paths and commands that living documents name.
//   npm run check:docs [-- --base <commit>]
// The rules are those of docs/standards/documentation.md. The word limits are read from it,
// and the sections of designs and decision records from their templates.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { updateTables } from './doc-tables.mjs';
import {
    anchors,
    CHANGES,
    DESIGN,
    facts,
    LIMITATION,
    lineAt,
    links,
    RECORD,
    REPORT,
    sections,
    tables,
    withoutCode,
    words,
} from './docs-lib.mjs';

const TEMPLATE = /\/TEMPLATE\.md$/;
const NUMBERED = /^docs\/(?:designs|decisions)\/(?!(?:README|TEMPLATE)\.md$|coverage\.md$)/;
const REVIEW = /^docs\/reviews\/[^/]+\//;
const LESSON = /^docs\/lessons\/\d{4}-/;
const MEASUREMENTS = /^docs\/reviews\/[^/]+\/measurements\.md$/;
const DESIGN_STATUS = /^(Draft|Proposed|Accepted|Implemented|Superseded|Rejected)$/;
const RECORD_STATUS = /^(Proposed|Accepted|Rejected)$|^(Superseded|Accepted, in part superseded) by \[?ADR-\d{4}\b/;
const MOST_DIAGRAMS = 2;
const WORKAROUND = [
    'Plumbline',
    'Kind',
    'Observed at',
    'Upstream',
    'Code',
    'Probe',
    'Findings',
    'Retire when',
    'Status',
];
const KINDS = ['Missing option', 'Kernel design', 'Gap', 'Not used yet'];
const LIMIT = ['What you see', 'Cause', 'What to do instead', 'Test', 'Ended by'];
// The files whose tests `npm test` runs, and so the gate
const TESTS = /^tests\/(?:.*\.test\.mjs|scenarios\/[^/]+\.spec\.mjs)$/;
const TRUTH_PASS = '.github/ISSUE_TEMPLATE/truth-pass.yml';
// What the truth pass leaves out: documents that are frozen or changed by rules of their own, and templates.
// Every other document is a living page, so a new one counts without a change here.
const NOT_LIVING = [NUMBERED, REVIEW, TEMPLATE, /^docs\/lessons\/\d/, /^docs\/limitations\/retired\//];

// Which row of the standard's table of limits holds for a file. The check fails on a row that is not here.
const LIMITED = {
    Design: (f, doc) => DESIGN.test(f) && !isOverview(f) && !isDirection(doc),
    'Direction design': (f, doc) => DESIGN.test(f) && !isOverview(f) && isDirection(doc),
    'Overview design': (f) => isOverview(f),
    'Decision record': (f) => RECORD.test(f),
    Readme: (f) => f === 'README.md',
    '`AGENTS.md`': (f) => f === 'AGENTS.md',
    Runbook: (f) => /^docs\/runbooks\/(?!README\.md$)/.test(f),
    Lesson: (f) => /^docs\/lessons\/(?!README\.md$)/.test(f),
    Limitation: (f) => LIMITATION.test(f),
};
const isOverview = (f) => f.startsWith('docs/designs/D000-');
const isDirection = (doc) =>
    /\bdirection design\b/i.test(sections(doc.text).find((s) => s.name === 'Summary')?.body || '');

// Word beginnings that are British whatever follows, and whole words where the beginning is not enough.
const BRITISH = new RegExp(
    '\\b(?:'
        + '(?:colour|behaviour|favour|neighbour|honour|artefact|catalogue|whilst|modelling|modelled|labelled|labelling|cancelled|cancelling|travelled'
        + '|modularis|initialis|normalis|serialis|recognis|summaris|prioritis|customis|minimis|maximis|visualis|synchronis)\\w*'
        + '|organis(?!m)\\w*|optimis(?!m|t)\\w*|(?:milli|centi|kilo)?met(?:re|res)|centre[ds]?|licences?|grey(?:s|ed|ish)?|programmes?|analys(?:e|ed|ing)|defence'
        + ')\\b',
    'gi',
);
const TEMPORARY = /(?:\/var)?\/tmp\/|\/var\/folders\/|\\Temp\\/;
const FILE_TYPES = 'cjs|css|html|js|json|md|mjs|png|sh|sql|svg|toml|ts|txt|wasm|yaml|yml';
// A path as a document writes it: not an address, a package, a fraction or a placeholder such as Dnnn-short-slug.md.
// A name without a file type counts only in these forms, because `.toFixed` and `.step` are no files.
const BARE_NAMES = '_[a-z-]+|\\.(?:git|node|npm)[a-z-]*|LICENSE|NOTICE';
const PATH = new RegExp(
    `^(?![/@])(?=.*[A-Za-z])(?!.*nnn)(?:(?:[\\w.*-]+/)+(?:[\\w.*-]+)?|[\\w.*-]+\\.(?:${FILE_TYPES})|${BARE_NAMES})$`,
);
// A code block in another language shows data or a drawing.
const SHELL = ['', 'sh', 'bash', 'shell', 'console'];

// ---- The check

/** Checks the repository at `root`. With `base`, also what changed since the branch left that commit. */
export function checkDocs(root, base) {
    const errors = [],
        warnings = [];
    const fail = (file, line, message) => errors.push({ file, line, message });
    const warn = (file, line, message) => warnings.push({ file, line, message });
    const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
    const exists = (file) => fs.existsSync(path.join(root, file));

    // what is built or installed is not part of the repository; `/out` is a name that counts at the top alone
    const ignored = new Set([
        '.git',
        ...read('.gitignore')
            .split('\n')
            .map((l) => l.trim().replace(/\/$/, '')),
    ]);
    const isIgnored = (name) => ignored.has(name.split('/').at(-1)) || ignored.has(`/${name}`);
    const list = (dir) =>
        fs
            .readdirSync(path.join(root, dir), { withFileTypes: true })
            .filter((e) => !isIgnored(path.posix.join(dir, e.name)))
            .flatMap((e) => {
                const name = path.posix.join(dir, e.name);
                return e.isDirectory() ? list(name) : [name];
            });
    const files = list('.').sort();
    const inDocs = files.filter((f) => f.startsWith('docs/'));
    /** @type {Map<string, { text: string, links?: any[], anchors?: Set<string> }>} */
    const docs = new Map(
        [...files.filter((f) => !f.includes('/')), ...inDocs]
            .filter((f) => f.endsWith('.md'))
            .map((f) => [f, { text: read(f) }]),
    );
    const matching = (re) => [...docs].filter(([f]) => re.test(f));

    // What can be cited
    const designs = new Map(),
        records = new Map(),
        items = new Set(),
        findings = new Set();
    const register = (map, id, file, title) => {
        if (map.has(id)) fail(file, 1, `${id} is already the number of ${map.get(id)}`);
        else map.set(id, file);
        if (!title.startsWith(`# ${id} `)) fail(file, 1, `the title must start with ${id}, as the file name does`);
    };
    for (const [file, { text }] of matching(DESIGN)) {
        const id = file.match(DESIGN)[1];
        register(designs, id, file, text);
        const at = sections(text).find((s) => s.name === 'Work items');
        for (const row of at ? tables(at.body)[0]?.rows.slice(1) || [] : []) {
            const item = row.cells[0],
                line = at.line + row.line;
            if (!new RegExp(`^${id}-[1-9]\\d*$`).test(item)) fail(file, line, `"${item}" is not a work item of ${id}`);
            else if (items.has(item)) fail(file, line, `${item} is listed twice`);
            items.add(item);
        }
    }
    for (const [file, { text }] of matching(RECORD)) register(records, `ADR-${file.match(RECORD)[1]}`, file, text);
    for (const [file] of matching(NUMBERED))
        if (!DESIGN.test(file) && !RECORD.test(file))
            fail(
                file,
                1,
                'the file name must be like D007-short-slug.md for a design, or 0012-short-slug.md for a decision record',
            );
    const reports = matching(REPORT);
    for (const [, { text }] of reports)
        for (const [, id] of text.matchAll(/^### ([A-Z][A-Z0-9]*-\d+):/gm)) findings.add(id);
    const keys = [...new Set(reports.map(([f]) => f.match(REPORT)[1]))];

    // Links and identifiers
    const known = (id) => [designs, items, records, findings].some((all) => all.has(id));
    // "PERF-3 to 6" cites its last finding too
    const citation = new RegExp(
        `(?<![\\w-])(D\\d{3}(?:-\\d+)?|ADR-\\d{4}|(${keys.join('|') || 'none'})-\\d+)(?: to (\\d+))?(?!\\w)`,
        'g',
    );
    for (const [file, doc] of docs) {
        doc.links = links(file, doc.text);
        doc.anchors = anchors(doc.text);
    }
    for (const [file, doc] of docs) {
        for (const { href, file: target, anchor, index } of doc.links) {
            const fault =
                target.startsWith('..') || path.posix.isAbsolute(target)
                    ? 'leaves the repository'
                    : !exists(target)
                      ? 'leads to no file'
                      : anchor && docs.has(target) && !docs.get(target).anchors.has(anchor)
                        ? 'leads to no heading'
                        : null;
            if (fault) fail(file, lineAt(doc.text, index), `the link ${href} ${fault}`);
        }
        for (const m of doc.text.matchAll(citation)) {
            const [, first, key, last] = m;
            for (const id of key && last ? [first, `${key}-${last}`] : [first])
                if (!known(id)) fail(file, lineAt(doc.text, m.index), `${id} does not exist`);
        }
    }

    // Structure
    const checkShape = (files, template, status, optional) => {
        const model = docs.get(template)?.text;
        if (!model) return fail(template, 1, 'the template is missing');
        const names = sections(model).map((s) => s.name),
            rows = Object.keys(facts(model));
        for (const [file, { text }] of files) {
            // the overview has a form of its own, but a status like every design
            const head = facts(text),
                isOwnForm = isOverview(file);
            for (const row of isOwnForm ? ['Status'] : rows)
                if (!(row in head)) fail(file, 1, `the table under the title has no row "${row}"`);
            if ('Status' in head && !status.test(head.Status)) fail(file, 1, `"${head.Status}" is not a valid status`);
            if (isOwnForm) continue;
            const has = sections(text),
                got = has.map((s) => s.name);
            if (got.at(-1) === optional) got.pop();
            const k = [...names, ...got].findIndex((_, i) => names[i] !== got[i]);
            if (names[k])
                fail(file, has[k]?.line || 1, `the section "${names[k]}" of the template is missing or out of order`);
            else if (got[k]) fail(file, has[k].line, `the section "${got[k]}" is not in the template`);
        }
    };
    checkShape(matching(DESIGN), 'docs/designs/TEMPLATE.md', DESIGN_STATUS, CHANGES);
    checkShape(matching(RECORD), 'docs/decisions/TEMPLATE.md', RECORD_STATUS);
    for (const [file, { text }] of docs)
        for (const m of text.matchAll(/^(?:<{7}|>{7})(?= |$)/gm))
            fail(file, lineAt(text, m.index), 'a merge left its marks here');
    for (const [file, { text }] of docs)
        for (const { header, rows } of tables(text))
            for (const row of rows)
                if (row.cells.length !== header.length)
                    fail(file, row.line, `the table row has ${row.cells.length} cells and its header ${header.length}`);
    for (const file of docs.keys()) {
        if (file === 'docs/README.md' || !file.startsWith('docs/')) continue;
        // a folder without an index is listed by the one above it, and a folder's index stands for the folder
        const folder = path.posix.dirname(file),
            isIndex = file.endsWith('/README.md');
        let above = isIndex ? path.posix.dirname(folder) : folder;
        while (above !== 'docs' && !docs.has(`${above}/README.md`)) above = path.posix.dirname(above);
        const lists = (index) => docs.get(index)?.links.some((l) => l.file === file || (isIndex && l.file === folder));
        // the index of a review is frozen, so the index of all reviews lists what was added later
        const later = REVIEW.test(file) ? 'docs/reviews/README.md' : null;
        if (!lists(`${above}/README.md`) && !(later && lists(later)))
            fail(later || `${above}/README.md`, 1, `the index does not list ${file}`);
    }
    for (const [file, { text }] of [...matching(DESIGN), ...matching(RECORD)]) {
        const index = `${path.posix.dirname(file)}/README.md`,
            { Status: status } = facts(text);
        for (const { header, rows } of tables(docs.get(index)?.text || ''))
            for (const row of rows)
                if (
                    row.cells[0].includes(`](${path.posix.basename(file)})`)
                    && row.cells[header.indexOf('Status')] !== status
                )
                    fail(index, row.line, `the index gives another status than ${file}: "${status}"`);
    }
    const terms = new Map(),
        glossary = 'docs/glossary.md';
    for (const { header, rows } of tables(docs.get(glossary)?.text || ''))
        for (const row of header[0] === 'Term' ? rows.slice(1) : []) {
            const term = row.cells[0].toLowerCase();
            if (terms.has(term))
                fail(glossary, row.line, `"${row.cells[0]}" is already defined on line ${terms.get(term)}`);
            else terms.set(term, row.line);
        }

    checkRegister(docs, files, read, fail);
    checkLimitations(docs, files, read, fail);
    const form = exists(TRUTH_PASS) ? read(TRUTH_PASS) : '';
    checkTruthPass(docs, form, fail);

    // Limits
    const standard = 'docs/standards/documentation.md';
    const limits = tables(docs.get(standard)?.text || '').find(
        (t) => t.header.join() === 'Document,Target words,Limit',
    );
    if (!limits) fail(standard, 1, 'the table "Document, Target words, Limit" is missing');
    for (const row of limits?.rows.slice(1) || []) {
        const [kind, , most] = row.cells,
            limit = Number(most?.replace(',', ''));
        if (!LIMITED[kind] || !(limit > 0))
            fail(standard, row.line, `build/check-docs.mjs cannot apply the limit of "${kind}"`);
        else
            for (const [file, doc] of docs) {
                const count = LIMITED[kind](file, doc) ? words(doc.text) : 0;
                if (count > limit) fail(file, 1, `${count} words, over the limit of ${limit}`);
            }
    }
    for (const kind of Object.keys(LIMITED))
        if (limits && !limits.rows.some((r) => r.cells[0] === kind))
            fail(standard, limits.line, `the limit of "${kind}" is missing`);
    for (const [file, { text }] of docs) {
        const diagrams = (text.match(/^ *```mermaid/gm) || []).length;
        if (diagrams > MOST_DIAGRAMS) fail(file, 1, `${diagrams} diagrams, over the limit of ${MOST_DIAGRAMS}`);
    }

    // Language
    for (const [file, { text }] of docs) {
        if (REVIEW.test(file)) continue;
        const prose = withoutCode(text).replace(/\]\([^)\n]*\)/g, (m) => ' '.repeat(m.length));
        for (const m of prose.matchAll(BRITISH)) fail(file, lineAt(prose, m.index), `"${m[0]}" is British spelling`);
    }
    for (const file of inDocs) {
        const text = read(file),
            at = text.search(TEMPORARY);
        if (at >= 0) fail(file, lineAt(text, at), 'names a path in a temporary folder');
    }

    // Paths and commands, in the documents that describe the present.
    // Designs and the roadmap speak of what will be, and records, reviews, lessons and a changelog of what was.
    const present = (file) =>
        ![DESIGN, RECORD, REVIEW, TEMPLATE].some((re) => re.test(file))
        && !file.startsWith('docs/lessons/')
        && !['docs/roadmap.md', 'CHANGELOG.md'].includes(file);
    const { scripts = {} } = JSON.parse(read('package.json'));
    const pattern = (named) => named.replace(/[.]/g, '\\.').replace(/\*+/g, '[^/]*');
    const isThere = (named, from) => {
        if (isIgnored(named.split('/')[0])) return true;
        // a name without a folder is a file's name, and the text around it says which folder
        if (!named.includes('/')) return files.some((f) => new RegExp(`(?:^|/)${pattern(named)}$`).test(f));
        if (!named.includes('*')) return exists(path.posix.join(from, named));
        const re = new RegExp(`^${pattern(path.posix.join(from, named))}`);
        return files.some((f) => re.test(f));
    };
    // a box of the truth pass has no code style, so all of it is read as code, without the full stops of its sentences
    const boxes = form.replace(
        /^( *- label: )"(.*)"$/gm,
        (_, label, box) => `${label}\`${box.replace(/`|\.(?= |$)/g, ' ')}\``,
    );
    for (const [file, { text }] of new Map(docs).set(TRUTH_PASS, { text: boxes })) {
        if (!present(file)) continue;
        for (const m of text.matchAll(/\bnpm (?:run )?((?<=run )[\w:-]+|test\b|start\b)/g))
            if (!Object.hasOwn(scripts, m[1]))
                fail(file, lineAt(text, m.index), `package.json has no script "${m[1]}"`);
        // a path is written from the root of the repository, or from a folder that holds the document
        const above = ['.'];
        for (let dir = path.posix.dirname(file); dir !== '.'; dir = path.posix.dirname(dir)) above.push(dir);
        for (const m of text.matchAll(/^ *```(\w*)[\s\S]*?^ *``` *$|`[^`\n]+`/gm))
            for (const word of m[1] === undefined || SHELL.includes(m[1]) ? m[0].matchAll(/[^\s`"'(),;]+/g) : [])
                if (PATH.test(word[0]) && !above.some((dir) => isThere(word[0], dir)))
                    fail(file, lineAt(text, m.index + word.index), `no file or folder ${word[0]}`);
    }

    // The tables that repeat what other documents say. A fault in one of those documents would give a wrong table, so it is settled first.
    const { pages, problems } = updateTables(new Map([...docs].map(([file, { text }]) => [file, text])));
    if (!errors.some(({ file }) => pages.has(file) || [DESIGN, RECORD, REPORT].some((re) => re.test(file)))) {
        for (const { file, line, message } of problems) fail(file, line, message);
        for (const [file, text] of pages) {
            const old = docs.get(file).text.split('\n'),
                line = text.split('\n').findIndex((l, i) => l !== old[i]);
            if (line >= 0) fail(file, line + 1, 'the table is out of date: run npm run update:docs');
        }
    }

    if (base) checkChanges(root, base, { fail, warn });
    return { documents: docs.size, errors, warnings };
}

const RETIRED = /^Retired at kernel \d/;
/** The names in code style in one cell of an entry. */
const named = (cell = '') => [...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
/** An entry of the register has every row, a kind and a status that the standard knows. */
function checkEntry(entry, wrong) {
    for (const key of WORKAROUND) if (!entry[key]) wrong(`the entry has no row "${key}"`);
    if (entry.Kind && !KINDS.includes(entry.Kind)) wrong(`"${entry.Kind}" is not a kind: ${KINDS.join(', ')}`);
    if (entry.Status && entry.Status !== 'Live' && !RETIRED.test(entry.Status))
        wrong(`"${entry.Status}" is not a valid status`);
}
/** A live entry has its mark in the code, functions that the code defines (each part of `ops.push`), and its probe. */
function checkPlaces(number, entry, { code, marks, probes, probed }, wrong) {
    const isDefined = (name) =>
        code.some(({ text }) =>
            new RegExp(
                `\\b(?:function\\*?|class|const|let) ${name}\\b|^\\s*(?:async )?${name}(?::| ?\\()|^\\w+\\.${name} = {`,
                'm',
            ).test(text),
        );
    if (!marks.some((m) => m.number === number)) wrong(`no comment in the code marks Workaround ${number}`);
    for (const path of named(entry.Code))
        for (const part of path.split('.')) if (!isDefined(part)) wrong(`the code defines no ${part}, of ${path}`);
    if (
        entry.Probe
        && !(named(entry.Probe)[0] === `register row ${number}` && new RegExp(`\\bprobe\\(\\s*${number},`).test(probed))
    )
        wrong(`${probes} has no probe ${entry.Probe} for Workaround ${number}`);
}

/** The register of kernel workarounds: each live entry has its mark in the code and its probe, and each mark its entry. */
function checkRegister(docs, files, read, fail) {
    const register = 'docs/architecture/kernel-workarounds.md',
        probes = 'tests/contract/probes.mjs';
    const code = files
        .filter((f) => /\.(?:js|mjs|ts)$/.test(f) && !/^(?:build|docs|tests)\//.test(f))
        .map((f) => ({ file: f, text: read(f) }));
    const marks = code.flatMap(({ file, text }) =>
        [...text.matchAll(/\bworkaround (\d+)\b/gi)].map((m) => ({ number: m[1], file, line: lineAt(text, m.index) })),
    );
    const probed = files.includes(probes) ? read(probes) : '';
    const live = new Set(),
        all = new Set();
    for (const { name, line, body } of sections(docs.get(register)?.text || '').filter((s) =>
        s.name.startsWith('Workaround'),
    )) {
        const number = name.match(/^Workaround (\d+): \S/)?.[1],
            entry = facts(body),
            wrong = (message) => fail(register, line, message);
        if (!number) {
            wrong(`"${name}" must be like "Workaround 4: what the kernel does"`);
            continue;
        }
        if (all.has(number)) wrong(`Workaround ${number} is listed twice`);
        all.add(number);
        checkEntry(entry, wrong);
        if (RETIRED.test(entry.Status)) continue;
        live.add(number);
        checkPlaces(number, entry, { code, marks, probes, probed }, wrong);
    }
    for (const { number, file, line } of marks)
        if (!live.has(number)) fail(file, line, `Workaround ${number} has no live entry in ${register}`);
}

/** The tests of an entry, each as [file, title]. The entry has every row, and a cause in a known form. */
function testsOf(rows, wrong) {
    for (const row of LIMIT) if (!rows[row]) wrong(`the entry has no row "${row}"`);
    if (rows.Cause && !/^(?:Kernel|Plumbline)\. /.test(rows.Cause))
        wrong('the cause must begin with "Kernel." or "Plumbline."');
    const tests = [...(rows.Test || '').matchAll(/`([^`]+)`\]\([^)]*\), "([^"]+)"/g)].map((m) => [m[1], m[2]]);
    if (rows.Test && !tests.length) wrong('the entry must name its test like [`file`](link), "title"');
    return tests;
}

/** The register of limitations: the comments above the tests that name an entry, and the tests that the entries name, are the same. */
function checkLimitations(docs, files, read, fail) {
    const key = (...parts) => JSON.stringify(parts);
    const marks = new Map(),
        named = new Set();
    for (const file of files.filter((f) => TESTS.test(f))) {
        const text = read(file);
        // a test that is not at the left margin stands in a group, which can be turned off as a whole
        for (const m of text.matchAll(/^ *\/\/ Limitation: (.+)\n(?:test\(\s*(['"`])(.+?)\2,)?/gm)) {
            const [test] = text.slice(m.index + m[0].length).split(/^test\b/m, 1);
            marks.set(key(m[1], file, m[3]), {
                name: m[1],
                file,
                line: lineAt(text, m.index),
                off: /\b(?:skip|todo|fixme)\b\s*[:(,}]/.test(test),
            });
        }
    }
    for (const [entry, { text }] of [...docs].filter(([f]) => LIMITATION.test(f))) {
        const name = entry.match(LIMITATION)[2],
            wrong = (message) => fail(entry, 1, message);
        for (const [file, title] of testsOf(facts(text), wrong)) {
            named.add(key(name, file, title));
            const mark = marks.get(key(name, file, title));
            if (!mark) wrong(`${file} has no test "${title}" below a comment "Limitation: ${name}"`);
            else if (mark.off) wrong(`${file} turns off the test "${title}"`);
        }
    }
    for (const [mark, { name, file, line }] of marks)
        if (!named.has(mark))
            fail(file, line, `no entry ${name} in docs/limitations names the test below this comment`);
}

/** The form of the truth pass: its boxes name every living page, and nothing else. */
function checkTruthPass(docs, form, fail) {
    const living = [...docs.keys()].filter((f) => !NOT_LIVING.some((re) => re.test(f))),
        named = new Set();
    form.split('\n').forEach((text, i) => {
        if (!/^ *- label:/.test(text)) return;
        const [, pages] = text.match(/^ *- label: "([^":]+): [^"]+"$/) || [];
        if (!pages) return fail(TRUTH_PASS, i + 1, 'a box must be like "docs/glossary.md: what it is compared with"');
        for (const name of pages.split(', ')) {
            // a folder stands for the pages directly in it
            const found = living.filter((f) => f === name || `${path.posix.dirname(f)}/` === name);
            if (!found.length) fail(TRUTH_PASS, i + 1, `${name} is no living page`);
            for (const page of found) named.add(page);
        }
    });
    for (const page of living) if (!named.has(page)) fail(TRUTH_PASS, 1, `no box names the living page ${page}`);
}

/** What a branch may change: an acceptance is nothing but status lines, and a frozen document only gets corrections. */
function checkChanges(root, base, { fail, warn }) {
    const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 2 ** 28 });
    const from = git('merge-base', base, 'HEAD').trim();
    const names = (out) => out.split('\0').filter(Boolean);
    const before = new Set(names(git('ls-tree', '-r', '-z', '--name-only', from)));
    const files = [
        ...names(git('diff', '-z', '--name-only', '--no-renames', from)),
        ...names(git('ls-files', '-z', '--others', '--exclude-standard')),
    ];
    const changed = files.map((file) => ({
        file,
        old: before.has(file) ? git('show', `${from}:${file}`) : undefined,
        now: fs.existsSync(path.join(root, file)) ? fs.readFileSync(path.join(root, file), 'utf8') : undefined,
    }));
    const status = (text) => (text === undefined ? '' : facts(text).Status || '');
    const withoutStatus = (text = '') => text.replace(/^\| Status \|.*$/m, '');
    const withoutStatusColumn = (text = '') => {
        const lines = text.split('\n');
        for (const { header, rows } of tables(text))
            for (const row of header.includes('Status') ? rows : [])
                lines[row.line - 1] = row.cells.toSpliced(header.indexOf('Status'), 1).join('|');
        return lines.join('\n');
    };

    const accepted = [];
    for (const { file, old, now } of changed) {
        if (
            !(DESIGN.test(file) || RECORD.test(file))
            || !status(now).startsWith('Accepted')
            || status(old).startsWith('Accepted')
        )
            continue;
        // The owner's answer can become a record at once. A design is proposed first.
        if (RECORD.test(file) && old === undefined)
            warn(file, 1, "the record is new and already Accepted: the pull request must cite the owner's words");
        else accepted.push(file);
    }
    if (accepted.length)
        for (const { file, old, now } of changed) {
            const isIndex = /^docs\/(designs|decisions)\/README\.md$/.test(file);
            const only = DESIGN.test(file) || RECORD.test(file) ? withoutStatus : isIndex ? withoutStatusColumn : null;
            if (!only || only(old) !== only(now))
                fail(file, 1, `changes more than a status, in a pull request that sets ${accepted[0]} to Accepted`);
        }

    // Of an accepted record, the status and "In the code" may change.
    const frozenPart = (text = '') => withoutStatus(text).replace(/^## In the code\n[\s\S]*/m, '');
    for (const { file, old, now } of changed) {
        if (old === undefined) continue;
        const finished =
            DESIGN.test(file)
            && /^(Implemented|Superseded|Rejected)/.test(status(old))
            && withoutStatus(old) !== withoutStatus(now);
        const adopted = RECORD.test(file) && !/^Proposed/.test(status(old)) && frozenPart(old) !== frozenPart(now);
        // a measurement made later is added to the measurements of its review
        const published = LESSON.test(file) || (REVIEW.test(file) && !MEASUREMENTS.test(file));
        if (published || finished || adopted)
            warn(file, 1, 'the document is frozen: only a typing error may be corrected');
    }
}

// ---- The command

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
    const known = (commit) =>
        spawnSync('git', ['-C', root, 'rev-parse', '--verify', '--quiet', `${commit}^{commit}`]).status === 0;
    const args = process.argv.slice(2);
    if (args.length && (args.length !== 2 || args[0] !== '--base' || !known(args[1]))) {
        console.error(
            args[0] === '--base' && args[1]
                ? `There is no commit ${args[1]} here.`
                : 'Usage: npm run check:docs [-- --base <commit>]',
        );
        process.exit(2);
    }
    const base = args[1] || (known('origin/main') ? 'origin/main' : undefined);
    const { documents, errors, warnings } = checkDocs(root, base);
    const show = (level, { file, line, message }) => {
        console.log(`${level}: ${file}:${line}: ${message}`);
        // shown on the changed file in the pull request
        if (process.env.GITHUB_ACTIONS)
            console.log(`::${level} file=${file},line=${line}::${message.replace(/%/g, '%25')}`);
    };
    for (const e of errors) show('error', e);
    for (const w of warnings) show('warning', w);
    console.log(
        `${documents} documents, ${errors.length} errors, ${warnings.length} warnings; changes compared with ${base || 'nothing: no commit origin/main here'}`,
    );
    process.exitCode = errors.length ? 1 : 0;
}
