// What every workflow must keep to (D005, D006): which job may write, which version of an action runs, and that no text
// from outside becomes a command. And what the workflow Pictures saves, on a made-up repository.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';

// Git must not read the settings of whoever runs the tests.
const GIT = { ...process.env, GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: '1' };

const FOLDER = path.join(import.meta.dirname, '../.github/workflows'),
    WORKFLOWS = fs.readdirSync(FOLDER).map((file) => path.basename(file, '.yml')),
    read = (workflow) => fs.readFileSync(path.join(FOLDER, `${workflow}.yml`), 'utf8');

// Every other job may only read. A job that may write runs no package and no test of the repository.
const WRITERS = {
    'release/move': 'contents', // moves the branch of the live site
    'pictures/save': 'contents', // saves reference pictures on the branch it was started on
    'nightly/tell': 'issues', // opens one issue about a night that failed, or adds to it
    'early-warning/tell': 'issues', // keeps one issue about the kernel's newest code
};

/** What a workflow says before its jobs, and for all of them. */
const headOf = (workflow) => read(workflow).split(/^jobs:\n/m)[0];

/** The jobs of a workflow, each as its text. */
const jobsOf = (workflow) =>
    Object.fromEntries(
        read(workflow)
            .split(/^jobs:\n/m)[1]
            .split(/^(?= {2}[\w-]+:\n)/m)
            .filter((job) => /^ {2}\w/.test(job))
            .map((job) => [/^ {2}([\w-]+):/.exec(job)[1], job]),
    );

/** Every job, with the workflow it belongs to, and what it may write. */
const JOBS = WORKFLOWS.flatMap((workflow) =>
    Object.entries(jobsOf(workflow)).map(([name, text]) => ({
        id: `${workflow}/${name}`,
        text,
        writes: [...text.matchAll(/^ {6}([\w-]+): write$/gm)].map(([, right]) => right),
    })),
);

test('only the jobs named here may write, and they run no package', () => {
    const writing = JOBS.filter((job) => job.writes.length);
    assert.deepEqual(Object.fromEntries(writing.map((job) => [job.id, job.writes.join(', ')])), WRITERS);
    for (const { id, text } of writing) assert.doesNotMatch(text, /\b(npm|npx|playwright)\b/, id);
});

test('every other job may only read, and no workflow uses a secret', () => {
    for (const workflow of WORKFLOWS) {
        // what stands before the jobs holds for each of them, so it may give no other right
        assert.match(headOf(workflow), /^permissions:\n {2}contents: read\n(?! )/m, workflow);
        assert.doesNotMatch(read(workflow), /secrets\./, workflow);
    }
    for (const { id, text, writes } of JOBS) {
        assert.equal(text.split(/: write/).length - 1, writes.length, `${id} has a right that this test cannot read`);
        if (text.includes('actions/checkout')) assert.match(text, /persist-credentials: (true|false)$/m, id);
        // the token stays on the machine only where it is needed to push
        if (/persist-credentials: true/.test(text)) assert.ok(writes.includes('contents'), id);
    }
});

test('no text from outside becomes a part of a command', () => {
    for (const workflow of WORKFLOWS) {
        const text = read(workflow),
            commands = [...text.matchAll(/^( *)(?:- )?run: (?:\|\n((?:(?:\1 {2,}.*)?\n)+)|(.*))/gm)].map(([c]) => c);
        assert.equal(commands.length, text.match(/\brun: /g).length, workflow);
        const values = commands.flatMap((command) =>
            [...command.matchAll(/\$\{\{(.*?)\}\}/g)].map(([, v]) => v.trim()),
        );
        // the number of a part, or the name of an engine, which the workflow itself lists
        for (const value of values) assert.match(value, /^matrix\.(part|engine)$/, workflow);
    }
});

// tests/dependencies.test.mjs demands that it is pinned by its commit
test('each action has one version in all workflows', () => {
    const uses = [...new Set(WORKFLOWS.flatMap((w) => [...read(w).matchAll(/uses: (.+)/g)].map(([, use]) => use)))];
    const actions = uses.map((use) => use.split('@')[0]);
    assert.deepEqual(actions, [...new Set(actions)]);
});

