// The smoke test finds what is wrong with a site (D006): a made-up one, served with the habits of the host and one fault at
// a time. What it sees in the browser is tested in tests/scenarios/smoke.spec.mjs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { rulesOf, serve } from '../build/serve.mjs';
import { awaitCommit, lastingFaults, servedFaults } from '../build/smoke.mjs';

const COMMIT = 'c0'.repeat(20);
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'smoke-')),
    listFile = path.join(folder, 'build.json');
const closing = [];
after(() => {
    for (const server of closing) {
        server.close();
        server.closeAllConnections();
    }
    fs.rmSync(folder, { recursive: true });
});

const FILES = {
    '404.html': 'No page here',
    'app.js': 'export {};',
    'assets/part.js': 'export const part = 1;',
    'core/read.js': 'export const read = 1;',
    'index.html': 'The start page',
};
const files = Object.entries(FILES).map(([name, text]) => {
    fs.mkdirSync(path.dirname(path.join(folder, name)), { recursive: true });
    fs.writeFileSync(path.join(folder, name), text);
    return { path: name, sha256: createHash('sha256').update(text).digest('hex'), bytes: text.length };
});
const build = { product: 'plumbline', release: '0.1.0', commit: COMMIT, kernel: '0.2.0', files };
fs.writeFileSync(listFile, JSON.stringify(build));
fs.writeFileSync(
    path.join(folder, '_headers'),
    "/*\n  Content-Security-Policy: default-src 'none'\n  Cache-Control: no-cache\n/core/*\n  X-Core: yes\n  Cache-Control: no-transform\n/assets/*\n  ! Cache-Control\n  Cache-Control: max-age=900\n",
);
fs.writeFileSync(
    path.join(folder, '_redirects'),
    '/v0 https://v0.example.test/ 302\n/v0/* https://v0.example.test/:splat 302\n',
);
const local = await serve(folder);
closing.push(local);

/**
 * The made-up site as the host serves it: an address that ends in .html leads to the one without it, the page for an
 * unknown address is never kept, and every answer has headers that nobody asked for. `alter` changes one answer.
 */
async function host(alter = (answer) => answer) {
    const { headersAt } = rulesOf(folder);
    const server = http.createServer(async (request, response) => {
        const address = new URL(request.url, 'http://localhost').pathname,
            file = address === '/404' ? '/404.html' : address;
        let answer;
        if (address === '/index.html' || address === '/404.html')
            answer = {
                status: 308,
                headers: { ...headersAt(address), location: address.slice(0, -5).replace(/index$/, '') },
                body: '',
            };
        else {
            const from = await fetch(`http://127.0.0.1:${local.address().port}${file}`, { redirect: 'manual' });
            answer = { status: from.status, headers: Object.fromEntries(from.headers), body: await from.text() };
        }
        const { status, headers, body } = alter({ ...answer, address });
        response.writeHead(status, { ...headers, 'x-from-the-host': 'yes' }).end(body);
    });
    closing.push(server);
    await new Promise((done) => {
        server.listen(0, '127.0.0.1', () => done(null));
    });
    return new URL(`http://127.0.0.1:${/** @type {any} */ (server.address()).port}/`);
}
/** What the smoke test says of a host whose answer to `where` is altered. */
async function faultsWhen(where, change) {
    const base = await host((answer) => (answer.address === where ? { ...answer, ...change(answer) } : answer));
    const { text } = await awaitCommit(base, COMMIT, { wait: 0 });
    return servedFaults(base, listFile, text);
}
const without = (headers, name) => Object.fromEntries(Object.entries(headers).filter(([key]) => key !== name));

test('a site as it was built has no difference, on the host and on this computer', async () => {
    assert.deepEqual(await faultsWhen('', () => ({})), []);
    const base = new URL(`http://127.0.0.1:${local.address().port}/`);
    assert.deepEqual(await servedFaults(base, listFile, fs.readFileSync(listFile, 'utf8')), []);
});

