// Rewrites the tables that repeat what designs, decision records, review reports and limitations say.
//   npm run update:docs
// The sentences of those pages stay as they are, and so does what only the page holds: the order of work,
// the issue numbers, and which design owns a finding or why none does.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cells, DESIGN, facts, LIMITATION, RECORD, REPORT, sections, tables, withoutComments } from './docs-lib.mjs';

const INDEX = 'docs/designs/README.md',
    RECORDS = 'docs/decisions/README.md',
    ROADMAP = 'docs/roadmap.md',
    COVERAGE = 'docs/designs/coverage.md',
    LIMITS = 'docs/limitations/README.md';
const SIZES = ['S', 'M', 'L', 'XL'];

const row = (...values) => `| ${values.join(' | ')} |`.replace(/ {2}(?=\|)/g, ' ');
const title = (text) => text.match(/^# \S+ (.+)$/m)?.[1] || '';
const firstSentence = (text) =>
    (withoutComments(text)
        .replace(/\s+/g, ' ')
        .trim()
        .match(/^(?:`[^`]*`|[^.!?`])+[.!?]+(?=\s|$)/) || [''])[0];
const count = (list, value) => list.filter((x) => x === value).length;
/** The finding numbers of a line such as "2026-12 review: PERF-3 to 6, UX-1". */
function findingsIn(line = '') {
    const found = new Set();
    for (const [, key, from, to] of line.matchAll(/\b([A-Z][A-Z0-9]*)-(\d+)(?: to (\d+))?\b/g))
        for (let n = Number(from); n <= Number(to || from); n++) found.add(`${key}-${n}`);
    return found;
}

/**
 * The pages with their tables brought up to date, for the Markdown files of the repository as a map from path to text.
 * `problems` lists what a person has to settle, as { file, line, message }.
 */
