// Tests the tests: each seeded defect must fail the tests named for it (D005).
//   node tests/defects/run.mjs [<id> …]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { WANTED } from '../quarantine.mjs';
import { DEFECTS } from './defects.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SKIP = new Set(['.git', '.github', 'dist', 'docs', 'node_modules', 'test-results', 'tests']);
const AT_ONCE = 3;

const ids = process.argv.slice(2);
const chosen = ids.length ? DEFECTS.filter((d) => ids.includes(d.id)) : DEFECTS;
if (chosen.length !== (ids.length || DEFECTS.length)) throw new Error(`Unknown defect among: ${ids.join(', ')}`);

/** Runs the tests with these titles against a copy of the app. Answers the errors of each test, by title, and what kept the runner from starting. */
function run(folder, titles) {
    const grep = titles.map((t) => t.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')).join('|');
    const args = [
        path.join(root, 'node_modules/@playwright/test/cli.js'),
        'test',
        '--project=full',
        '--trace=off',
        '--workers=1',
        '--reporter=json',
        `--output=${path.join(folder, 'test-results')}`,
        '--grep',
        grep,
    ];
    // a test in quarantine still has to notice its defect
    const env = { ...process.env, PLUMBLINE_ROOT: folder, [WANTED]: '1' };
    return new Promise((done) => {
        const p = spawn(process.execPath, args, { cwd: root, env });
        let out = '',
            noise = '';
        p.stdout.on('data', (d) => {
            out += d;
        });
        p.stderr.on('data', (d) => {
            noise += d;
        });
        p.on('close', () => {
            const errors = new Map();
            const walk = (suite) => {
                for (const spec of suite.specs ?? [])
                    errors.set(
                        spec.title,
                        spec.tests.flatMap((t) =>
                            t.results.flatMap((r) => r.errors.map((e) => stripVTControlCharacters(e.message))),
                        ),
                    );
                for (const s of suite.suites ?? []) walk(s);
            };
            let trouble = noise;
            try {
                const report = JSON.parse(out);
                walk(report);
                trouble += report.errors.map((e) => e.message).join('\n');
            } catch {
                trouble += out; /* it did not get as far as a report */
            }
            done({ errors, trouble });
        });
    });
}

/** What is wrong with the way the suite treats this defect, or '' when it is caught as named. */
async function trial(defect) {
    const source = fs.readFileSync(path.join(root, defect.file), 'utf8');
    if (source.split(defect.find).length !== 2)
        return `stale: its text occurs ${source.split(defect.find).length - 1} times in ${defect.file}`;
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), `defect-${defect.id}-`));
    try {
        for (const name of fs.readdirSync(root))
            if (!SKIP.has(name)) fs.cpSync(path.join(root, name), path.join(folder, name), { recursive: true });
        fs.writeFileSync(
            path.join(folder, defect.file),
            source.replace(defect.find, () => defect.replace),
        );
        const { errors, trouble } = await run(folder, defect.caughtBy);
        // A test that broke down on the way, for example because the page did not start, proves nothing: its expectation must fail.
        // Only the matcher's own words begin a line with `expect(`. The source lines that an error quotes begin with a number.
        const missed = defect.caughtBy.filter(
            (title) => !errors.get(title)?.some((e) => /^(Error: )?expect\(/m.test(e)),
        );
        return missed.length
            ? `these tests did not fail as they should: ${missed.map((t) => `“${t}” (${!errors.has(t) ? 'not found' : errors.get(t).join(' ').split('\n')[0] || 'passed'})`).join('; ')}${errors.size ? '' : `\n${trouble}`}`
            : '';
    } finally {
        fs.rmSync(folder, { recursive: true, force: true });
    }
}

const queue = [...chosen];
let bad = 0;
await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
        for (let d = queue.shift(); d; d = queue.shift()) {
            const problem = await trial(d);
            if (problem) bad++;
            console.log(
                `${problem ? 'MISSED' : 'caught'}  ${d.id}: ${d.title}${problem ? `\n        ${problem}` : ''}`,
            );
        }
    }),
);
console.log(`\n${chosen.length - bad} of ${chosen.length} seeded defects are caught.`);
if (bad) process.exitCode = 1;
