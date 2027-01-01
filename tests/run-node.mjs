// Runs the Node tests, without those in quarantine (D005).
//   npm run test:node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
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

for (const args of runs.filter((r) => r.length)) {
    const { status } = spawnSync(process.execPath, ['--test', ...process.argv.slice(2), ...args], {
        cwd: root,
        stdio: 'inherit',
    });
    if (status !== 0) process.exitCode = 1;
}
for (const { file, title, issue } of listed) console.log(`Not run, in quarantine: ${file}: "${title}", issue ${issue}`);