export function updateTables(docs) {
    const pages = new Map(),
        problems = [];
    const matching = (re) => [...docs].filter(([f]) => re.test(f)).sort(([a], [b]) => (a < b ? -1 : 1));
    const designs = matching(DESIGN).map(([file, text]) => {
        const has = sections(text),
            head = facts(text),
            body = (name) => has.find((s) => s.name === name)?.body || '';
        const items = (tables(body('Work items'))[0]?.rows.slice(1) || []).map(
            ({ cells: [id, deliverable, phase, size, after] }) => ({
                id,
                phase,
                size,
                file: path.posix.basename(file),
                after: after === 'None' ? '' : after,
                deliverable: deliverable.replace(/\]\((?=D\d{3}-)/g, '](designs/').replace(/\]\(\.\.\//g, ']('), // seen from docs/
            }),
        );
        return {
            id: file.match(DESIGN)[1],
            file: path.posix.basename(file),
            title: title(text),
            area: head.Area,
            phase: head.Phase,
            status: head.Status,
            addresses: findingsIn(head.Addresses),
            summary: firstSentence(body('Summary')),
            items,
        };
    });
    /** Replaces the rows of the tables of a page that `rewrite` knows by their header. */
    const page = (file, rewrite) => {
        const lines = docs.get(file).split('\n');
        for (const table of tables(docs.get(file)).reverse()) {
            const rows = rewrite(table.header.join(), table.rows.slice(1), table.line);
            if (rows) lines.splice(table.line + 1, table.rows.length - 1, ...rows);
        }
        pages.set(file, lines.join('\n'));
    };

    page(INDEX, (header, rows) => {
        if (header !== 'ID,Design,Phase,Status,Proposes') return null;
        const line = (d) =>
            row(`[${d.id}](${d.file})`, d.title, d.area === 'All' ? 'All' : d.phase, d.status, d.summary);
        const known = rows.map((r) => r.cells[1].match(/^\*\*(.+)\*\*$/)?.[1]).filter(Boolean);
        const parts = designs.filter((d) => d.id !== 'D000'),
            areas = new Set([...known, ...parts.map((d) => d.area)]);
        return [
            ...designs
                .filter((d) => d.id === 'D000')
                .map((d) => row(`[${d.id}](${d.file})`, d.title, 'All', d.status, d.summary)),
            ...[...areas].flatMap((area) => {
                const of = parts.filter((d) => d.area === area);
                return of.length ? [row('', `**${area}**`, '', '', ''), ...of.map(line)] : [];
            }),
        ];
    });

    page(RECORDS, (header) =>
        header !== 'Record,Decision,Status,Date'
            ? null
            : matching(RECORD).map(([file, text]) => {
                  const { Status: status, Date: date } = facts(text);
                  return row(`[ADR-${file.match(RECORD)[1]}](${path.posix.basename(file)})`, title(text), status, date);
              }),
    );

    page(LIMITS, (header) =>
        header !== 'What does not work,What to do instead'
            ? null
            : matching(LIMITATION)
                  .filter(([file]) => file.match(LIMITATION)[1] === 'live')
                  .map(([file, text]) =>
                      row(
                          `[${text.match(/^# (.+)$/m)?.[1]}](live/${path.posix.basename(file)})`,
                          facts(text)['What to do instead'],
                      ),
                  ),
    );

    // The page gives the order. An item that is new to a phase goes below the last item of its design or that it waits for.
    const items = new Map(designs.flatMap((d) => d.items).map((i) => [i.id, i]));
    const order = [],
        issues = new Map(),
        phases = [];
    for (const { name, body, line } of sections(docs.get(ROADMAP))) {
        const phase = name.match(/^Phase (\d+):/)?.[1];
        if (phase === undefined) continue;
        const listed = (tables(body)[0]?.rows.slice(1) || []).map((r) => ({
            id: r.cells[1].match(/^\[(D\d{3}-\d+)\]/)?.[1],
            issue: r.cells[5],
        }));
        for (const { id, issue } of listed) issues.set(id, issue);
        const here = listed.map((l) => l.id).filter((id) => items.get(id)?.phase === phase);
        for (const item of [...items.values()].filter((i) => i.phase === phase && !here.includes(i.id))) {
            const above = here.findLastIndex(
                (id) => items.get(id).file === item.file || item.after.split(', ').includes(id),
            );
            here.splice(above < 0 ? here.length : above + 1, 0, item.id);
        }
        phases.push({ phase, ids: here, first: order.length + 1 });
        for (const id of here) {
            const late = items
                .get(id)
                .after.split(', ')
                .filter((a) => items.has(a) && !order.includes(a));
            if (late.length)
                problems.push({
                    file: ROADMAP,
                    line,
                    message: `${id} is listed before ${late.join(' and ')}, which it waits for: move its row`,
                });
            order.push(id);
        }
    }
    for (const item of items.values())
        if (!order.includes(item.id))
            problems.push({
                file: ROADMAP,
                line: 1,
                message: `${item.id} is in phase ${item.phase}, which the roadmap does not have`,
            });
    const sizes = (ids) =>
        SIZES.map(
            (s) =>
                `${count(
                    ids.map((id) => items.get(id).size),
                    s,
                )} ${s}`,
        ).join(', ');
    let at = phases.length;
    page(ROADMAP, (header, rows) => {
        if (header === 'Order,Work item,Deliverable,Size,After,Issue') {
            const { ids, first } = phases[--at]; // the last table comes first
            return ids.map((id, i) => {
                const { file, deliverable, size, after } = items.get(id);
                return row(
                    first + i,
                    `[${id}](designs/${file}#work-items)`,
                    deliverable,
                    size,
                    after,
                    issues.get(id) || '',
                );
            });
        }
        if (header !== 'Phase,Outcome,Work items,Sizes') return null;
        return rows.map(({ cells: [phase, outcome] }) => {
            const ids =
                outcome === '**Total**' ? order : phases.find((p) => phase.startsWith(`[${p.phase} `))?.ids || [];
            return row(phase, outcome, ids.length, sizes(ids));
        });
    });

    const cited = new Map();
    for (const {
        cells: [id, , , design],
    } of tables(docs.get(COVERAGE))
        .filter((t) => t.header[0] === 'Finding' && t.header[1] === 'Severity')
        .flatMap((t) => t.rows.slice(1)))
        cited.set(id, design);
    const answer = (id) => {
        const by = designs.filter((d) => d.addresses.has(id)),
            now = cited.get(id) || '';
        if (/^(None needed|Not planned): ./.test(now)) return now;
        const all = [now, ...by.filter((d) => !now.includes(`[${d.id}]`)).map((d) => `[${d.id}](${d.file})`)]
            .filter(Boolean)
            .join(', ');
        if (!all)
            problems.push({
                file: COVERAGE,
                line: 1,
                message: `no design addresses ${id}: write "None needed: ..." or "Not planned: ..." in its row`,
            });
        return all;
    };
    const answers = new Map();
    for (const [file, text] of matching(REPORT)) {
        const key = file.match(REPORT)[1],
            found = [];
        for (const part of text.split(/^(?=### )/m)) {
            const [, id, name] = part.match(/^### ([A-Z][A-Z0-9]*-\d+): (.+)/) || [];
            if (id)
                found.push(row(id, part.match(/^Severity: (\w+)/m)?.[1], name.trim().replace(/\|/g, '/'), answer(id)));
        }
        answers.set(key, found);
    }
    const groups = sections(docs.get(COVERAGE));
    page(COVERAGE, (header, _rows, line) => {
        if (header === 'Finding,Severity,Title,Design')
            return answers.get(groups.findLast((s) => s.line < line).name.split(':')[0]);
        if (header !== ',Findings') return null;
        const all = [...answers.values()].flat().map((r) => cells(r)[3]);
        const none = all.filter((c) => c.startsWith('None needed:')).length,
            no = all.filter((c) => c.startsWith('Not planned:')).length;
        return [
            row('Addressed by a design', all.length - none - no),
            row('No action needed', none),
            row('Not planned', no),
        ];
    });
    return { pages, problems };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
    const files = fs
        .readdirSync(path.join(root, 'docs'), { recursive: true })
        .filter((f) => f.endsWith('.md'))
        .map((f) => path.posix.join('docs', f));
    const { pages, problems } = updateTables(
        new Map(files.map((f) => [f, fs.readFileSync(path.join(root, f), 'utf8')])),
    );
    for (const [file, text] of pages) {
        if (fs.readFileSync(path.join(root, file), 'utf8') === text) continue;
        fs.writeFileSync(path.join(root, file), text);
        console.log(`updated ${file}`);
    }
    for (const { file, line, message } of problems) console.error(`error: ${file}:${line}: ${message}`);
    process.exitCode = problems.length ? 1 : 0;
}