test('the container for development has the version of Node that every workflow takes', () => {
    const inProject = (file) => fs.readFileSync(path.join(FOLDER, '../..', file), 'utf8'),
        versions = [...inProject('.devcontainer/devcontainer.json').matchAll(/"version": "(.+?)"/g)];
    assert.deepEqual(
        versions.map(([, version]) => version),
        [inProject('.node-version').trim()],
    );
    for (const { id, text } of JOBS) {
        const set = [...text.matchAll(/ node-version.*$/gm)].map(([line]) => line.trim());
        assert.deepEqual(set, text.includes('setup-node') ? ['node-version-file: .node-version'] : [], id);
    }
});

test('a job that is shared runs every part, and each part of the same number', () => {
    for (const { id, text } of JOBS.filter((job) => job.text.includes('matrix.part'))) {
        const parts = /^ {8}part: \[(.*)\]$/m.exec(text)[1].split(', ').map(Number),
            shares = [...text.matchAll(/\$\{\{ matrix\.part \}\}\/(\d+)/g)].map(([, of]) => Number(of));
        assert.deepEqual([parts, shares], [parts.map((_, i) => i + 1), [parts.length]], id);
    }
});

test('every job of the nightly run is told of when it fails, with the report of each of its parts', () => {
    const { tell, ...jobs } = jobsOf('nightly');
    assert.deepEqual(/^ {4}needs: \[(.*)\]$/m.exec(tell)[1].split(', '), Object.keys(jobs));
    for (const [name, text] of Object.entries(jobs)) {
        const parts = /^ {8}part: \[(.*)\]$/m.exec(text)?.[1].split(', '),
            reports = parts ? parts.map((part) => `report_${part}`) : ['report'],
            given = [...text.matchAll(/^ {6}(\w+): \$\{\{ steps\.(\w+)\.outputs\.(\w+) \}\}$/gm)];
        assert.deepEqual(
            given.map(([, output, step, from]) => [output, step, from]),
            reports.map((report) => [report, 'play', report]),
            name,
        );
        assert.match(text, /^ {6}- id: play$/m, name);
    }
});

test('the job that runs code of the kernel that nobody has read gets no right, no token and no cache', () => {
    const { try: untrusted, tell, ...others } = jobsOf('early-warning'),
        times = (text, what) => text.split(what).length - 1;
    assert.deepEqual(Object.keys(others), []);
    assert.match(untrusted, /^ {10}repository: commonplace-technologies\/kernel$/m);
    assert.equal(times(untrusted, 'uses: actions/checkout@'), 2);
    assert.equal(times(untrusted, /^ {10}persist-credentials: false$/m), 2);
    assert.doesNotMatch(untrusted, /permissions:|token|secrets|persist-credentials: true/i);
    // what is set for all jobs reaches this one, and that event gives the code of a pull request the rights of main
    assert.doesNotMatch(headOf('early-warning'), /^env:|token|pull_request_target/im);
    // a cache that a run on main saves is used by every later run
    assert.doesNotMatch(read('early-warning'), /^ *cache\b|actions\/cache|upload-artifact/m);
    for (const job of [untrusted, tell])
        assert.equal(times(job, /^ {10}package-manager-cache: false$/m), times(job, 'uses: actions/setup-node@'));
    assert.doesNotMatch(tell, /commonplace-technologies/);
    assert.match(tell, /^ {4}if: github\.ref == 'refs\/heads\/main'$/m);
});

test('the gate needs every other job of its run but the coverage report, which blocks nothing', () => {
    const { gate, ...others } = jobsOf('ci'),
        needs = /^ {4}needs: \[(.*)\]$/m.exec(gate)[1].split(', ');
    assert.deepEqual([...needs, 'coverage'].sort(), Object.keys(others).sort());
    const handed = Object.values(others)
        .flatMap((text) => text.split(/^ {6}- /m))
        .filter((step) => /^ {10}name: coverage-/m.test(step));
    assert.equal(handed.length, 2);
    for (const step of handed) assert.match(step, /^ {8}continue-on-error: true$/m, step);
});

// ---- The workflow Pictures

const folders = [];
after(() => {
    for (const folder of folders) fs.rmSync(folder, { recursive: true, force: true });
});

const picture = (text) => Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), Buffer.from(text)]);

