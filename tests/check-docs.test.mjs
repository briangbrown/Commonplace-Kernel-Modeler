// The documentation check, tested with faults put into a copy of the real documents (D027).
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, beforeEach } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkDocs } from '../build/check-docs.mjs';
import { updateTables } from '../build/doc-tables.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'check-docs-'));
after(() => fs.rmSync(copy, { recursive: true, force: true }));
for (const name of fs.readdirSync(root))
    if (!['.git', 'dist', 'node_modules', 'out'].includes(name))
        fs.cpSync(path.join(root, name), path.join(copy, name), { recursive: true });

const file = (name) => path.join(copy, name);
const change = (name, edit) => {
    const before = fs.existsSync(file(name)) ? fs.readFileSync(file(name), 'utf8') : '',
        now = edit(before);
    assert.notEqual(now, before, `the fault changes nothing in ${name}`);
    fs.writeFileSync(file(name), now);
};
const append = (text) => (before) => `${before}\n${text}\n`;
const git = (...args) =>
    execFileSync(
        'git',
        [
            '-C',
            copy,
            '-c',
            'user.name=Test',
            '-c',
            'user.email=test@example.com',
            '-c',
            'commit.gpgsign=false',
            ...args,
        ],
        { encoding: 'utf8' },
    );

// A design and a record of its own, made from the templates, so that no test depends on what the real ones say today.
const DESIGN = 'docs/designs/D999-sample.md',
    INDEX = 'docs/designs/README.md';
const RECORD = 'docs/decisions/9999-sample.md',
    RECORDS = 'docs/decisions/README.md';
const STANDARD = 'docs/standards/documentation.md';
const RUNBOOK = 'docs/runbooks/deploying.md',
    LESSON = 'docs/lessons/0001-a-setting-named-a-missing-script.md';
const TRUTH_PASS = '.github/ISSUE_TEMPLATE/truth-pass.yml';
const REGISTER = 'docs/architecture/kernel-workarounds.md';
const LIMITED = 'docs/limitations/live/explode-needs-closed-solids.md',
    LIMITS = 'docs/limitations/README.md',
    LIMIT_TESTS = 'tests/core/limitations.test.mjs';
const ARCHITECTURE = 'docs/architecture/README.md'; // it describes the present, and has no limit that a sentence more could break
const fromTemplate = (folder, number, status) =>
    fs
        .readFileSync(file(`docs/${folder}/TEMPLATE.md`), 'utf8')
        .replace(/n{3,}/g, number)
        .replace(/^\| Status \|.*$/m, `| Status | ${status} |`);
