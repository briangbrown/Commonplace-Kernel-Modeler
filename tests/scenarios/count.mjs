// Fails a whole run when a test was lost or did not run (D005). `npm run test:browser` adds this reporter.
// count.json holds how many tests each file has, and how many are in the core set.
import fs from 'node:fs';
import path from 'node:path';

const STORED = path.join(import.meta.dirname, 'count.json');

export default class Count {
    onBegin(config, suite) { this.suite = suite; }
    onEnd() {
        const { core, files } = JSON.parse(fs.readFileSync(STORED, 'utf8')), wrong = [], ran = {};
        for (const project of this.suite.suites) {
            const tests = project.allTests(), name = project.project().name;
            for (const t of tests) if (t.outcome() === 'skipped') wrong.push(`Did not run: ${t.titlePath().filter(Boolean).join(' › ')}`);
            if (name !== 'full') { if (tests.length !== core) wrong.push(`The project ${name} has ${tests.length} tests of the core set, and count.json says ${core}.`); continue; }
            for (const t of tests) { const file = path.relative(import.meta.dirname, t.location.file); ran[file] = (ran[file] ?? 0) + 1; }
        }
        for (const file of new Set([...Object.keys(files), ...Object.keys(ran)]))
            if (ran[file] !== files[file]) wrong.push(`${file} has ${ran[file] ?? 0} tests, and count.json says ${files[file] ?? 0}.`);
        if (!wrong.length) return undefined;
        console.log(`\nThe count is wrong. Correct count.json only if you added or moved a test.\n${wrong.map((w) => `  ${w}`).join('\n')}`);
        return { status: 'failed' };
    }
}
