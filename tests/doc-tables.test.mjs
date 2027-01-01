// The tables that `npm run update:docs` writes, tested on a small set of made-up documents (D027).
import assert from 'node:assert/strict';
import test from 'node:test';
import { updateTables } from '../build/doc-tables.mjs';

const INDEX = 'docs/designs/README.md',
    RECORDS = 'docs/decisions/README.md',
    ROADMAP = 'docs/roadmap.md',
    COVERAGE = 'docs/designs/coverage.md',
    LIMITS = 'docs/limitations/README.md';

const facts = (rows) => `| | |\n| --- | --- |\n${rows.map(([k, v]) => `| ${k} | ${v} |`).join('\n')}\n`;
const table = (header, ...rows) =>
    `| ${header.join(' | ')} |\n|${' --- |'.repeat(header.length)}\n${rows.map((r) => `${r}\n`).join('')}`;
const design = ({
    id,
    title,
    area = 'Data',
    phase = '0',
    status = 'Proposed',
    addresses = 'None',
    summary = 'One sentence. And another.',
    items = [],
}) =>
    `# ${id} ${title}\n\n${facts([
        ['Status', status],
        ['Area', area],
        ['Phase', phase],
        ['Addresses', addresses],
    ])}\n## Summary\n\n${summary}\n\n## Work items\n\n`
    + table(
        ['ID', 'Deliverable', 'Phase', 'Size', 'Depends on', 'Done when'],
        ...items.map((i) => `| ${i} | It works. |`),
    );
const report = (...findings) =>
    `# Report\n${findings.map(([id, severity, title]) => `\n### ${id}: ${title}\n\nSeverity: ${severity}\n`).join('')}`;
const phase = (name, ...rows) =>
    `## ${name}\n\nWhat the phase is for.\n\n${table(['Order', 'Work item', 'Deliverable', 'Size', 'After', 'Issue'], ...rows)}`;

/** The five pages with empty tables, two designs with an overview, one record, one report and two limitations. */
const documents = () =>
    new Map([
        [INDEX, `# Designs\n\n${table(['ID', 'Design', 'Phase', 'Status', 'Proposes'])}\nThe end.\n`],
        [RECORDS, `# Records\n\n${table(['Record', 'Decision', 'Status', 'Date'])}`],
        [
            ROADMAP,
            `# Roadmap\n\n${table(['Phase', 'Outcome', 'Work items', 'Sizes'], '| [0 Ground](#phase-0-ground) | It holds. | | |', '| [1 Walls](#phase-1-walls) | They stand. | | |', '| | **Total** | | |')}\n${phase('Phase 0: Ground')}\n${phase('Phase 1: Walls')}`,
        ],
        [
            COVERAGE,
            `# Coverage\n\n${table(['', 'Findings'])}\n## OPS: Operations\n\n${table(['Finding', 'Severity', 'Title', 'Design'])}`,
        ],
        [
            'docs/designs/D000-overview.md',
            design({
                id: 'D000',
                title: 'Overview',
                area: 'All',
                phase: 'All',
                summary: 'It says `where. to` go. More.',
            }),
        ],
        [
            'docs/designs/D001-base.md',
            design({
                id: 'D001',
                title: 'Base',
                area: 'Foundations',
                phase: '0, 1',
                status: 'Accepted',
                addresses: 'Review: OPS-1 to 2',
                items: ['D001-1 | A [slab](D002-files.md) | 0 | S | None', 'D001-2 | Walls | 1 | L | D001-1, D002-1'],
            }),
        ],
        [
            'docs/designs/D002-files.md',
            design({
                id: 'D002',
                title: 'Files',
                addresses: 'Review: OPS-2',
                items: ['D002-1 | A [file](../glossary.md) | 0 | M | D001-1'],
            }),
        ],
        [
            'docs/decisions/0001-one.md',
            `# ADR-0001 One rule\n\n${facts([
                ['Status', 'Accepted'],
                ['Date', '2026-12-31'],
            ])}`,
        ],
        [
            'docs/reviews/2026-12/reports/OPS.md',
            report(['OPS-1', 'High', 'No gate'], ['OPS-2', 'Low', 'A | in a title']),
        ],
        [LIMITS, `# Limits\n\n${table(['What does not work', 'What to do instead'])}`],
        ['docs/limitations/live/walls.md', `# Walls lean\n\n${facts([['What to do instead', 'Prop them up.']])}`],
        ['docs/limitations/retired/roof.md', `# The roof leaks\n\n${facts([['What to do instead', 'Nothing.']])}`],
    ]);
