// Tests the tests: each seeded defect must fail the tests named for it (D005).
//   node tests/defects/run.mjs [<id> …]                     runs the tests named for each, as every pull request does
//   node tests/defects/run.mjs --whole [--part 2/13] [--workers 2] [<id> …]  runs every browser test on each, as the nightly run does
// --minutes 5 sets after how long the tests of one copy are stopped.
// With --whole, the copy `unbroken` comes first, which has no defect: a test that fails there proves nothing elsewhere.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, stripVTControlCharacters } from 'node:util';
import { tell } from '../../build/nightly-issue.mjs';
import { WANTED } from '../quarantine.mjs';
import { DEFECTS } from './defects.mjs';

/** @typedef {{ id: string, title: string, file?: string, find?: string, replace?: string, caughtBy: string[] }} Defect */
/** @typedef {{ file: string, title: string, status: string, errors: string[] }} Outcome */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SKIP = new Set(['.git', '.github', 'dist', 'docs', 'node_modules', 'out', 'test-results', 'tests']);
const COMMIT = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout?.trim();
/** @type {Defect} */
const UNBROKEN = { id: 'unbroken', title: 'The application as it is', caughtBy: [] };
/** How many copies are tested at once, with how many tests each, and after how long the tests of one copy are stopped. */
const NAMED = { copies: 3, workers: 1, minutes: 5 },
    WHOLE = { copies: 1, workers: 4, minutes: 30 };

/** How often the text that a defect changes occurs in the file that it names. */
export function occurrences({ file, find }) {
    const whole = path.join(root, file);
    return fs.existsSync(whole) ? fs.readFileSync(whole, 'utf8').split(find).length - 1 : 0;
}

/** What Playwright's report says of each test. One that never ended has the status `interrupted` or `skipped`. */
function outcomes(suite) {
    const here = (suite.specs ?? []).map((spec) => {
        const results = spec.tests.flatMap((t) => t.results);
        return {
            file: spec.file,
            title: spec.title,
            status: results.at(-1)?.status ?? 'skipped',
            errors: results.flatMap((r) => r.errors.map((e) => stripVTControlCharacters(e.message ?? ''))),
        };
    });
    return [...here, ...(suite.suites ?? []).flatMap(outcomes)];
}

/**
 * Runs the tests with these titles, or all, against a site. Answers what became of each, and what kept the runner from its work.
 * @returns {Promise<{ tests: Outcome[], trouble: string }>}
 */
function run(site, titles, { workers, minutes }) {
    const args = [
        path.join(root, 'node_modules/@playwright/test/cli.js'),
        'test',
        '--project=full',
        '--trace=off',
        `--workers=${workers}`,
        `--global-timeout=${minutes * 60_000}`,
        '--reporter=json',
        `--output=${path.join(site, '../test-results')}`,
    ];
    if (titles) args.push('--grep', titles.map((t) => t.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')).join('|'));
    return new Promise((done) => {
        const p = spawn(process.execPath, args, { cwd: root, env: { ...process.env, PLUMBLINE_ROOT: site } });
        let out = '',
            noise = '';
        p.stdout.on('data', (d) => {
            out += d;
        });
        p.stderr.on('data', (d) => {
            noise += d;
        });
        p.on('close', () => {
            try {
                const report = JSON.parse(out);
                done({
                    tests: report.suites.flatMap(outcomes),
                    trouble: [noise, ...report.errors.map((e) => stripVTControlCharacters(e.message))]
                        .join('\n')
                        .trim(),
                });
            } catch {
                done({ tests: [], trouble: noise + out }); // it did not get as far as a report
            }
        });
    });
}

// A test that broke down on the way, for example because the page did not start, proves nothing: its expectation must fail.
// Only the matcher's own words begin a line with `expect(`. The source lines that an error quotes begin with a number.
const noticed = ({ errors }) => errors.some((e) => /^(Error: )?expect\(/m.test(e));
/** @param {Outcome} test */
const reason = ({ errors, status }) => errors.join(' ').split('\n')[0] || status;
/** @param {[string, string?][]} tests The title of each, and what it did. */
const quote = (tests) => tests.map(([title, did]) => `“${title}”${did ? ` (${did})` : ''}`).join('; ');

/** Why this test does not notice the defect as it should, or ''. */
function unnoticed(title, tests) {
    const found = tests.filter((t) => t.title === title);
    if (found.length !== 1) return found.length ? `${found.length} tests have this title` : 'not found';
    return noticed(found[0]) ? '' : reason(found[0]);
}

/** What is wrong with the way the tests treat this copy, as lines. None when the defect is noticed as named. */
function judge(defect, { tests, trouble }) {
    /** @type {[string, string][]} */
    const named = defect.caughtBy.map((title) => [title, unnoticed(title, tests)]),
        wrong = named.filter(([, why]) => why),
        failed = defect === UNBROKEN ? tests.filter((t) => t.errors.length) : [],
        hung = tests.filter((t) => t.status === 'timedOut'),
        lines = [];
    if (wrong.length) lines.push(`these tests did not fail as they should: ${quote(wrong)}`);
    if (failed.length)
        lines.push(`these tests fail without a defect: ${quote(failed.map((t) => [t.title, reason(t)]))}`);
    if (hung.length) lines.push(`these tests hung until their time was over: ${quote(hung.map((t) => [t.title]))}`);
    if (trouble) lines.push(trouble);
    return lines;
}

/** Makes a copy of the sources, with the defect, and builds the site there: some tests read what the build writes. Answers the folder of the site. */
function buildCopy({ file, find, replace }, folder) {
    for (const name of fs.readdirSync(root))
        if (!SKIP.has(name)) fs.cpSync(path.join(root, name), path.join(folder, name), { recursive: true });
    fs.symlinkSync(path.join(root, 'node_modules'), path.join(folder, 'node_modules'), 'junction');
    // the libraries are the same for every copy, and the record that the second stage writes beside them is not
    fs.mkdirSync(path.join(folder, 'out'));
    for (const name of fs.readdirSync(path.join(root, 'out')))
        fs.symlinkSync(path.join(root, 'out', name), path.join(folder, 'out', name));
    if (file) {
        const broken = path.join(folder, file);
        fs.writeFileSync(
            broken,
            fs.readFileSync(broken, 'utf8').replace(find, () => replace),
        );
    }
    // the copy has no history, and the build takes the commit from this variable then, as it does at the host
    const env = { ...process.env, CF_PAGES_COMMIT_SHA: COMMIT };
    execFileSync(process.execPath, ['build/site.mjs'], { cwd: folder, env, stdio: ['ignore', 'ignore', 'pipe'] });
    return path.join(folder, 'dist');
}

/** Runs the tests on a copy with this defect. Answers what is wrong, as lines, and which tests noticed the defect. */
async function trial(defect, whole, limits) {
    const count = defect.file ? occurrences(defect) : 1;
    if (count !== 1) return { lines: [`stale: its text occurs ${count} times in ${defect.file}`], others: [] };
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), `defect-${defect.id}-`));
    try {
        let site;
        try {
            site = buildCopy(defect, folder);
        } catch (e) {
            return { lines: [`this copy could not be built: ${e.message}`], others: [] }; // the other copies still can
        }
        const result = await run(site, whole ? null : defect.caughtBy, limits);
        const others = result.tests.filter((t) => t.errors.length && !defect.caughtBy.includes(t.title));
        return { lines: judge(defect, result), others: whole ? others.map((t) => t.title) : [] };
    } finally {
        fs.rmSync(folder, { recursive: true, force: true });
    }
}