/** A repository with the branch `look`, and a copy of it as the job checks it out. `drawn` is what the first job hands over. */
function project(drawn) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pictures-')),
        at = (...names) => path.join(root, ...names),
        git = (cwd, ...args) => execFileSync('git', args, { cwd: at(cwd), encoding: 'utf8', env: GIT }).trim();
    folders.push(root);
    for (const folder of ['origin.git', 'author/tests/pictures', 'drawn', 'bin'])
        fs.mkdirSync(at(folder), { recursive: true });
    git('origin.git', 'init', '--quiet', '--bare', '--initial-branch=main');
    git('author', 'init', '--quiet', '--initial-branch=look');
    git('author', 'config', 'user.name', 'Author');
    git('author', 'config', 'user.email', 'author@example.invalid');
    fs.writeFileSync(at('author/tests/pictures/front.png'), picture('old front'));
    fs.writeFileSync(at('author/tests/pictures/behind.png'), picture('old behind'));
    git('author', 'add', '.');
    git('author', 'commit', '--quiet', '--message', 'The look');
    git('author', 'remote', 'add', 'origin', at('origin.git'));
    git('author', 'push', '--quiet', 'origin', 'look');
    git('.', 'clone', '--quiet', '--branch', 'look', at('origin.git'), 'copy');
    for (const [name, content] of Object.entries(drawn)) fs.writeFileSync(at('drawn', name), content);
    // stands in for the download, and answers only to the call that the job makes
    fs.writeFileSync(
        at('bin/gh'),
        '#!/bin/sh\n[ "$1 $2 $3 $4 $5 $6" = "run download 77 --name pictures --dir" ] || exit 9\nmkdir -p "$7" && cp "$DRAWN"/* "$7"\n',
        { mode: 0o755 },
    );
    const script = jobsOf('pictures')
        .save.split('run: |\n')[1]
        .replace(/^ {10}/gm, '');
    return {
        git,
        at,
        head: () => git('origin.git', 'rev-parse', 'look'),
        save: () =>
            spawnSync('bash', ['-e', '-o', 'pipefail', '-c', script], {
                cwd: at('copy'),
                encoding: 'utf8',
                env: {
                    ...GIT,
                    PATH: `${at('bin')}:${process.env.PATH}`,
                    DRAWN: at('drawn'),
                    RUNNER_TEMP: at('temp'),
                    GITHUB_RUN_ID: '77',
                    GITHUB_REF_NAME: 'look',
                    GITHUB_SERVER_URL: 'https://example.invalid',
                    GITHUB_REPOSITORY: 'a/b',
                },
            }),
    };
}

test('the pictures that changed are saved in one commit on the branch, and nothing else is', () => {
    const { git, head, save } = project({
            'front.png': picture('new front'),
            'behind.png': picture('old behind'),
            'selection.png': picture('first selection'),
            'evil.yml': 'not a picture',
        }),
        before = head(),
        { status, stderr } = save();
    assert.equal(status, 0, stderr);
    assert.equal(git('origin.git', 'rev-parse', 'look^'), before);
    assert.deepEqual(git('origin.git', 'diff', '--name-status', before, 'look').split('\n'), [
        'M\ttests/pictures/front.png',
        'A\ttests/pictures/selection.png',
    ]);
    assert.match(
        git('origin.git', 'log', '-1', '--format=%an %B', 'look'),
        /^github-actions\[bot\] Renew the reference pictures\n\nDrawn by https:\/\/example\.invalid\/a\/b\/actions\/runs\/77$/,
    );
});

test('when no picture changed, nothing is committed', () => {
    const { head, save } = project({ 'front.png': picture('old front'), 'behind.png': picture('old behind') }),
        before = head(),
        { status, stdout } = save();
    assert.equal(status, 0);
    assert.match(stdout, /^::notice::Every picture is as it was/m);
    assert.equal(head(), before);
});

test('pictures of a branch that moved on meanwhile are not saved', () => {
    const { git, at, head, save } = project({ 'front.png': picture('new front') });
    fs.writeFileSync(at('author/later.txt'), 'later');
    git('author', 'add', '.');
    git('author', 'commit', '--quiet', '--message', 'A later change');
    git('author', 'push', '--quiet', 'origin', 'look');
    const before = head();
    assert.notEqual(save().status, 0);
    assert.equal(head(), before);
});

test('the pictures are drawn by a job that may only read, and never for main or a tag', () => {
    const { draw, save } = jobsOf('pictures');
    assert.match(
        draw,
        /if: github\.ref_type != 'branch' \|\| github\.ref == 'refs\/heads\/main'\n {8}run: \|\n.*::error::.*\n +exit 1\n/,
    );
    assert.ok(draw.indexOf('exit 1') < draw.indexOf('uses: '), 'before anything else');
    assert.match(draw, /run: npx playwright test reference --update-snapshots=changed$/m);
    assert.match(save, /^ {4}needs: draw$/m);
});
