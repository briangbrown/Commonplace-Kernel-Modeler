// The quarantine (D005): tests that fail with no cause in the change, listed in tests/quarantine.json.
// Each entry has the test's file, its title and the number of its issue. `npm run test:node` and the browser tests
// skip exactly these, and the nightly run plays them. The list is checked by `npm run check:code`.
//   node tests/quarantine.mjs    runs the listed tests, and no other
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tell } from '../build/nightly-issue.mjs';

export const MOST = 5;
const LIST = 'tests/quarantine.json';
/** With this variable set, the browser tests run the listed ones too. */
export const WANTED = 'PLUMBLINE_QUARANTINE';

/** @typedef {{ file: string, title: string, issue: number }} Entry */
/** @returns {Entry[]} */
export const readQuarantine = (root) => JSON.parse(fs.readFileSync(path.join(root, LIST), 'utf8'));

const naming =
    ({ file, title }) =>
    (e) =>
        e.file === file && e.title === title;
const inBrowser = ({ file }) => file.endsWith('.spec.mjs');
const escaped = (text) => text.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
/** The pattern that the Node runner takes for exactly these titles. It tries each on the title of a test, alone and with its suites. */
export const exactly = (titles) => `/^(?:${titles.map(escaped).join('|')})$/`;

/** The entry of a browser test that has to be skipped now, if it has one. `file` is a whole path. */
export function skippedBrowserTest(root, file, title) {
    if (process.env[WANTED]) return undefined;
    const name = path.relative(root, file).replaceAll(path.sep, '/');
    return readQuarantine(root).find(naming({ file: name, title }));
}

function node(root, args, options = {}) {
    // a runner that is started by a test would take itself for a part of that test
    const { NODE_TEST_CONTEXT, ...env } = process.env;
    const { status, stdout } = spawnSync(process.execPath, args, {
        cwd: root,
        encoding: 'utf8',
        maxBuffer: Infinity,
        env: { ...env, [WANTED]: '1' },
        ...options,
    });
    return { status, stdout };
}
const PLAYWRIGHT = ['node_modules/@playwright/test/cli.js', 'test'];
const nodeTest = ({ file, title }) => [`--test-name-pattern=${exactly([title])}`, file];

/** Every browser test, as its file and title. */
export function listBrowserTests(root) {
    const { stdout } = node(root, [...PLAYWRIGHT, '--list', '--reporter=json', '--project=full']);
    const titles = (suite) => [...(suite.specs ?? []).map((s) => s.title), ...(suite.suites ?? []).flatMap(titles)];
    const { config, suites } = JSON.parse(stdout);
    // Playwright names the real folder, and `root` can lead there through a link, as a Mac's temporary folder does.
    const real = fs.realpathSync(root),
        name = (file) => path.relative(real, path.join(config.rootDir, file)).replaceAll(path.sep, '/');
    return suites.flatMap((s) => titles(s).map((title) => ({ file: name(s.file), title })));
}
const RESULT = /^( *)(?:not )?ok \d+ - (.*)\n *---\n(?:.*\n)*? *type: '(\w+)'/gm;
/**
 * What in this file has this title, each as 'test' or 'suite'. The runner lists nothing, so the tests run.
 * It takes the title of a test alone, and with the titles of its suites before it.
 */
function findNodeTests(root, entry) {
    const { stdout } = node(root, ['--test', '--test-reporter=tap', '--test-timeout=60000', ...nodeTest(entry)]);
    const title = entry.title.replace(/[\\#]/g, '\\$&'),
        results = [];
    for (const [, { length: depth }, name, type] of stdout.matchAll(RESULT)) {
        // a suite follows what it holds, which stands further in
        for (const r of results.filter((x) => x.depth > depth)) Object.assign(r, { depth, full: `${name} ${r.full}` });
        results.push({ depth, name, full: name, type });
    }
    return results.filter((r) => r.name === title || r.full === title).map((r) => r.type);
}

/** What is wrong with an entry, or ''. `find` answers what it names, each as 'test' or 'suite'. */
function wrongWith(entry, all, find) {
    const { file, title, issue, ...more } = entry ?? {};
    if (typeof file !== 'string' || typeof title !== 'string' || !title || Object.keys(more).length)
        return 'an entry has a "file", a "title" and an "issue", and nothing else';
    if (!Number.isSafeInteger(issue) || issue < 1) return 'it has no issue: give the number of an issue on GitHub';
    if (all.filter(naming(entry)).length > 1) return 'it is listed twice';
    const found = find(entry);
    if (found.includes('suite')) return `it is a suite in ${file}: give the title of one test in it`;
    if (found.length !== 1) return `${file} has ${found.length || 'no'} test${found.length ? 's' : ''} with this title`;
    return '';
}

/** What is wrong with the list, for `npm run check:code`. */
export function checkQuarantine(root) {
    const entries = readQuarantine(root),
        found = [];
    let browser;
    const find = (entry) => {
        if (!fs.existsSync(path.join(root, entry.file))) return [];
        if (!inBrowser(entry)) return findNodeTests(root, entry);
        browser ??= listBrowserTests(root);
        return browser.filter(naming(entry)).map(() => 'test');
    };
    if (!Array.isArray(entries)) found.push('it is not a list');
    else {
        if (entries.length > MOST)
            found.push(`it has ${entries.length} entries, and ${MOST} are allowed: repair one of these tests`);
        for (const entry of entries) {
            const wrong = wrongWith(entry, entries, find);
            if (wrong) found.push(`"${entry?.title}": ${wrong}`);
        }
    }
    return found.map((words) => ({ file: LIST, line: 1, message: `quarantine: ${words}` }));
}

/** Runs the listed tests, each alone. Answers those that failed. */
function runListed(root) {
    return readQuarantine(root).filter((entry) => {
        const { file, title, issue } = entry;
        console.log(`\n${file}: "${title}", issue ${issue}`);
        const args = inBrowser(entry)
            ? [...PLAYWRIGHT, '--project=full', file, '--grep', `${escaped(title)}(?: @|$)`]
            : ['--test', ...nodeTest(entry)];
        return node(root, args, { stdio: 'inherit' }).status !== 0;
    });
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const root = path.join(import.meta.dirname, '..'),
        failed = runListed(root);
    const words = failed.map(({ file, title, issue }) => `${file}: "${title}", issue ${issue}, failed`);
    console.log(`\n${words.join('\n')}\n${readQuarantine(root).length} tests in quarantine, ${failed.length} failed.`);
    if (failed.length) process.exitCode = 1;
    tell(words.join('\n'));
}
