// Runs the case of every request in docs/architecture/kernel-requests.md on the installed kernel.
// A case exits 1 while its gap is there and 0 once it is closed, so a kernel release that closes one fails this test
// until the page says so, and the workaround can go.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const folder = new URL('kernel-requests/', import.meta.url);
const page = fs.readFileSync(new URL('../docs/architecture/kernel-requests.md', import.meta.url), 'utf8');
const source = (slug) => fs.readFileSync(new URL(`${slug}.mjs`, folder), 'utf8');
const packages = (slug) =>
    [...source(slug).matchAll(/(?:from |import\.meta\.resolve\()'([^']+)'/g)]
        .map((m) => m[1])
        .filter((name) => !name.startsWith('node:'));

const STATES = ['Ready to file', 'Open upstream', 'Built upstream', 'Released', 'Not asked for'];
const requests = [...page.matchAll(/^\| \[.+?\]\(#.+?\) \| (.+?) \| (.+?) \| .+? \| \[`(.+?)`\]\((.+?)\) \|$/gm)].map(
    ([, state, upstream, slug, path]) => ({ state, upstream, slug, path }),
);

/** The labels of the form that the kernel's project asks a report to use. */
const FORMS = [
    ['Bug report: ', 'What you expected:', 'What happened:'],
    ['Feature request: ', 'What you are trying to do:', 'What you would like:', 'What you have tried instead:'],
];

const { resolve } = createRequire(import.meta.url);
/** Undefined when every package a case needs is installed. */
const missing = (slug) =>
    packages(slug).find((name) => {
        try {
            resolve(name);
            return false;
        } catch (e) {
            return e.code === 'MODULE_NOT_FOUND';
        }
    });

function run(slug) {
    return new Promise((done, fail) => {
        const child = spawn(process.execPath, [fileURLToPath(new URL(`${slug}.mjs`, folder))]);
        let output = '';
        for (const stream of [child.stdout, child.stderr])
            stream.setEncoding('utf8').on('data', (text) => {
                output += text;
            });
        child.on('error', fail).on('close', (code) => done({ code, output }));
    });
}

test('the page has one row for each case, and each row has a known state and what the state needs', () => {
    assert.deepEqual(requests.map((r) => `${r.slug}.mjs`).sort(), fs.readdirSync(folder).sort());
    for (const { state, upstream, slug, path } of requests) {
        assert.equal(path, `../../tests/kernel-requests/${slug}.mjs`);
        assert.ok(STATES.includes(state), `${slug}: the state "${state}"`);
        const link = /^\[\d+\]\(https:\/\/github\.com\/commonplace-technologies\/kernel\/(issues|pull)\/\d+\)/.test(
            upstream,
        );
        if (['Open upstream', 'Built upstream', 'Released'].includes(state))
            assert.ok(link, `${slug}: ${state} needs a link to the upstream issue`);
        if (state === 'Ready to file') assert.equal(upstream, 'None known', slug);
    }
});

test('a request that is ready to file carries its report, with the labels of the upstream form', () => {
    for (const { slug } of requests.filter((r) => r.state === 'Ready to file')) {
        const labels = source(slug)
            .split('\n')
            .filter((line) => line.startsWith('// '))
            .map((line) => line.slice(3));
        assert.ok(
            FORMS.some((form) => form.every((label) => labels.some((line) => line.startsWith(label)))),
            slug,
        );
    }
});

test("a case uses only what the kernel's packages export", () => {
    for (const { slug } of requests)
        for (const name of packages(slug)) assert.match(name, /^@commonplace-technologies\/kernel(-mcp)?$/, slug);
});

describe('on the installed kernel', { concurrency: 2 }, () => {
    for (const { slug, state } of requests) {
        const needs = missing(slug);
        test(`${slug} (${state})`, { skip: needs && `${needs} is not installed` }, async () => {
            const { code, output } = await run(slug);
            // a case that fails to run exits 1 too, so its last line is read as well
            const says = /The gap is (open|closed)\.\n$/.exec(output)?.[1];
            assert.ok(says, `the case did not finish:\n${output}`);
            assert.equal(code, says === 'open' ? 1 : 0, output);
            assert.equal(
                says,
                state === 'Released' ? 'closed' : 'open',
                `${output}Correct the request's row in docs/architecture/kernel-requests.md, and its workaround.`,
            );
        });
    }
});
