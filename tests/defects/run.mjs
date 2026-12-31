// Tests the tests: each seeded defect must fail the checks named for it (D005).
//   node tests/defects/run.mjs [<id> …]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFECTS } from './defects.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SKIP = new Set(['.git', '.github', 'dist', 'docs', 'node_modules', 'tests']);
const AT_ONCE = 3;

const ids = process.argv.slice(2);
const chosen = ids.length ? DEFECTS.filter((d) => ids.includes(d.id)) : DEFECTS;
if (chosen.length !== (ids.length || DEFECTS.length)) throw new Error(`Unknown defect among: ${ids.join(', ')}`);

function suite(folder, groups) {
    return new Promise((done) => {
        const p = spawn(process.execPath, [path.join(root, 'tests/acceptance.mjs'), '--root', folder, '--only', groups.join()], { cwd: root });
        let out = '';
        p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
        p.on('close', (code) => done({ code, out }));
    });
}

/** What is wrong with the way the suite treats this defect, or '' when it is caught as named. */
async function trial(defect) {
    const source = fs.readFileSync(path.join(root, defect.file), 'utf8');
    if (source.split(defect.find).length !== 2) return `stale: its text occurs ${source.split(defect.find).length - 1} times in ${defect.file}`;
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), `defect-${defect.id}-`));
    try {
        for (const name of fs.readdirSync(root)) if (!SKIP.has(name)) fs.cpSync(path.join(root, name), path.join(folder, name), { recursive: true });
        fs.writeFileSync(path.join(folder, defect.file), source.replace(defect.find, () => defect.replace));
        const { code, out } = await suite(folder, [...new Set(defect.caughtBy.map((c) => c.split(':')[0]))]);
        const failures = out.slice(out.lastIndexOf('\nFailed:')).split('\n');
        const missed = defect.caughtBy.filter((c) => {
            const [, group, name] = c.match(/^(\d+): (.*)$/s);
            return !failures.some((l) => l.startsWith(`  ${group}. `) && l.includes(` — ${name}`));
        });
        if (code === 0) return 'the suite passed';
        return missed.length ? `these checks did not fail: ${missed.join('; ')}\n${out}` : '';
    } finally {
        fs.rmSync(folder, { recursive: true, force: true });
    }
}

const queue = [...chosen];
let bad = 0;
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let d = queue.shift(); d; d = queue.shift()) {
        const problem = await trial(d);
        if (problem) bad++;
        console.log(`${problem ? 'MISSED' : 'caught'}  ${d.id}: ${d.title}${problem ? `\n        ${problem}` : ''}`);
    }
}));
console.log(`\n${chosen.length - bad} of ${chosen.length} seeded defects are caught.`);
if (bad) process.exitCode = 1;
