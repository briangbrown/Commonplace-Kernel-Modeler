// Fails a run when a test was lost or did not run (D005). Only a test in quarantine may be skipped (tests/quarantine.mjs). `npm run test:browser` adds this reporter.
// count.json holds how many tests each file has, and how many are in the core set.
// CI runs the tests in parts, and a part cannot tell what another one lost. So tests/count.test.mjs has Playwright
// list all tests, and this counts the list.
import fs from 'node:fs';
import path from 'node:path';
import { skippedBrowserTest } from '../quarantine.mjs';

const STORED = path.join(import.meta.dirname, 'count.json'),
    ROOT = path.join(import.meta.dirname, '../..');

const flag = (name) => process.argv.some((a) => a === name || a.startsWith(`${name}=`));
const listed = flag('--list'),
    chosen = flag('--project');

export default class Count {
    onBegin(config, suite) {
        this.suite = suite;
        this.isPart = config.shard !== null;
    }
    onError(error) {
        if (listed) console.log(error.message);
    } // for example a file that does not load
    onEnd() {
        const { core, files } = JSON.parse(fs.readFileSync(STORED, 'utf8')),
            wrong = [],
            found = {},
            names = this.suite.suites.map((s) => s.project().name);
        // a project that is gone, or whose filter matches nothing, leaves no trace in the suite
        if (!this.isPart && !chosen)
            for (const name of ['full', 'small'])
                if (!names.includes(name)) wrong.push(`The project ${name} has no tests.`);
        for (const project of this.suite.suites) {
            const tests = project.allTests(),
                name = project.project().name;
            if (!listed)
                for (const t of tests)
                    if (t.outcome() === 'skipped' && !skippedBrowserTest(ROOT, t.location.file, t.title))
                        wrong.push(`Did not run: ${t.titlePath().filter(Boolean).join(' › ')}`);
            if (this.isPart) continue;
            if (name !== 'full') {
                if (tests.length !== core)
                    wrong.push(
                        `The project ${name} has ${tests.length} tests of the core set, and count.json says ${core}.`,
                    );
                continue;
            }
            for (const t of tests) {
                const file = path.relative(import.meta.dirname, t.location.file);
                found[file] = (found[file] ?? 0) + 1;
            }
        }
        if (!this.isPart && names.includes('full'))
            for (const file of new Set([...Object.keys(files), ...Object.keys(found)]))
                if (found[file] !== files[file])
                    wrong.push(`${file} has ${found[file] ?? 0} tests, and count.json says ${files[file] ?? 0}.`);
        if (!wrong.length) {
            if (listed && !this.isPart) console.log('The count is right.');
            return undefined;
        }
        console.log(
            `\nThe count is wrong. Correct count.json only if you added or moved a test.\n${wrong.map((w) => `  ${w}`).join('\n')}`,
        );
        return { status: 'failed' };
    }
}
