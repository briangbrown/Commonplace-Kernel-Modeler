// What is filed with a review is frozen: the founding brief, and the scripts and results behind the reports and the trials.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const review = path.join(path.dirname(fileURLToPath(import.meta.url)), '../docs/reviews/2026-12');
const reviews = path.join(review, '..');
/** The files of the evidence folder of each review. */
const filesOf = new Map(
    fs
        .readdirSync(reviews)
        .filter((name) => fs.existsSync(path.join(reviews, name, 'evidence')))
        .map((name) => [
            name,
            fs
                .readdirSync(path.join(reviews, name, 'evidence'), { recursive: true, withFileTypes: true })
                .filter((f) => f.isFile())
                .map((f) => path.join(f.parentPath, f.name))
                // Packages that somebody installed to run a script are not evidence.
                .filter((f) => !f.includes(`${path.sep}node_modules${path.sep}`)),
        ]),
);
const files = [...filesOf.values()].flat();

test("the founding brief is the owner's first message, byte for byte", () => {
    const brief = fs.readFileSync(path.join(review, 'founding-brief.md'));
    assert.equal(brief.length, 9987);
    assert.equal(
        crypto.createHash('sha256').update(brief).digest('hex'),
        '566280674f9e66c213e69e359a574d86df5fa5f212053a5bce26971bc2ab8d67',
    );
});

/** A temporary folder, a home folder or a drive: a path that only one computer has. */
const ONE_COMPUTER =
    /(?<![\w.}])\/(?:private\/)?(?:tmp|home|root|opt|Users|workspaces?|var\/folders)(?![\w-])|\b[A-Z]:\\{1,2}\w|\btmpdir\(|\bmkdtemp|scratchpad/;

test('no file of the evidence names a path that only one computer has', () => {
    for (const named of [
        "'/tmp'",
        '/tmp/a',
        'file:///tmp/a',
        '/private/tmp/a',
        'cd /home/user',
        '/workspaces/plumbline',
        '/Users/a',
        'C:\\Users\\a',
        'os.tmpdir()',
    ])
        assert.match(named, ONE_COMPUTER);
    assert.ok(filesOf.get('2026-12').length > 600, `${filesOf.get('2026-12').length} files`);
    assert.ok(filesOf.get('2027-01-read-model-spike').length > 10);
    const found = [];
    for (const file of files)
        fs.readFileSync(file, 'utf8')
            .split('\n')
            .forEach((line, i) => {
                const hit = line.match(ONE_COMPUTER);
                if (hit)
                    found.push(`${path.relative(reviews, file)}:${i + 1}: ${line.slice(hit.index, hit.index + 80)}`);
            });
    assert.deepEqual(found, []);
});

test('no file of the evidence is over 100 KB', () => {
    assert.deepEqual(
        files.filter((f) => fs.statSync(f).size > 100_000).map((f) => path.relative(reviews, f)),
        [],
    );
});
