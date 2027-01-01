// Runs the Node tests, without those in quarantine (D005).
//   npm run test:node
// With PLUMBLINE_COVERAGE=<folder> it also notes there which code of the application ran: build/coverage.mjs reports it.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { exactly, readQuarantine } from './quarantine.mjs';

const root = path.join(import.meta.dirname, '..');
const files = fs.globSync('tests/**/*.test.mjs', { cwd: root }).map((f) => f.replaceAll(path.sep, '/'));
const listed = readQuarantine(root).filter((e) => files.includes(e.file));

/** Everything else at once, and then each file that has a listed test, without that test. */
const runs = [files.filter((f) => !listed.some((e) => e.file === f))];
for (const file of new Set(listed.map((e) => e.file))) {
    const titles = listed.filter((e) => e.file === file).map((e) => e.title);
    runs.push([`--test-skip-pattern=${exactly(titles)}`, file]);
}

// A test that runs the tests of a copy must not note those, so only this process knows the folder.
const { PLUMBLINE_COVERAGE: noted, ...env } = process.env,
    written = noted && fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-coverage-'));
if (written) env.NODE_V8_COVERAGE = written;

for (const args of runs.filter((r) => r.length)) {
    const { status } = spawnSync(process.execPath, ['--test', ...process.argv.slice(2), ...args], {
        cwd: root,
        stdio: 'inherit',
        env,
    });
    if (status !== 0) process.exitCode = 1;
}
if (written) {
    const { noteNodeTests, noting } = await import('../build/coverage.mjs');
    await noting(async () => noteNodeTests(written, path.resolve(noted), await import('./core/seam.mjs')));
    await noting(() => fs.rmSync(written, { recursive: true, force: true }));
}
for (const { file, title, issue } of listed) console.log(`Not run, in quarantine: ${file}: "${title}", issue ${issue}`);