for (const [what, where, change, says] of [
    ['a changed file', '/app.js', () => ({ body: 'export {}' }), /^\/app\.js: other content: 9 bytes .* not 10 bytes/],
    ['a changed start page', '/', () => ({ body: 'Another' }), /^\/: other content/],
    ['a missing file', '/core/read.js', () => ({ status: 404 }), /^\/core\/read\.js: the answer is 404, not 200/],
    [
        'a missing header',
        '/app.js',
        ({ headers }) => ({ headers: without(headers, 'content-security-policy') }),
        /^\/app\.js: the header content-security-policy is missing/,
    ],
    [
        'a loosened header',
        '/',
        ({ headers }) => ({ headers: { ...headers, 'content-security-policy': "default-src 'self'" } }),
        /^\/: the header content-security-policy is "default-src 'self'", not "default-src 'none'"/,
    ],
    [
        'one value where two rules give two',
        '/core/read.js',
        ({ headers }) => ({ headers: { ...headers, 'cache-control': 'no-transform' } }),
        /^\/core\/read\.js: the header cache-control is "no-transform", not "no-cache, no-transform"/,
    ],
    [
        'a list that browsers may keep',
        '/build.json',
        ({ headers }) => ({ headers: { ...headers, 'cache-control': 'max-age=60' } }),
        /^\/build\.json: the header cache-control/,
    ],
    [
        'a page that leads elsewhere',
        '/404.html',
        ({ headers }) => ({ headers: { ...headers, location: '/' } }),
        /^\/404\.html: it leads to http.*, not to \/404/,
    ],
    [
        'an earlier version at another address',
        '/v0',
        ({ headers }) => ({ headers: { ...headers, location: 'https://v1.example.test/' } }),
        /^\/v0: the answer is 302 to https:\/\/v1\.example\.test\/, not 302 to https:\/\/v0\.example\.test\//,
    ],
    ['a redirect for good', '/v0/some/page', () => ({ status: 301 }), /^\/v0\/some\/page: the answer is 301/],
    [
        'a file with a hashed name that browsers ask for each time',
        '/assets/part.js',
        ({ headers }) => ({ headers: { ...headers, 'cache-control': 'no-cache, max-age=900' } }),
        /^\/assets\/part\.js: the header cache-control is "no-cache, max-age=900", not "max-age=900"/,
    ],
    // below /assets/ an answer that is not the file would be kept under its name
    ...['/smoke-test/no-such-page', '/assets/no-such-file.js'].flatMap((unknown) => [
        [
            `the application at the unknown address ${unknown}`,
            unknown,
            () => ({ status: 200 }),
            /unknown address is 200/,
        ],
        [
            `another page at the unknown address ${unknown}`,
            unknown,
            () => ({ body: 'The start page' }),
            /does not show 404\.html/,
        ],
        [
            `a page that browsers may keep at the unknown address ${unknown}`,
            unknown,
            ({ headers }) => ({ headers: { ...headers, 'cache-control': 'max-age=900' } }),
            /no-such-\S+: the header cache-control is "max-age=900", not "no-store"/,
        ],
    ]),
])
    test(`the smoke test names ${what}, and nothing else`, async () => {
        const faults = await faultsWhen(where, change);
        assert.equal(faults.length, 1, faults.join('\n'));
        assert.match(faults[0], says);
    });

test('every difference in the list is named', async () => {
    const other = {
        ...build,
        release: '0.0.9',
        files: [{ ...files[0], sha256: 'ff' }, ...files.slice(1, -1), { path: 'x.js' }],
    };
    const faults = await faultsWhen('/build.json', () => ({ body: JSON.stringify(other) }));
    assert.deepEqual(faults, [
        'build.json: release is 0.0.9, not 0.1.0',
        'build.json: 404.html has another hash',
        'build.json: index.html is not in the list',
        'build.json: x.js is in the list, and was not built here',
    ]);
    assert.deepEqual(await faultsWhen('/build.json', ({ body }) => ({ body: `${body}\n` })), [
        'build.json: the text differs',
    ]);
});