/** The defects that the command line names. `--part 2/13` takes every thirteenth, from the second. */
function choose(ids, whole, part) {
    const all = whole ? [UNBROKEN, ...DEFECTS] : DEFECTS,
        chosen = ids.length ? all.filter((d) => ids.includes(d.id)) : all;
    if (chosen.length !== (ids.length || all.length)) throw new Error(`Unknown defect among: ${ids.join(', ')}`);
    const [, number, parts] = /^([1-9]\d*)\/([1-9]\d*)$/.exec(part) ?? [];
    if (!(Number(number) <= Number(parts))) throw new Error(`--part takes a part such as 2/13, and not ${part}`);
    return chosen.filter((_, i) => i % Number(parts) === Number(number) - 1);
}

async function main() {
    const { values, positionals: ids } = parseArgs({
        allowPositionals: true,
        options: {
            whole: { type: 'boolean', default: false },
            part: { type: 'string', default: '1/1' },
            workers: { type: 'string' },
            minutes: { type: 'string' },
        },
    });
    const { whole, part } = values,
        usual = whole ? WHOLE : NAMED,
        limits = {
            workers: Number(values.workers ?? usual.workers),
            minutes: Number(values.minutes ?? usual.minutes),
        },
        chosen = choose(ids, whole, part),
        queue = [...chosen],
        reports = [],
        began = Date.now(),
        since = (then) => `${Math.round((Date.now() - then) / 1000)} s`;
    // told before each copy too, so that a job which is stopped there has told what it found and what it did not test
    const unfinished = new Set(chosen.map((d) => d.id));
    const tellNow = () => {
        const left = unfinished.size ? [`stopped before these were tested: ${[...unfinished].join(', ')}`] : [];
        if (whole) tell([...left, ...reports].join('\n'), `report_${part.split('/')[0]}`);
    };
    // a test in quarantine still has to notice its defect
    process.env[WANTED] = '1';
    const work = async () => {
        for (let d = queue.shift(); d; d = queue.shift()) {
            tellNow();
            const start = Date.now(),
                { lines, others } = await trial(d, whole, limits),
                report = [`${d.id}: ${d.title}`, ...lines].join('\n        ');
            unfinished.delete(d.id);
            if (lines.length) reports.push(report);
            console.log(
                `${lines.length ? 'FAILED' : d === UNBROKEN ? 'passed' : 'caught'}  ${report} (${since(start)})`,
            );
            if (others.length)
                console.log(`        also noticed by ${others.length}: ${quote(others.map((t) => [t]))}`);
        }
    };
    execFileSync(process.execPath, ['build/libraries.mjs'], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
    await Promise.all(Array.from({ length: usual.copies }, work));
    console.log(
        `\n${chosen.length - reports.length} of ${chosen.length} ${whole ? 'copies are as they should be' : 'seeded defects are caught'}, in ${since(began)}.`,
    );
    if (reports.length) process.exitCode = 1;
    tellNow();
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