/** Writes the pages into the documents, and returns what a person has to settle. */
const update = (docs) => {
    const { pages, problems } = updateTables(docs);
    for (const [file, text] of pages) docs.set(file, text);
    return problems;
};
/** The rows under a header that begins with this cell, as lines. */
const rows = (text, first) =>
    text
        .split('\n\n')
        .flatMap((part) => part.split('\n'))
        .reduce(
            ([all, on], line) =>
                line.startsWith(`| ${first} |`)
                    ? [all, true]
                    : on && line.startsWith('| ---')
                      ? [all, true]
                      : on && line.startsWith('|')
                        ? [[...all, line], true]
                        : [all, false],
            [[], false],
        )[0];
const change = (docs, file, from, to) => {
    assert.ok(docs.get(file).includes(from), `${file} has no ${from}`);
    docs.set(file, docs.get(file).replace(from, to));
};

test('fills every table from the documents, and leaves the sentences alone', () => {
    const docs = documents();
    assert.deepEqual(update(docs), []);
    assert.equal(
        docs.get(INDEX),
        `# Designs

| ID | Design | Phase | Status | Proposes |
| --- | --- | --- | --- | --- |
| [D000](D000-overview.md) | Overview | All | Proposed | It says \`where. to\` go. |
| | **Foundations** | | | |
| [D001](D001-base.md) | Base | 0, 1 | Accepted | One sentence. |
| | **Data** | | | |
| [D002](D002-files.md) | Files | 0 | Proposed | One sentence. |

The end.
`,
    );
    assert.deepEqual(rows(docs.get(RECORDS), 'Record'), [
        '| [ADR-0001](0001-one.md) | One rule | Accepted | 2026-12-31 |',
    ]);
    assert.deepEqual(rows(docs.get(ROADMAP), 'Phase'), [
        '| [0 Ground](#phase-0-ground) | It holds. | 2 | 1 S, 1 M, 0 L, 0 XL |',
        '| [1 Walls](#phase-1-walls) | They stand. | 1 | 0 S, 0 M, 1 L, 0 XL |',
        '| | **Total** | 3 | 1 S, 1 M, 1 L, 0 XL |',
    ]);
    assert.deepEqual(rows(docs.get(ROADMAP), 'Order'), [
        '| 1 | [D001-1](designs/D001-base.md#work-items) | A [slab](designs/D002-files.md) | S | | |',
        '| 2 | [D002-1](designs/D002-files.md#work-items) | A [file](glossary.md) | M | D001-1 | |',
        '| 3 | [D001-2](designs/D001-base.md#work-items) | Walls | L | D001-1, D002-1 | |',
    ]);
    assert.deepEqual(rows(docs.get(COVERAGE), 'Finding'), [
        '| OPS-1 | High | No gate | [D001](D001-base.md) |',
        '| OPS-2 | Low | A / in a title | [D001](D001-base.md), [D002](D002-files.md) |',
    ]);
    assert.match(
        docs.get(COVERAGE),
        /\| Addressed by a design \| 2 \|\n\| No action needed \| 0 \|\n\| Not planned \| 0 \|/,
    );
    assert.deepEqual(rows(docs.get(LIMITS), 'What does not work'), ['| [Walls lean](live/walls.md) | Prop them up. |']);
});

test('changes nothing when it runs again', () => {
    const docs = documents();
    update(docs);
    const before = [...docs];
    assert.deepEqual(update(docs), []);
    assert.deepEqual([...docs], before);
});

