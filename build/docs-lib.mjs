// Reads the Markdown of the documentation, for build/check-docs.mjs and build/doc-tables.mjs.
import path from 'node:path';

export const DESIGN = /^docs\/designs\/(D\d{3})-[^/]+\.md$/;
export const RECORD = /^docs\/decisions\/(\d{4})-[^/]+\.md$/;
export const LIMITATION = /^docs\/limitations\/(live|retired)\/([^/]+)\.md$/;
export const REPORT = /^docs\/reviews\/[^/]+\/reports\/([A-Z0-9]+)\.md$/;
export const CHANGES = 'Changes after acceptance';

/** Replaces each match by spaces, so that what is left keeps its line numbers. */
const blank = (text, re) => text.replace(re, (m) => m.replace(/[^\n]/g, ' '));
const withoutFences = (text) => blank(text, /^ *```[\s\S]*?^ *``` *$/gm);
export const withoutCode = (text) => blank(withoutFences(text), /`[^`\n]*`/g);
export const withoutComments = (text) => blank(text, /<!--[\s\S]*?-->/g);
export const lineAt = (text, index) => text.slice(0, index).split('\n').length;

/** The cells of a table row, split as GitHub does: at every pipe without a backslash, even in code. */
export const cells = (line) =>
    line
        .trim()
        .replace(/^\|/, '')
        .replace(/(?<!\\)\|$/, '')
        .split(/(?<!\\)\|/)
        .map((c) => c.trim());

/** Every table, as { line, header, rows: [{ line, cells }] }. The rule under the header is the first row. */
export function tables(text) {
    const lines = withoutFences(text).split('\n'),
        found = [];
    for (let i = 0; i < lines.length; i++) {
        if (!/^\s*\|/.test(lines[i])) continue;
        const table = { line: i + 1, header: cells(lines[i]), rows: [] };
        while (/^\s*\|/.test(lines[++i] || '')) table.rows.push({ line: i + 1, cells: cells(lines[i]) });
        found.push(table);
    }
    return found;
}

/** The second-level sections, as { name, line, body }. */
export function sections(text) {
    const lines = withoutFences(text).split('\n');
    const starts = lines.flatMap((l, i) => (l.startsWith('## ') ? [i] : []));
    return starts.map((from, k) => ({
        name: lines[from].slice(3).trim(),
        line: from + 1,
        body: lines.slice(from + 1, starts[k + 1]).join('\n'),
    }));
}

/** The rows of the table under the title. */
export const facts = (text) =>
    Object.fromEntries((tables(text)[0]?.rows.slice(1) || []).map((r) => [r.cells[0], r.cells.slice(1).join(' | ')]));

/** The words that count toward a limit: no code blocks, comments, link targets or changes after acceptance. */
export function words(text) {
    const counted = withoutComments(withoutFences(text))
        .replace(new RegExp(`^## ${CHANGES}\\n[\\s\\S]*?(?=^## |(?![\\s\\S]))`, 'm'), ' ')
        .replace(/\]\([^)]*\)/g, ']')
        .replace(/[|*_`#>[\]]/g, ' ');
    return (counted.match(/[A-Za-z0-9][A-Za-z0-9'’.,:/%-]*/g) || []).length;
}

/** The addresses GitHub gives the headings of a document. */
export function anchors(text) {
    const seen = new Map(),
        all = new Set();
    for (const [, heading] of withoutFences(text).matchAll(/^#{1,6} (.+)$/gm)) {
        const slug = heading
            .trim()
            .toLowerCase()
            .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
            .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, '')
            .replace(/\s/g, '-');
        const n = seen.get(slug) || 0;
        seen.set(slug, n + 1);
        all.add(n ? `${slug}-${n}` : slug);
    }
    return all;
}

// Whatever follows the target, such as a title, does not matter. A target with a space is in angle brackets or quotes.
const LINK =
    /(?:\]\(|^ *\[[^\]]+\]:)\s*(?:<([^>\n]+)>|([^)\s<]+))|\s(?:src|href)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s"'>]+))/gim;

/** The targets of links and pictures inside the repository, in Markdown or HTML, as { href, file, anchor, index }. */
export function links(from, text) {
    const prose = withoutComments(withoutCode(text)),
        found = [];
    for (const m of prose.matchAll(LINK)) {
        const href = m.slice(1).find(Boolean);
        if (/^[a-z][a-z0-9+.-]*:/i.test(href)) continue;
        const [target, anchor] = href.split('#');
        found.push({
            href,
            anchor,
            file: target ? path.posix.join(path.posix.dirname(from), target).replace(/\/$/, '') : from,
            index: m.index,
        });
    }
    return found;
}
