// The nightly run tells of a failure in one issue (D005). A small server stands in for GitHub here.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { tell } from '../build/nightly-issue.mjs';
import Nightly from './scenarios/nightly.mjs';

const SCRIPT = path.join(import.meta.dirname, '../build/nightly-issue.mjs');
const TITLE = 'The nightly run failed',
    BOT = { login: 'github-actions[bot]' };

/** Runs the script on what the jobs before it answered. Answers what it printed and what it wrote. */
async function run(t, needs, issues = []) {
    const written = [];
    const server = http.createServer(async (request, response) => {
        let body = '';
        for await (const part of request) body += part;
        const url = new URL(request.url, 'http://github');
        assert.equal(request.headers.authorization, 'Bearer a-token');
        const page = Number(url.searchParams.get('page'));
        if (body && JSON.parse(body).body.length > 65_536) response.statusCode = 422; // as GitHub answers
        if (request.method === 'POST') written.push({ to: url.pathname, ...JSON.parse(body) });
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify(page ? issues.slice((page - 1) * 100, page * 100) : { number: 501 }));
    });
    await new Promise((done) => server.listen(0, '127.0.0.1', () => done(undefined)));
    t.after(() => server.close());
    const address = /** @type {{ port: number }} */ (server.address());
    const env = {
        GITHUB_API_URL: `http://127.0.0.1:${address.port}`,
        GITHUB_SERVER_URL: 'https://github.example',
        GITHUB_REPOSITORY: 'owner/name',
        GITHUB_RUN_ID: '42',
        GITHUB_SHA: 'abc123',
        GITHUB_TOKEN: 'a-token',
        NEEDS: JSON.stringify(needs),
    };
    const child = spawn(process.execPath, [SCRIPT], { env });
    let printed = '';
    for (const stream of [child.stdout, child.stderr])
        stream.on('data', (d) => {
            printed += d;
        });
    const status = await new Promise((done) => child.on('close', done));
    assert.equal(status, 0, printed);
    return { printed: printed.trim(), written };
}

const HOSTILE = '`seed` 7 fails\n````\n$(touch /tmp/x) "; exit #\n<b>bold</b>';
const failing = {
    'random-edits': { result: 'failure', outputs: { report: JSON.stringify(HOSTILE) } },
    quarantine: { result: 'success', outputs: {} },
    later: { result: 'cancelled', outputs: {} },
};

test('a run without a failure writes nothing', async (t) => {
    const { printed, written } = await run(t, { a: { result: 'success', outputs: { report: '""' } } });
    assert.deepEqual([printed, written], ['Every job of the nightly run passed.', []]);
});

test('the first failure opens an issue, with each report as plain text', async (t) => {
    // others may give an issue this title, and the list of open issues has more than one page
    const issues = [
        ...Array(100).fill({ number: 1, title: 'Another', user: BOT }),
        { number: 9, title: TITLE, user: { login: 'someone' } },
    ];
    const { printed, written } = await run(t, failing, issues);
    assert.equal(printed, 'Opened issue 501.');
    assert.equal(written.length, 1);
    const [{ to, title, body }] = written;
    assert.deepEqual([to, title], ['/repos/owner/name/issues', TITLE]);
    assert.ok(body.includes('(https://github.example/owner/name/actions/runs/42) of commit abc123 failed.'), body);
    assert.ok(body.includes(`**random-edits**: failure\n\n\`\`\`\`\`text\n${HOSTILE}\n\`\`\`\`\``), body);
    assert.ok(body.includes('**later**: cancelled, without a report.'), body);
    assert.ok(!body.includes('quarantine'), body);
});

test('a job that runs in parts is told of with the report of each part that failed', async (t) => {
    // as GitHub hands them over: a part that passed reports nothing, and a part that broke down has no report at all
    const outputs = {
        report_1: '""',
        report_2: JSON.stringify('door: open'),
        report_3: '',
        report_10: JSON.stringify('bell: dead'),
    };
    const [{ body }] = (await run(t, { defects: { result: 'failure', outputs } })).written;
    assert.ok(
        body.endsWith(
            '**defects**: failure\n\n```text\ndoor: open\nPart 3 gave no report. Its log says more.\nbell: dead\n```',
        ),
        body,
    );
});

test('each part is told of, however long the others are, and whatever else failed', async (t) => {
    const long = (name) => JSON.stringify(`${name}: open\n${'x'.repeat(5_900)}`),
        names = Array.from({ length: 12 }, (_, i) => `door-${i + 1}`);
    const needs = {
        'random-edits': { result: 'failure', outputs: { report: long('seed') } },
        defects: {
            result: 'failure',
            outputs: Object.fromEntries(names.map((name, i) => [`report_${i + 1}`, long(name)])),
        },
    };
    const [{ body }] = (await run(t, needs)).written;
    for (const name of ['seed', ...names]) assert.ok(body.includes(`${name}: open\n`), name);
});

test('a later failure adds a comment to the issue that is open', async (t) => {
    const issues = [
        ...Array(100).fill({ number: 1, title: 'Another', user: BOT }),
        { number: 77, title: TITLE, user: BOT },
    ];
    const { printed, written } = await run(t, failing, issues);
    assert.equal(printed, 'Added to issue 77.');
    assert.deepEqual(
        written.map((w) => [w.to, w.title]),
        [['/repos/owner/name/issues/77/comments', undefined]],
    );
    assert.match(written[0].body, /seed/);
});

/** The report of a job, in which `act` tells it, as the job that writes the issue gets it. */
function reported(t, act) {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nightly-')), 'output');
    t.after(() => fs.rmSync(path.dirname(file), { recursive: true }));
    const before = process.env.GITHUB_OUTPUT;
    process.env.GITHUB_OUTPUT = file;
    act();
    if (before === undefined) delete process.env.GITHUB_OUTPUT;
    else process.env.GITHUB_OUTPUT = before;
    return fs.readFileSync(file, 'utf8').replace('report=', '').trim();
}

test('a run that fails in many places still tells of each', async (t) => {
    const report = reported(t, () => tell('{"do":"push","face":"last","distance":-1}\n'.repeat(1000))),
        names = Array.from({ length: 12 }, (_, i) => `job-${i}`);
    const needs = Object.fromEntries(names.map((name) => [name, { result: 'failure', outputs: { report } }]));
    const [{ body }] = (await run(t, needs)).written;
    for (const name of names) assert.ok(body.includes(`**${name}**: failure`), name);
    assert.equal(body.match(/The rest was cut\. The log of the job has it\./g).length, names.length);
});

test('the report of the browser tests names each that failed, and why', (t) => {
    const a = (title, outcome, ...messages) => ({
        title,
        outcome: () => outcome,
        location: { file: '/home/tests/scenarios/view.spec.mjs' },
        results: [{ errors: messages.map((message) => ({ message })) }],
    });
    const reporter = new Nightly();
    reporter.onBegin(null, {
        allTests: () => [
            a('the wheel', 'expected'),
            a('a drag', 'unexpected', '\u001b[31mError: no turn\u001b[39m\nmore', 'x'),
        ],
    });
    const report = reported(t, () => reporter.onEnd());
    assert.equal(JSON.parse(report), 'view.spec.mjs: "a drag"\n    Error: no turn');
});