test("keeps the order of work and the issue numbers, and puts a new item below its design's last one", () => {
    const docs = documents();
    update(docs);
    change(
        docs,
        'docs/designs/D001-base.md',
        '| D001-1 | A [slab](D002-files.md) | 0 | S | None |',
        '| D001-1 | A [slab](D002-files.md) | 0 | S | None | It works. |\n| D001-3 | A drain | 0 | S | None |',
    );
    const [first, second] = rows(docs.get(ROADMAP), 'Order');
    // somebody gave the first two items their issues
    change(docs, ROADMAP, first, first.replace(/\| \|$/, '| [#7](https://example.com/7) |'));
    change(docs, ROADMAP, second, second.replace(/\| \|$/, '| [#8](https://example.com/8) |'));
    assert.deepEqual(update(docs), []);
    assert.deepEqual(
        rows(docs.get(ROADMAP), 'Order').map((r) =>
            [r.match(/^\| (\d+) \| \[(D\d+-\d+)\]/).slice(1), r.match(/#(\d)\]/)?.[1]].flat(),
        ),
        [
            ['1', 'D001-1', '7'],
            ['2', 'D001-3', undefined],
            ['3', 'D002-1', '8'],
            ['4', 'D001-2', undefined],
        ],
    );
});

test('takes an item that moved to another phase out of its old one, with its issue', () => {
    const docs = documents();
    update(docs);
    const [, second] = rows(docs.get(ROADMAP), 'Order');
    change(docs, ROADMAP, second, second.replace(/\| \|$/, '| [#8](https://example.com/8) |'));
    change(docs, 'docs/designs/D002-files.md', '(../glossary.md) | 0 |', '(../glossary.md) | 1 |');
    const [problem, ...others] = update(docs);
    assert.deepEqual(others, []);
    assert.match(problem.message, /^D001-2 is listed before D002-1, which it waits for: move its row$/);
    assert.deepEqual(
        rows(docs.get(ROADMAP), 'Order').map((r) => r.match(/\[(D\d+-\d+)\]/)[1]),
        ['D001-1', 'D001-2', 'D002-1'],
    );
    assert.match(docs.get(ROADMAP), /\| 3 \| \[D002-1\].*\| \[#8\]\(https:\/\/example\.com\/8\) \|\n/);
});

test('reports an item of a phase that the roadmap does not have', () => {
    const docs = documents();
    change(docs, 'docs/designs/D002-files.md', '(../glossary.md) | 0 |', '(../glossary.md) | 9 |');
    assert.ok(
        update(docs).some(
            ({ file, message }) =>
                file === ROADMAP && message === 'D002-1 is in phase 9, which the roadmap does not have',
        ),
    );
});

test('reports a finding that nobody took up, and keeps the reason of one that needs nothing', () => {
    const docs = documents();
    docs.set(
        'docs/reviews/2026-12/reports/OPS.md',
        report(
            ['OPS-1', 'High', 'No gate'],
            ['OPS-2', 'Low', 'Two'],
            ['OPS-3', 'Low', 'Three'],
            ['OPS-4', 'Low', 'Four'],
        ),
    );
    assert.deepEqual(
        update(docs).map((p) => p.message),
        ['OPS-3', 'OPS-4'].map(
            (id) => `no design addresses ${id}: write "None needed: ..." or "Not planned: ..." in its row`,
        ),
    );
    change(docs, COVERAGE, '| OPS-3 | Low | Three | |', '| OPS-3 | Low | Three | None needed: it is right. |');
    change(docs, COVERAGE, '| OPS-4 | Low | Four | |', '| OPS-4 | Low | Four | Not planned: nobody asked. |');
    assert.deepEqual(update(docs), []);
    assert.match(docs.get(COVERAGE), /\| OPS-3 \| Low \| Three \| None needed: it is right\. \|/);
    assert.match(
        docs.get(COVERAGE),
        /\| Addressed by a design \| 2 \|\n\| No action needed \| 1 \|\n\| Not planned \| 1 \|/,
    );
});

test('the design that owns a finding stays first', () => {
    const docs = documents();
    update(docs);
    change(
        docs,
        COVERAGE,
        '[D001](D001-base.md), [D002](D002-files.md)',
        '[D002](D002-files.md), [D001](D001-base.md)',
    );
    assert.deepEqual(update(docs), []);
    assert.match(docs.get(COVERAGE), /\| OPS-2 .* \| \[D002\]\(D002-files\.md\), \[D001\]\(D001-base\.md\) \|/);
});