test('the smoke test waits for the commit, and says what it finds meanwhile', async () => {
    const answers = [
        { status: 404 },
        { body: 'Not a list' },
        { body: JSON.stringify({ ...build, commit: 'b0'.repeat(20), release: '0.0.9' }) },
    ];
    const said = [];
    const base = await host((answer) =>
        answer.address === '/build.json' && answers.length ? { ...answer, ...answers.shift() } : answer,
    );
    const { build: served } = await awaitCommit(base, COMMIT, {
        wait: 30_000,
        every: 1,
        say: (text) => said.push(text),
    });
    assert.equal(served.commit, COMMIT);
    assert.deepEqual(said, [
        `Waiting for commit ${COMMIT}: it answers 404 for /build.json`,
        `Waiting for commit ${COMMIT}: its /build.json is not JSON`,
        `Waiting for commit ${COMMIT}: it serves commit ${'b0'.repeat(20)}, release 0.0.9`,
    ]);
});

test('what differs only while the host switches over is no fault, and what stays is', async () => {
    /** What is left in the end when the first `many` answers for a file are those of the version before. */
    const leftAfter = async (many, settle) => {
        const said = [],
            base = await host((answer) =>
                answer.address === '/app.js' && many-- > 0 ? { ...answer, body: 'The old file' } : answer,
            );
        const options = { wait: 0, settle, every: 1, say: (text) => said.push(text) };
        return {
            said,
            faults: await lastingFaults(base, COMMIT, (text) => servedFaults(base, listFile, text), options),
        };
    };
    const switched = await leftAfter(2, 30_000);
    assert.deepEqual(switched.faults, []);
    assert.equal(switched.said.length, 2);
    assert.match(switched.said[0], /^1 differences, the first: \/app\.js: other content.*compared again\.$/);

    const { faults } = await leftAfter(Infinity, 100);
    assert.equal(faults.length, 1, faults.join('\n'));
    assert.match(faults[0], /^\/app\.js: other content/);
});

test('a host that goes back to the version before is waited for again', async () => {
    const answers = [{}, { body: JSON.stringify({ ...build, commit: 'b0'.repeat(20), release: '0.0.9' }) }];
    const said = [];
    const base = await host((answer) => ({ ...answer, ...(answer.address === '/build.json' && answers.shift()) }));
    let rounds = 0;
    const options = { wait: 0, settle: 30_000, every: 1, say: (text) => said.push(text) };
    assert.deepEqual(await lastingFaults(base, COMMIT, async () => (rounds++ ? [] : ['an old file']), options), []);
    assert.equal(rounds, 2);
    assert.match(said[1], /^Waiting for commit c0.*it serves commit b0b0/);
});

test('the smoke test gives up with the reason when the commit does not come', async () => {
    const silent = { wait: 20, every: 5, say() {} };
    const serving = (commit) =>
        host((answer) => ({ ...answer, body: answer.body.replace(COMMIT, commit) })).then((base) =>
            awaitCommit(base, COMMIT, silent),
        );
    await assert.rejects(
        serving('b0'.repeat(20)),
        /did not serve commit c0.*At the end: it serves commit b0b0.*Cloudflare Pages/,
    );
    await assert.rejects(awaitCommit(new URL('http://127.0.0.1:1/'), COMMIT, silent), /At the end: no answer: /);
    await assert.rejects(
        serving(`${COMMIT}+changes`),
        /built from files that differ from it/,
        'the host changed a file while it built',
    );
});

test('the command refuses what is not the address of a site', () => {
    for (const address of ['https://example.test/folder/', 'not an address', '']) {
        const { status, stderr } = spawnSync(process.execPath, ['build/smoke.mjs', address], {
            cwd: path.join(import.meta.dirname, '..'),
            encoding: 'utf8',
        });
        assert.equal(status, 1);
        assert.match(stderr, /not the address of a site|Invalid URL|Say which address/);
    }
});
