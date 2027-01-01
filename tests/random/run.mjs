// Plays random edits, and makes a sequence that fails as short as it gets (D005).
//   node tests/random/run.mjs 17                          the sequence of one seed, or of several
//   node tests/random/run.mjs tests/sequences/<name>.json a stored sequence
//   node tests/random/run.mjs --from 5000 --minutes 10    new seeds, one after another, for that long
// --app <file> plays them on another app.js. --out <folder> takes the shortened sequences, instead of tests/sequences.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { tell } from '../../build/nightly-issue.mjs';
import { generate } from './generate.mjs';
import { play } from './play.mjs';
import { shrink } from './shrink.mjs';

const ROOT = path.join(import.meta.dirname, '../..');
const SHRINK_MINUTES = 3;
const minutes = (n) => n * 60_000;

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
        from: { type: 'string' },
        minutes: { type: 'string', default: '1' },
        app: { type: 'string' },
        out: { type: 'string', default: path.join(ROOT, 'tests/sequences') },
    },
});
const other = values.app ? ` --app ${values.app}` : '';
const options = values.app ? { source: fs.readFileSync(values.app, 'utf8') } : {};

/** The commit that is tested, for the record of a failure. */
const commit = () =>
    spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim() || 'unknown';

function* seedsFrom(first, end) {
    for (let seed = first; Date.now() < end; seed++) yield seed;
}
/** What to play: each with a name, and its steps. A stored sequence is short already. */
function* sequences() {
    const seed = (n) => ({ name: `seed ${n}`, seed: n, steps: generate(n) });
    if (values.from !== undefined) {
        const [first, length] = [Number(values.from), Number(values.minutes)];
        if (!Number.isSafeInteger(first) || !(length > 0)) throw new Error('--from and --minutes take a number each.');
        console.log(`Seeds from ${first}, for ${length} minutes.`);
        for (const n of seedsFrom(first, Date.now() + minutes(length))) yield seed(n);
    }
    for (const what of positionals) {
        if (/^\d+$/.test(what)) yield seed(Number(what));
        else yield { name: what, seed: null, steps: JSON.parse(fs.readFileSync(what, 'utf8')).steps };
    }
}

/** Shortens a failing sequence, writes it to a file and answers what to tell. */
async function report({ name, seed, steps }, failure) {
    const again = async (some) => (await play(some, options)).failure;
    const short = await shrink(steps, failure, again, Date.now() + minutes(SHRINK_MINUTES));
    const file = path.join(values.out, `${failure.check}-${failure.kind}-${seed}.json`.replaceAll(' ', '-'));
    const { check, kind, step, message } = short.failure;
    const stored = { seed, commit: commit(), failure: { check, kind, step, message }, steps: short.steps };
    fs.mkdirSync(values.out, { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify(stored, null, 2)}\n`);
    return [
        failure.describe(name),
        `${steps.length} steps were shortened to ${short.steps.length}, which fail so:\n  ${message.replaceAll('\n', '\n  ')}`,
        ...short.steps.map((s, i) => `  ${i + 1}. ${JSON.stringify(s)}`),
        `Again, whole:     node tests/random/run.mjs ${seed}${other}`,
        `Again, shortened: node tests/random/run.mjs ${path.relative(ROOT, file)}${other}`,
    ].join('\n');
}

const reports = new Map(); // one for each check and kind of step
let played = 0;
for (const sequence of sequences()) {
    const { done, failure } = await play(sequence.steps, options);
    played++;
    console.log(
        `${sequence.name}: ${done.filter((d) => d.ok).length} of ${sequence.steps.length} steps made, ${failure ? 'FAILED' : 'passed'}`,
    );
    if (!failure) continue;
    const kind = `${failure.check} ${failure.kind}`;
    if (reports.has(kind))
        console.log(
            `${failure.describe(sequence.name)}\nThis check failed after such a step before, so the sequence is not shortened.`,
        );
    else {
        reports.set(kind, sequence.seed === null ? failure.describe(sequence.name) : await report(sequence, failure));
        console.log(reports.get(kind));
    }
}
if (!played) throw new Error('Nothing to play: name a seed or a file, or use --from.');
console.log(`${played} sequences played, ${reports.size} different failures.`);
if (reports.size) process.exitCode = 1;
tell([...reports.values()].join('\n\n'));
