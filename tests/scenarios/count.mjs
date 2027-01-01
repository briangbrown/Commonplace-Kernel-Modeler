// Fails a run when a test was lost or did not run (D005). `npm run test:browser` adds this reporter.
// Only a test in quarantine (tests/quarantine.mjs), or one that an engine cannot do (engines.mjs), may be skipped.
// count.json holds how many tests each file has, and how many are in the core set.
// CI runs the tests in parts, and a part cannot tell what another one lost. So tests/count.test.mjs has Playwright
// list all tests, and this counts the list.
import fs from 'node:fs';
import path from 'node:path';
import { skippedBrowserTest } from '../quarantine.mjs';
import { limitOf } from './engines.mjs';

const STORED = path.join(import.meta.dirname, 'count.json'),
    ROOT = path.join(import.meta.dirname, '../..');

/** The projects of each configuration: those that hold every test, and those of the core set. */
const PROJECTS = {
    'playwright.config.mjs': { whole: ['full'], core: ['small'] },
    'playwright.engines.mjs': { whole: ['firefox', 'webkit'], core: ['firefox-core', 'webkit-core'] },
};

const flag = (name) => process.argv.some((a) => a === name || a.startsWith(`${name}=`));
const listed = flag('--list'),
    chosen = flag('--project');

const mayBeSkipped = (t, engine) =>
    skippedBrowserTest(ROOT, t.location.file, t.title)
    || limitOf(engine, { file: t.location.file, title: t.title, tags: t.tags });
/** The tests that did not run, though nothing says that they need not. */
const notRun = (suite) =>
    suite
        .allTests()
        .filter((t) => t.outcome() === 'skipped' && !mayBeSkipped(t, suite.project().use.browserName))
        .map((t) => `Did not run: ${t.titlePath().filter(Boolean).join(' › ')}`);

/** How the tests of a project that holds every test differ from `files`, file by file. */
function countFiles(suite, files) {
    const found = {};
    for (const t of suite.allTests()) {
        const file = path.relative(import.meta.dirname, t.location.file);
        found[file] = (found[file] ?? 0) + 1;
    }
    return [...new Set([...Object.keys(files), ...Object.keys(found)])]
        .filter((file) => found[file] !== files[file])
        .map((file) => `${file} has ${found[file] ?? 0} tests, and count.json says ${files[file] ?? 0}.`);
}
function countCore(suite, core) {
    const { length } = suite.allTests();
    return length === core
        ? []
        : [`The project ${suite.project().name} has ${length} tests of the core set, and count.json says ${core}.`];
}

export default class Count {
    onBegin(config, suite) {
        this.suites = suite.suites; // one for each project
        this.projects = PROJECTS[path.basename(config.configFile)];
        this.isPart = config.shard !== null;
    }
    onError(error) {
        if (listed) console.log(error.message);
    } // for example a file that does not load
    #count() {
        const { core, files } = JSON.parse(fs.readFileSync(STORED, 'utf8')),
            { whole, core: small } = this.projects,
            names = this.suites.map((s) => s.project().name);
        // a project that is gone, or whose filter matches nothing, leaves no trace in the suite
        const gone = chosen ? [] : [...whole, ...small].filter((name) => !names.includes(name));
        return [
            ...gone.map((name) => `The project ${name} has no tests.`),
            ...this.suites.flatMap((s) =>
                whole.includes(s.project().name) ? countFiles(s, files) : countCore(s, core),
            ),
        ];
    }
    onEnd() {
        const wrong = [...(listed ? [] : this.suites.flatMap(notRun)), ...(this.isPart ? [] : this.#count())];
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