const table = (header, row) => append(`| ${header} |\n|${header.replace(/[^|]+/g, ' --- ')}|\n| ${row} |`);
/** Does what `npm run update:docs` does, in the copy. */
const update = () => {
    const docs = fs
        .readdirSync(file('docs'), { recursive: true })
        .filter((f) => f.endsWith('.md'))
        .map((f) => path.posix.join('docs', f));
    for (const [name, text] of updateTables(new Map(docs.map((f) => [f, fs.readFileSync(file(f), 'utf8')]))).pages)
        fs.writeFileSync(file(name), text);
};
const today = checkDocs(copy).errors;
change(DESIGN, () =>
    fromTemplate('designs', '999', 'Proposed').replace(
        '| D999-1 | | | | | |',
        '| D999-1 | Sample | 0 | S | None | It is there. |',
    ),
);
change(RECORD, () => fromTemplate('decisions', '9999', 'Accepted'));
// room for the words that the tests add: the real readme is near its limit
change('README.md', (t) => t.replace(/^(## Tools\n).*?(?=^## )/ms, '$1\nThey are at the left.\n\n'));
update();
const setStatus = (from, to) => {
    change(DESIGN, (t) => t.replace(`| Status | ${from} |`, `| Status | ${to} |`));
    update();
};

const commit = (message) => {
    git('add', '--all');
    git('commit', '--quiet', '--message', message);
};
git('init', '--quiet', '--initial-branch', 'work');
commit('Before');
git('tag', 'before');
beforeEach(() => {
    git('checkout', '--quiet', '--force', '-B', 'work', 'before');
    git('clean', '--quiet', '--force', '-d');
});

// A fault that a real document has today fails 'the documents pass' and no other test.
const show = (list) => list.map((e) => `${e.file}:${e.line}: ${e.message}`);
const check = (base) => {
    const { errors, warnings } = checkDocs(copy, base);
    for (const known of today) {
        const at = errors.findIndex((e) => e.file === known.file && e.message === known.message);
        if (at >= 0) errors.splice(at, 1);
    }
    return { errors, warnings };
};

test('the documents pass', () => {
    assert.deepEqual(show(today), []);
});

const limit = (kind) =>
    Number(
        fs
            .readFileSync(file(STANDARD), 'utf8')
            .match(new RegExp(`^ *\\| ${kind} \\|[^|]*\\| ([\\d,]+) \\|$`, 'm'))[1]
            .replace(',', ''),
    );
const over = (kind) => 'word '.repeat(limit(kind));
/** Each fault: what it is, the file it is put into, the edit, and the one error it must cause, but for errors in a file named last. */
/** @type {[string, string, (text: string) => string, string, string | RegExp, string?][]} */
const FAULTS = [
    [
        'a link to no file',
        'docs/glossary.md',
        append('[Gone](designs/gone.md "Title")'),
        'docs/glossary.md',
        /leads to no file/,
    ],
    [
        'a link with its title in single quotes',
        'README.md',
        append("[Gone](gone.md 'Title')"),
        'README.md',
        /leads to no file/,
    ],
    [
        'a link to a name with a space',
        'README.md',
        append('[Gone](<gone file.md>)'),
        'README.md',
        /the link gone file\.md leads to no file/,
    ],
    [
        'a link that is defined apart from its text',
        'README.md',
        append('[Gone][1]\n\n[1]: gone.md'),
        'README.md',
        /leads to no file/,
    ],
    [
        'a link in HTML',
        'README.md',
        append('<a href="gone.md">Gone</a>'),
        'README.md',
        /the link gone\.md leads to no file/,
    ],
    [
        'a picture in HTML',
        'README.md',
        append('<img width="400" alt="Gone" src=\'gone.png\'>'),
        'README.md',
        /the link gone\.png leads to no file/,
    ],
    [
        'a link to no heading',
        'README.md',
        append('[Gone](docs/roadmap.md#no-such-phase)'),
        'README.md',
        /leads to no heading/,
    ],
    [
        'a link out of the repository',
        'README.md',
        append('[Out](../elsewhere.md)'),
        'README.md',
        /leaves the repository/,
    ],
    ['an unknown design', 'docs/glossary.md', append('See D998.'), 'docs/glossary.md', /D998 does not exist/],
    [
        'an unknown work item',
        DESIGN,
        (t) => t.replace('## Goals', 'See D999-99.\n\n## Goals'),
        DESIGN,
        /D999-99 does not exist/,
    ],
    ['an unknown decision record', ARCHITECTURE, append('See ADR-0999.'), ARCHITECTURE, /ADR-0999 does not exist/],
    [
        'an unknown finding',
        'docs/glossary.md',
        append('See `PERF-999`.'),
        'docs/glossary.md',
        /PERF-999 does not exist/,
    ],
    [
        'a range that ends in an unknown finding',
        'docs/glossary.md',
        append('See PERF-3 to 999.'),
        'docs/glossary.md',
        /PERF-999 does not exist/,
    ],
    [
        'a number used twice',
        'docs/decisions/9999-again.md',
        () => fromTemplate('decisions', '9999', 'Accepted'),
        RECORD,
        /ADR-9999 is already the number of/,
        RECORDS,
    ],
    [
        'a design whose file name has no number',
        'docs/designs/d031-x.md',
        () => '# x\n',
        'docs/designs/d031-x.md',
        /the file name must be like D007-short-slug\.md/,
        INDEX,
    ],
    [
        'a record whose file name has too few digits',
        'docs/decisions/99-x.md',
        () => '# x\n',
        'docs/decisions/99-x.md',
        /the file name must be like/,
        RECORDS,
    ],
    [
        'a title with another number than the file',
        RECORD,
        (t) => t.replace('# ADR-9999', '# ADR-0001'),
        RECORD,
        /the title must start with ADR-9999/,
    ],
    [
        'a work item with the number of another design',
        DESIGN,
        (t) => t.replace(/^\| D999-1 \|.*\n/m, '$&| X-1 | | | | | |\n'),
        DESIGN,
        /"X-1" is not a work item of D999/,
    ],
    [
        'a work item listed twice',
        DESIGN,
        (t) => t.replace(/^\| D999-1 \|.*\n/m, '$&| D999-1 | | | | | |\n'),
        DESIGN,
        /D999-1 is listed twice/,
    ],
    [
        'a design missing from its index',
        INDEX,
        (t) => t.replace(/^\| \[D999\].*\n/m, ''),
        INDEX,
        /does not list docs\/designs\/D999-sample\.md/,
    ],
    [
        'a record missing from its index',
        RECORDS,
        (t) => t.replace(/^\| \[ADR-9999\].*\n/m, ''),
        RECORDS,
        /does not list docs\/decisions\/9999-/,
    ],
    [
        'a page missing from the index above its folder',
        'docs/standards/new.md',
        () => '# New\n',
        'docs/README.md',
        /does not list docs\/standards\/new\.md/,
        TRUTH_PASS, // no box names the new page either
    ],
    [
        'another status in the index',
        INDEX,
        (t) => t.replace(/^(\| \[D999\].*\| )Proposed/m, '$1Accepted'),
        INDEX,
        /another status than docs\/designs\/D999/,
    ],
    [
        'a status that does not exist',
        RECORD,
        (t) => t.replace('| Status | Accepted |', '| Status | Agreed |'),
        RECORD,
        /"Agreed" is not a valid status/,
        RECORDS,
    ],
    [
        'an overview with a status that does not exist',
        'docs/designs/D000-overview.md',
        (t) => t.replace(/^\| Status \|.*$/m, '| Status | Agreed |'),
        'docs/designs/D000-overview.md',
        /"Agreed" is not a valid status/,
        INDEX,
    ],
    [
        'a design without a section',
        DESIGN,
        (t) => t.replace('## Risks\n', '### Risks\n'),
        DESIGN,
        /the section "Risks" of the template is missing/,
    ],
    [
        'a record with a section of its own',
        RECORD,
        append('## Notes'),
        RECORD,
        /the section "Notes" is not in the template/,
    ],
    [
        'a design without a line of its header',
        DESIGN,
        (t) => t.replace(/^\| Area \|.*\n/m, ''),
        DESIGN,
        /no row "Area"/,
    ],
    [
        'a table row with a cell too many',
        'docs/glossary.md',
        table('One | Two | Three', '1 | 2 | 3 | 4'),
        'docs/glossary.md',
        /4 cells and its header 3/,
    ],
    [
        'a term defined twice',
        'docs/glossary.md',
        append('| Term | Meaning |\n| --- | --- |\n| Made-up term | One. |\n| made-up term | Two. |'),
        'docs/glossary.md',
        /"made-up term" is already defined on line \d+/,
    ],
    [
        'a design over its limit',
        DESIGN,
        (t) => t.replace('## Problem\n', `## Problem\n\n${over('Design')}\n`),
        DESIGN,
        `words, over the limit of ${limit('Design')}`,
    ],
    [
        'a direction design over its own, lower limit',
        DESIGN,
        (t) => t.replace('## Summary\n', `## Summary\n\nThis is a direction design.\n${over('Direction design')}\n`),
        DESIGN,
        `words, over the limit of ${limit('Direction design')}`,
    ],
    [
        'a record over its limit',
        RECORD,
        append(over('Decision record')),
        RECORD,
        `words, over the limit of ${limit('Decision record')}`,
    ],
    [
        'a readme over its limit',
        'README.md',
        append(over('Readme')),
        'README.md',
        `words, over the limit of ${limit('Readme')}`,
    ],
    [
        'instructions for agents over their limit',
        'AGENTS.md',
        append(over('`AGENTS.md`')),
        'AGENTS.md',
        `words, over the limit of ${limit('`AGENTS.md`')}`,
    ],
    [
        'a runbook over its limit',
        RUNBOOK,
        append(over('Runbook')),
        RUNBOOK,
        `words, over the limit of ${limit('Runbook')}`,
    ],
    ['a lesson over its limit', LESSON, append(over('Lesson')), LESSON, `words, over the limit of ${limit('Lesson')}`],
    [
        'a workaround in the code that the register lacks',
        REGISTER,
        (t) => t.replace(/^## Workaround 10:[\s\S]*?(?=^## )/m, ''),
        'src/app.js',
        /Workaround 10 has no live entry/,
    ],
    [
        'a workaround whose mark left the code',
        'src/app.js',
        (t) => t.replace(/workaround 5\b/gi, 'note'),
        REGISTER,
        /no comment in the code marks Workaround 5/,
    ],
    [
        'a workaround without its probe',
        'tests/contract/probes.mjs',
        (t) => t.replace(/probe\(\s*5,/, 'other(5,'),
        REGISTER,
        /has no probe `register row 5` for Workaround 5/,
    ],
    [
        'a workaround that is retired but still marked in the code',
        REGISTER,
        (t) => t.replace(/(^## Workaround 5:[\s\S]*?\| Status \| )Live/m, '$1Retired at kernel 0.3.0'),
        'src/app.js',
        /Workaround 5 has no live entry/,
    ],
    [
        'a workaround in a function that was renamed',
        'src/app.js',
        (t) => t.replace(/\bsquareEnd\b/g, 'evenEnd'),
        REGISTER,
        /the code defines no squareEnd/,
    ],
    [
        'a workaround that is listed twice',
        REGISTER,
        (t) => `${t}\n${t.match(/^## Workaround 5:[\s\S]*?(?=^## )/m)[0]}`,
        REGISTER,
        /Workaround 5 is listed twice/,
    ],
    [
        'a workaround without the condition that ends it',
        REGISTER,
        (t) => t.replace(/(^## Workaround 5:[\s\S]*?)\| Retire when .*\n/m, '$1'),
        REGISTER,
        /the entry has no row "Retire when"/,
    ],
    [
        'a limitation over its limit',
        LIMITED,
        append(over('Limitation')),
        LIMITED,
        `words, over the limit of ${limit('Limitation')}`,
    ],
    [
        'a limitation without what to do instead',
        LIMITED,
        (t) => t.replace(/^\| What to do instead \|.*\n/m, ''),
        LIMITED,
        /the entry has no row "What to do instead"/,
        LIMITS,
    ],
    [
        'a limitation whose cause is neither the kernel nor Plumbline',
        LIMITED,
        (t) => t.replace('| Cause | Plumbline. ', '| Cause | Bad luck. '),
        LIMITED,
        /the cause must begin with "Kernel\." or "Plumbline\."/,
    ],
    [
        'a limitation that names no test',
        LIMITED,
        (t) => t.replace(/^\| Test \|.*$/m, '| Test | To be written |'),
        LIMITED,
        /the entry must name its test/,
        LIMIT_TESTS,
    ],
    [
        'a limitation whose test was renamed',
        LIMIT_TESTS,
        (t) => t.replace("test('Explode refuses", "test('Explode declines"),
        LIMITED,
        /limitations\.test\.mjs has no test "Explode refuses/,
        LIMIT_TESTS,
    ],
    [
        'a limitation whose test is skipped',
        LIMIT_TESTS,
        (t) => t.replace("test('Explode refuses", "test.skip('Explode refuses"),
        LIMITED,
        /limitations\.test\.mjs has no test "Explode refuses/,
        LIMIT_TESTS,
    ],
    [
        'a limitation whose test is skipped by an option',
        LIMIT_TESTS,
        (t) => t.replace(/^(test\('Explode refuses.+?'), /m, '$1, { skip: true }, '),
        LIMITED,
        /limitations\.test\.mjs turns off the test "Explode refuses/,
    ],
    [
        'a limitation whose test skips itself',
        LIMIT_TESTS,
        (t) => t.replace(/^test\('Explode refuses.+\n/m, '$&    test.skip();\n'),
        LIMITED,
        /limitations\.test\.mjs turns off the test "Explode refuses/,
    ],
    [
        'a limitation whose test stands in a group',
        LIMIT_TESTS,
        (t) => t.replace(/^test\('Explode refuses/m, '    $&'),
        LIMITED,
        /limitations\.test\.mjs has no test "Explode refuses/,
        LIMIT_TESTS,
    ],
    [
        'a limitation whose test does not name it',
        LIMIT_TESTS,
        (t) => t.replace('// Limitation: explode-needs-closed-solids\n', ''),
        LIMITED,
        /below a comment "Limitation: explode-needs-closed-solids"/,
    ],
    [
        'a browser test that names a limitation which is gone',
        'tests/scenarios/solids.spec.mjs',
        (t) => t.replace(/^test\(/m, '// Limitation: long-gone\n$&'),
        'tests/scenarios/solids.spec.mjs',
        /no entry long-gone in docs\/limitations/,
    ],
    [
        'a limitation that the list shows as it was',
        LIMITED,
        (t) => t.replace(/^# .*/, '# Explode is choosy'),
        LIMITS,
        /the table is out of date: run npm run update:docs/,
    ],
    ['the marks of a merge', ARCHITECTURE, append('<<<<<<< HEAD'), ARCHITECTURE, /a merge left its marks here/],
    [
        'a third diagram',
        'docs/glossary.md',
        append('```mermaid\nflowchart LR\n```\n'.repeat(3)),
        'docs/glossary.md',
        /3 diagrams, over the limit of 2/,
    ],
    [
        'a limit that the check does not know',
        STANDARD,
        (t) => t.replace(/^( *\| Design \|[^|]*\|[^|]*\|)$/m, '$1\n  | Poem | 10 | 20 |'),
        STANDARD,
        /cannot apply the limit of "Poem"/,
    ],
    [
        'a limit that is missing',
        STANDARD,
        (t) => t.replace(/^ *\| Direction design \|[^|]*\|[^|]*\|\n/m, ''),
        STANDARD,
        /the limit of "Direction design" is missing/,
    ],
    [
        'a table of limits that is missing',
        STANDARD,
        (t) => t.replace('| Document | Target words | Limit |', '| Document | Target | Limit |'),
        STANDARD,
        /the table "Document, Target words, Limit" is missing/,
    ],
    ['a British spelling', 'README.md', append('The colour is right.'), 'README.md', /"colour" is British spelling/],
    [
        'a path in a temporary folder, in a published review',
        'docs/reviews/2026-12/reports/KA.md',
        append('`/tmp/run.mjs`'),
        'docs/reviews/2026-12/reports/KA.md',
        /temporary folder/,
    ],
    [
        'the same in a folder with a name that git ignores at the top alone',
        'docs/reviews/2026-12/evidence/review/PERF/out/ops.json',
        append('/tmp/ops.json'),
        'docs/reviews/2026-12/evidence/review/PERF/out/ops.json',
        /temporary folder/,
    ],
    [
        'a script that package.json lacks',
        ARCHITECTURE,
        append('Run `npm run no-such-script`.'),
        ARCHITECTURE,
        /package\.json has no script "no-such-script"/,
    ],
    [
        'a missing script in a code block',
        'README.md',
        append('```sh\nnpm run no-such-script\n```'),
        'README.md',
        /package\.json has no script "no-such-script"/,
    ],
    [
        'a path that does not exist',
        ARCHITECTURE,
        append('See `build/gone.mjs`.'),
        ARCHITECTURE,
        /no file or folder build\/gone\.mjs/,
    ],
    [
        'a file name that no folder holds',
        ARCHITECTURE,
        append('See `gone.mjs`.'),
        ARCHITECTURE,
        /no file or folder gone\.mjs/,
    ],
    [
        'a file without a type that does not exist',
        ARCHITECTURE,
        append('See `_gone`.'),
        ARCHITECTURE,
        /no file or folder _gone/,
    ],
    [
        'a hidden file that does not exist',
        ARCHITECTURE,
        append('See `.node-gone`.'),
        ARCHITECTURE,
        /no file or folder \.node-gone/,
    ],
    [
        'a missing path in a block of shell commands',
        'README.md',
        append('```bash\nnode build/gone.mjs\n```'),
        'README.md',
        /no file or folder build\/gone\.mjs/,
    ],
    [
        'a missing path in a block without a language',
        'README.md',
        append('```\nnode build/gone.mjs\n```'),
        'README.md',
        /no file or folder build\/gone\.mjs/,
    ],
    [
        'a work item that the roadmap shows as it was',
        DESIGN,
        (t) => t.replace('| D999-1 | Sample | 0 | S |', '| D999-1 | Sample | 0 | M |'),
        'docs/roadmap.md',
        /the table is out of date: run npm run update:docs/,
    ],
    [
        'a pattern that no file matches',
        ARCHITECTURE,
        append('See `tests/*.gone.mjs`.'),
        ARCHITECTURE,
        /no file or folder tests\/\*\.gone\.mjs/,
    ],
    [
        'a living page without a box in the form of the truth pass',
        TRUTH_PASS,
        (t) => t.replace('docs/glossary.md: ', 'README.md: '),
        TRUTH_PASS,
        /no box names the living page docs\/glossary\.md/,
    ],
    [
        'a box for a page that is gone',
        TRUTH_PASS,
        (t) => t.replace('"README.md: ', '"README.md, docs/gone.md: '),
        TRUTH_PASS,
        /docs\/gone\.md is no living page/,
    ],
    [
        'a box for a folder without living pages',
        TRUTH_PASS,
        (t) => t.replace('"README.md: ', '"README.md, docs/limitations/retired/: '),
        TRUTH_PASS,
        /docs\/limitations\/retired\/ is no living page/,
    ],
    [
        'a box that does not say what its page is compared with',
        TRUTH_PASS,
        (t) => t.replace('"README.md: ', '"README.md, docs/glossary.md"\n        - label: "README.md: '),
        TRUTH_PASS,
        /a box must be like/,
    ],
    [
        'a box that compares its page with a file that is gone',
        TRUTH_PASS,
        (t) => t.replace('"README.md: ', '"README.md: the code in build/gone.mjs. '),
        TRUTH_PASS,
        /no file or folder build\/gone\.mjs$/,
    ],
    [
        'a script that is gone in the form of the truth pass',
        TRUTH_PASS,
        (t) => t.replace('npm run update:docs', 'npm run gone'),
        TRUTH_PASS,
        /package\.json has no script "gone"/,
    ],
];
for (const [name, target, edit, where, message, also] of FAULTS)
    test(`fails on ${name}`, () => {
        change(target, edit);
        const errors = check().errors.filter((e) => e.file !== also);
        assert.equal(errors.length, 1, show(errors).join('\n'));
        assert.equal(errors[0].file, where);
        assert.match(errors[0].message, new RegExp(message));
    });

test('fails when a script or a file that a document names is renamed', () => {
    change('README.md', append('Run `npm run check:docs`. The headers are in `_headers`.'));
    change('package.json', (t) => t.replace('"check:docs"', '"check:renamed"'));
    fs.renameSync(file('_headers'), file('_renamed'));
    const errors = show(check().errors).join('\n');
    assert.match(errors, /^README\.md:\d+: package\.json has no script "check:docs"$/m);
    assert.match(errors, /^README\.md:\d+: no file or folder _headers$/m);
});

test('fails when a living page comes, goes, or loses the form of the truth pass', () => {
    change('docs/runbooks/sample.md', () => '# Sample\n');
    change('docs/runbooks/README.md', append('[Sample](sample.md)'));
    fs.rmSync(file(ARCHITECTURE));
    const errors = show(check().errors);
    assert.ok(errors.includes(`${TRUTH_PASS}:1: no box names the living page docs/runbooks/sample.md`));
    assert.ok(errors.some((e) => e.startsWith(TRUTH_PASS) && e.endsWith(`${ARCHITECTURE} is no living page`)));
    fs.rmSync(file(TRUTH_PASS));
    assert.ok(show(check().errors).includes(`${TRUTH_PASS}:1: no box names the living page README.md`));
});

test('fails without a template', () => {
    fs.rmSync(file('docs/decisions/TEMPLATE.md'));
    assert.ok(show(check().errors).includes('docs/decisions/TEMPLATE.md:1: the template is missing'));
});

test('allows what the standard allows', () => {
    change(DESIGN, append(`## Changes after acceptance\n\n${over('Design')}`));
    change(
        'docs/glossary.md',
        append(
            '`[Gone](gone)`\n\n```text\n[Gone](gone.md) and the colour of `gone.mjs`\n```\n\n<!-- [Gone](gone.md) -->',
        ),
    );
    change(
        'docs/glossary.md',
        append('[Map](<README.md> \'Title\'), <a href="decisions/TEMPLATE.md#context">context</a>.'),
    );
    change(
        ARCHITECTURE,
        append(
            'A call of `.toFixed`, a `.step` file and the field `license`. In `tests/`, `check-docs.test.mjs` is one of `*.test.mjs`.',
        ),
    );
    change('docs/reviews/2026-12/README.md', append('The colour of `gone/gone.mjs`, by `npm run gone`.'));
    assert.deepEqual(show(check().errors), []);
});

/** Accepts the sample design on the branch, and edits one more document in the same commit. */
const acceptAndEdit = (name) => {
    setStatus('Proposed', 'Accepted');
    if (name) change(name, append('One more sentence.'));
    commit('Accept the sample');
};

test('an acceptance changes status lines and their index cells, and nothing else', () => {
    setStatus('Proposed', 'Accepted');
    assert.deepEqual(show(check('HEAD').errors), []);

    change(DESIGN, (t) => t.replace('## Goals', 'One more sentence.\n\n## Goals'));
    change(INDEX, append('One more sentence.'));
    change('README.md', append('One more sentence.'));
    const { errors } = check('HEAD');
    assert.deepEqual(errors.map((e) => e.file).sort(), ['README.md', INDEX, DESIGN].sort());
    for (const e of errors)
        assert.match(
            e.message,
            /changes more than a status, in a pull request that sets docs\/designs\/D999-sample\.md to Accepted/,
        );
    // the same edits are nobody's concern once the design is accepted
    commit('After');
    assert.deepEqual(show(check('HEAD').errors), []);
});

test('warns, without failing, about a frozen document and a record that starts out Accepted', () => {
    const warned = () => {
        const { errors, warnings } = check('HEAD');
        assert.deepEqual(show(errors), []);
        return warnings.map((w) => `${w.file}: ${w.message.split(':')[0]}`).sort();
    };
    // what the standard asks for
    change(RECORD, append('- One more place in the code.'));
    change('docs/reviews/2026-12/measurements.md', append('A measurement made later.'));
    change(DESIGN, append('One more sentence.'));
    assert.deepEqual(warned(), []);

    setStatus('Proposed', 'Implemented');
    commit('Implement the sample');
    change(DESIGN, append('A correction.'));
    change(RECORD, (t) => t.replace('## Decision\n', '## Decision\n\nA correction.\n'));
    change('docs/reviews/2026-12/reports/KA.md', append('A correction.'));
    change(LESSON, append('A correction.'));
    change('docs/decisions/9998-new.md', () => fromTemplate('decisions', '9998', 'Accepted'));
    update();
    assert.deepEqual(warned(), [
        'docs/decisions/9998-new.md: the record is new and already Accepted',
        `${RECORD}: the document is frozen`,
        `${DESIGN}: the document is frozen`,
        `${LESSON}: the document is frozen`,
        'docs/reviews/2026-12/reports/KA.md: the document is frozen',
    ]);
});

const run = (...args) => spawnSync(process.execPath, [file('build/check-docs.mjs'), ...args], { encoding: 'utf8' });

test('the command reports each error with its place, and its exit code says whether there was one', () => {
    assert.equal(run('--base', 'HEAD').status, today.length ? 1 : 0);
    change('README.md', () => '# Plumbline\n\n[Gone](gone.md)\n');
    const { status, stdout } = run();
    assert.equal(status, 1);
    assert.match(stdout, /^error: README\.md:3: the link gone\.md leads to no file$/m);
    assert.equal(run('--base', 'no-such-commit').status, 2);
});

test('the command compares the branch with the commit it is given, or else with origin/main', () => {
    acceptAndEdit('README.md');
    const fault = /^error: README\.md:1: changes more than a status/m;
    const given = run('--base', 'before');
    assert.equal(given.status, 1);
    assert.match(given.stdout, fault);

    assert.doesNotMatch(run().stdout, fault);
    git('update-ref', 'refs/remotes/origin/main', 'before');
    assert.match(run().stdout, fault);
    git('update-ref', '-d', 'refs/remotes/origin/main');
});

test('the command does not blame a branch for what its base has gained since', () => {
    acceptAndEdit();
    git('checkout', '--quiet', '-B', 'newer', 'before');
    change('README.md', append('Work of somebody else.'));
    commit('Move on');
    git('checkout', '--quiet', 'work');
    const { status, stdout } = run('--base', 'newer');
    assert.doesNotMatch(stdout, /changes more than a status/);
    assert.equal(status, today.length ? 1 : 0, stdout);
});
