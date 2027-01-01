// The release check and the move of the live site (D006, ADR-0013), on a repository that is made here with a remote of its
// own, and what the workflows and the rules to import must contain.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { check, compare, following, move, readChangelog, redirectsTo, versionOf } from '../build/release.mjs';

const root = path.join(import.meta.dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
// What the settings of this computer say about Git must not count, and no remote outside this test is known.
Object.assign(process.env, {
    GIT_CONFIG_GLOBAL: os.devNull,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.com',
});
const folders = [];
after(() => {
    for (const folder of folders) fs.rmSync(folder, { recursive: true });
});

const section = (version, rollback = 'safe') =>
    `## ${version} (2027-01-31)\n\nA few sentences about ${version}.\n\n### Fixed\n\n- A fault.\n\nRollback: ${rollback}\n`;
const FILES = {
    'package.json': '{ "version": "0.0.0" }',
    _redirects: `# Earlier versions\n${redirectsTo('v0').join('\n')}\n`,
    'CHANGELOG.md': '# Changelog\n\n## Unreleased\n\n## The original modeler\n\nIt has no number.\n',
};

/** A repository with `main` and `release` on a remote, both at the original modeler. */
function project() {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'release-'));
    folders.push(folder);
    const remote = path.join(folder, 'remote.git'),
        cwd = path.join(folder, 'work'),
        files = { ...FILES };
    const git = (...args) =>
        execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    execFileSync('git', ['init', '--quiet', '--bare', '--initial-branch=main', remote]);
    execFileSync('git', ['init', '--quiet', '--initial-branch=main', cwd]);
    git('remote', 'add', 'origin', remote);
    // as if it was merged and fetched: only what moves the live site asks the remote
    const commit = (changes = {}, branch = 'main') => {
        Object.assign(files, changes);
        for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(cwd, name), text);
        git('add', '--all');
        git('commit', '--quiet', '--allow-empty', '--message', 'A change');
        const at = git('rev-parse', 'HEAD');
        git('update-ref', `refs/remotes/origin/${branch}`, at);
        return at;
    };
    const tag = (version) => git('tag', `v${version}`);
    /** The pull request that closes the Unreleased section. */
    const prepare = (version, rollback, changes = {}) =>
        commit({
            'package.json': JSON.stringify({ version }),
            'CHANGELOG.md': files['CHANGELOG.md'].replace(
                '## Unreleased\n',
                `## Unreleased\n\n${section(version, rollback)}`,
            ),
            ...changes,
        });
    const original = commit();
    git('push', '--quiet', 'origin', `${original}:refs/heads/release`);
    return {
        ...{ cwd, git, files, commit, tag, prepare, original },
        faults: (version, mode = 'release') => check(mode, `v${version}`, cwd).faults,
        /** All of a release, or of the way back to one. */
        go(version, mode = 'release') {
            const plan = check(mode, `v${version}`, cwd);
            assert.deepEqual(plan.faults, [], `${mode} ${version}`);
            move(plan, cwd);
            return plan;
        },
        publish(version, rollback, changes) {
            const at = prepare(version, rollback, changes);
            tag(version);
            this.go(version);
            return at;
        },
        /** Where a branch is on the remote, not where this copy believes it to be. */
        remote: (branch) => git('ls-remote', 'origin', `refs/heads/${branch}`).split('\t')[0],
    };
}
const withRedirects = (...branches) => ({
    _redirects: `${['v0', ...branches].flatMap(redirectsTo).join('\n')}\n`,
});

test('two releases go live, the first one comes back, and the second one again', () => {
    const p = project();
    const first = p.publish('0.1.0');
    assert.equal(p.remote('release'), first);
    const second = p.publish('0.1.1');
    assert.equal(p.remote('release'), second);
    const back = p.go('0.1.0', 'rollback');
    assert.deepEqual([back.live, back.liveVersion, p.remote('release')], [second, '0.1.1', first]);
    p.go('0.1.1', 'rollback');
    assert.equal(p.remote('release'), second);
    p.go('0.1.1');
    assert.equal(p.remote('release'), second, 'the same release once more changes nothing');
    assert.equal(p.remote('v0.1'), '', 'no newer minor release has replaced it');
});

test('the notes are the section of the release, and nothing else', () => {
    const p = project();
    p.prepare('0.1.0');
    p.tag('0.1.0');
    assert.equal(
        check('release', 'v0.1.0', p.cwd).notes,
        'A few sentences about 0.1.0.\n\n### Fixed\n\n- A fault.\n\nRollback: safe',
    );
});

test('a release can be checked before its tag is made, and then does not move', () => {
    const p = project();
    const at = p.prepare('0.1.0');
    const { faults, tagged, commit } = check('release', 'v0.1.0', p.cwd);
    assert.deepEqual([faults, tagged, commit], [[], false, at]);
    const { status, stderr } = spawnSync(
        process.execPath,
        [path.join(root, 'build/release.mjs'), 'release', 'v0.1.0', '--move'],
        { cwd: p.cwd, encoding: 'utf8' },
    );
    assert.equal(status, 1);
    assert.match(stderr, /v0\.1\.0 is not there yet/);
    assert.equal(p.remote('release'), p.original);
});

test('a replaced minor release stays at an address of its own, at the commit that was live', () => {
    const p = project();
    const good = p.publish('0.1.0');
    p.publish('0.1.1');
    p.go('0.1.0', 'rollback'); // 0.1.1 was bad, so this is what 0.1 was at the end
    p.publish('0.2.0', 'barrier', withRedirects('v0.1'));
    assert.equal(p.remote('v0.1'), good);
    p.publish('0.2.1');
    assert.equal(p.remote('v0.2'), '');
    const last = p.remote('release');
    p.publish('0.3.0', 'safe', withRedirects('v0.1', 'v0.2'));
    assert.deepEqual([p.remote('v0.1'), p.remote('v0.2')], [good, last], 'and the first address never changes');
});

test('a version branch that somebody else has made is not replaced', () => {
    const p = project();
    p.publish('0.1.0');
    p.prepare('0.2.0', 'safe', withRedirects('v0.1'));
    p.tag('0.2.0');
    const plan = check('release', 'v0.2.0', p.cwd);
    p.git('push', '--quiet', 'origin', `${p.original}:refs/heads/v0.1`);
    p.git('update-ref', '-d', 'refs/remotes/origin/v0.1');
    assert.throws(() => move(plan, p.cwd), /The push was refused/);
    assert.equal(p.remote('v0.1'), p.original);
    assert.notEqual(p.remote('release'), plan.commit, 'and nothing else moves');
});

test('a version branch that is already there must be at a release of that version', () => {
    const p = project(),
        first = p.publish('0.1.0');
    p.publish('0.1.1');
    p.prepare('0.2.0', 'safe', withRedirects('v0.1'));
    p.git('update-ref', 'refs/remotes/origin/v0.1', p.original);
    assert.deepEqual(p.faults('0.2.0'), [
        `the branch v0.1, which /v0.1/ opens, is at ${p.original}, and that is no release of 0.1`,
    ]);
    p.git('update-ref', 'refs/remotes/origin/v0.1', first);
    const { faults, keep } = check('release', 'v0.2.0', p.cwd);
    assert.deepEqual([faults, keep], [[], []]);
});

test('the live site does not move when it changed after the check', () => {
    const p = project();
    p.publish('0.1.0');
    const at = p.prepare('0.1.1');
    p.tag('0.1.1');
    const plan = check('release', 'v0.1.1', p.cwd);
    p.git('push', '--quiet', '--force', 'origin', `${p.original}:refs/heads/release`);
    assert.throws(
        () => move(plan, p.cwd),
        (error) =>
            error.message.includes(
                `git push --force-with-lease=refs/heads/release:${plan.live} origin ${at}:refs/heads/release`,
            ),
        'the message has what the owner can run',
    );
    assert.equal(p.remote('release'), p.original);
});

test('a tag that is not on main is refused', () => {
    const p = project();
    p.git('checkout', '--quiet', '-b', 'side');
    p.files['CHANGELOG.md'] = `# Changelog\n\n${section('0.1.0')}`;
    const at = p.commit({ 'package.json': '{ "version": "0.1.0" }' }, 'side');
    p.tag('0.1.0');
    assert.deepEqual(p.faults('0.1.0'), [`the commit ${at} is not on main`]);
});

const refused = project(),
    good = { ...FILES, 'package.json': '{ "version": "0.1.0" }', 'CHANGELOG.md': section('0.1.0') };
test('the release that the next tests break has no fault', () => {
    refused.commit(good);
    assert.deepEqual(refused.faults('0.1.0'), []);
});
for (const [what, changes, says] of /** @type {[string, Record<string, string>, RegExp][]} */ ([
    [
        'another version in package.json',
        { 'package.json': '{ "version": "0.0.9" }' },
        /^package\.json says 0\.0\.9, not 0\.1\.0/,
    ],
    ['no section', { 'CHANGELOG.md': '# Changelog\n' }, /^CHANGELOG\.md has no section "0\.1\.0 \(<date>\)"/],
    [
        'a section without a date',
        { 'CHANGELOG.md': section('0.1.0').replace(' (2027-01-31)', '') },
        /the heading "0\.1\.0" must be like/,
    ],
    [
        'a day that does not exist',
        { 'CHANGELOG.md': section('0.1.0').replace('01-31', '02-30') },
        /the heading .* must be like/,
    ],
    [
        'a list without a sentence before it',
        { 'CHANGELOG.md': section('0.1.0').replace(/A few.*\n/, '') },
        /must open with a few sentences/,
    ],
    [
        'a section without a rollback line',
        { 'CHANGELOG.md': section('0.1.0').replace(/Rollback.*\n/, '') },
        /its last line must be/,
    ],
    ['a rollback line with another word', { 'CHANGELOG.md': section('0.1.0', 'maybe') }, /its last line must be/],
    ['two sections', { 'CHANGELOG.md': section('0.1.0') + section('0.1.0') }, /it is there twice/],
    [
        'text that is still unreleased',
        { 'CHANGELOG.md': `## Unreleased\n\n- More.\n\n${section('0.1.0')}` },
        /still text below Unreleased/,
    ],
    [
        'no way to the original modeler',
        { _redirects: '' },
        /^_redirects lacks the line: \/v0 https:\/\/v0\.cpk-model\.pages\.dev\/ 302/,
    ],
]))
    test(`a release with ${what} is refused`, () => {
        refused.commit({ ...good, ...changes });
        assert.match(refused.faults('0.1.0')[0] ?? 'no fault', says);
    });

test('every fault is named at once, by the command too', () => {
    const p = project();
    p.commit({ 'CHANGELOG.md': '', _redirects: '' });
    p.tag('0.3.0');
    const { status, stdout, stderr } = spawnSync(
        process.execPath,
        [path.join(root, 'build/release.mjs'), 'release', 'v0.3.0', '--move', '--notes', path.join(p.cwd, 'notes.md')],
        { cwd: p.cwd, encoding: 'utf8' },
    );
    assert.deepEqual([status, stdout], [1, '']);
    assert.deepEqual(stderr.trim().split('\n- '), [
        'v0.3.0 cannot go live:',
        'package.json says 0.0.0, not 0.3.0',
        'CHANGELOG.md has no section "0.3.0 (<date>)"',
        '0.3.0 does not follow the original: the next is 0.1.0',
        '_redirects lacks the line: /v0 https://v0.cpk-model.pages.dev/ 302',
        '_redirects lacks the line: /v0/* https://v0.cpk-model.pages.dev/:splat 302',
    ]);
    assert.equal(p.remote('release'), p.original);
});

test('a version follows the newest release by one step', () => {
    const p = project();
    p.publish('0.1.0');
    for (const version of ['0.1.2', '0.3.0', '0.0.9']) {
        p.git('checkout', '--quiet', p.git('rev-parse', 'origin/main'));
        p.git('reset', '--quiet', '--hard');
        p.git('tag', `v${version}`, p.prepare(version, 'safe', withRedirects('v0.1')));
        assert.match(p.faults(version).join(), /does not follow 0\.1\.0: the next is 0\.1\.1, or 0\.2\.0, or 1\.0\.0/);
        p.git('tag', '-d', `v${version}`);
    }
});

test('a release comes after what was released before it', () => {
    const p = project();
    const older = p.prepare('0.1.1');
    p.publish('0.1.0');
    p.git('tag', 'v0.1.1', older);
    assert.deepEqual(p.faults('0.1.1'), [
        `the commit ${older} does not come after release 0.1.0 on main`,
        `the commit ${older} does not come after what is live on main`,
    ]);
});

test('a minor release needs the address of the one that it replaces, and a patch is never a barrier', () => {
    const p = project();
    p.publish('0.1.0');
    p.prepare('0.2.0');
    assert.deepEqual(p.faults('0.2.0'), [
        '_redirects lacks the line: /v0.1 https://v0-1.cpk-model.pages.dev/ 302',
        '_redirects lacks the line: /v0.1/* https://v0-1.cpk-model.pages.dev/:splat 302',
    ]);
    p.prepare('0.1.1', 'barrier');
    assert.match(p.faults('0.1.1').join(), /a patch cannot be a barrier/);
});

test('a tag that failed, or is a slip of the pen, uses up its number and stops nothing', () => {
    const p = project();
    p.git('tag', 'v9.0.0');
    p.git('tag', 'v0.1.0');
    p.git('tag', 'vault');
    p.git('tag', 'v8.0.0', p.commit({ 'package.json': 'broken' }));
    p.publish('0.1.1');
    assert.deepEqual(check('release', 'v0.1.1', p.cwd).liveVersion, '0.1.1');
    assert.throws(() => check('rollback', 'v0.1.0', p.cwd), /v0\.1\.0 is not the tag of a release on main/);
    assert.deepEqual(following('0.1.1', new Set(['0.1.2', '0.2.0'])), ['0.1.3', '0.2.1', '1.0.0']);
});

test('a tag that was refused is no release: the way back passes it, and never ends at it', () => {
    const p = project(),
        first = p.publish('0.1.0');
    const unreleased = p.files['CHANGELOG.md'].replace('## Unreleased\n', '## Unreleased\n\n- Forgotten.\n');
    p.prepare('0.1.1', 'safe', { 'CHANGELOG.md': unreleased.replace('- Forgotten.\n', `$&\n${section('0.1.1')}`) });
    p.tag('0.1.1');
    assert.match(p.faults('0.1.1').join(), /still text below Unreleased/);
    // what the runbook says: correct main, and tag the next number
    p.commit({ 'CHANGELOG.md': unreleased.replace('- Forgotten.\n', '') });
    p.publish('0.1.2');
    assert.throws(
        () => check('rollback', 'v0.1.1', p.cwd),
        /v0\.1\.1 is not the tag of a release on main:\n- .*still text below Unreleased/,
    );
    p.go('0.1.0', 'rollback');
    assert.equal(p.remote('release'), first);
});

for (const [how, spoil] of /** @type {[string, (p: ReturnType<typeof project>) => void][]} */ ([
    ['made too early', () => {}],
    ['refused for a missing address', (p) => p.prepare('0.2.0', 'barrier')],
]))
    test(`a minor release can be a barrier when the tag of its first number was ${how}`, () => {
        const p = project();
        p.publish('0.1.0');
        const before = p.files['CHANGELOG.md'];
        spoil(p);
        p.tag('0.2.0');
        assert.notDeepEqual(p.faults('0.2.0'), []);
        p.commit({ 'CHANGELOG.md': before });
        p.publish('0.2.1', 'barrier', withRedirects('v0.1'));
        assert.deepEqual(p.faults('0.1.0', 'rollback'), ['0.2.1 is a barrier']);
        p.prepare('0.2.2', 'barrier');
        assert.match(p.faults('0.2.2').join(), /a patch cannot be a barrier/);
        // and the number that was never live gets no address
        p.commit({ 'CHANGELOG.md': p.files['CHANGELOG.md'].replace(section('0.2.2', 'barrier'), '') });
        p.prepare('0.3.0', 'safe', withRedirects('v0.1', 'v0.2'));
        const { faults, keep } = check('release', 'v0.3.0', p.cwd);
        assert.deepEqual([faults, keep], [[], [{ branch: 'v0.2', commit: p.remote('release') }]]);
    });

test('no way leads back past a barrier, and main has the last word on what is one', () => {
    const p = project();
    p.publish('0.1.0');
    p.publish('0.2.0', 'barrier', withRedirects('v0.1'));
    p.publish('0.2.1');
    assert.deepEqual(p.faults('0.2.0', 'rollback'), [], 'to the barrier itself');
    assert.deepEqual(p.faults('0.1.0', 'rollback'), ['0.2.0 is a barrier']);
    // found out after the release, and written into the changelog on main
    const changelog = p.files['CHANGELOG.md'];
    p.commit({ 'CHANGELOG.md': changelog.replace(/(about 0\.2\.1[\s\S]*?Rollback: )safe/, '$1barrier') });
    assert.deepEqual(p.faults('0.2.0', 'rollback'), ['0.2.1 is a barrier']);
    p.commit({ 'CHANGELOG.md': changelog.replace(/## 0\.2\.1[\s\S]*?Rollback: safe\n/, '') });
    assert.deepEqual(p.faults('0.2.0', 'rollback'), ['CHANGELOG.md on main has no rollback line for 0.2.1']);
});

test('nothing leads back from a site that is no release', () => {
    const p = project();
    p.prepare('0.1.0');
    p.tag('0.1.0');
    assert.throws(() => check('rollback', 'v0.1.0', p.cwd), /is not a release, so nothing leads back from it/);
});

test('what is not the tag of a release is refused before anything uses it', () => {
    for (const tag of [
        undefined,
        '',
        'v',
        '0.1.0',
        'v0.1',
        'v0.1.0-beta',
        'v01.1.0',
        'v0.1.0\n',
        'v0.1.0 --move',
        '--upload-pack=x',
        'v$(id)',
        'v0.1.0;id',
        '../v0.1.0',
    ])
        assert.throws(() => versionOf(tag), /is not the tag of a release/, String(tag));
    assert.equal(versionOf('v0.10.2'), '0.10.2');
    assert.throws(() => check('other', 'v0.1.0', project().cwd), /neither release nor rollback/);
});

test('versions are compared by their numbers', () => {
    const sorted = ['0.9.0', '0.10.0', '0.10.1', '0.10.10', '1.0.0'];
    assert.deepEqual([...sorted].reverse().sort(compare), sorted);
});

test('the changelog of this repository is one that the release check reads', () => {
    const { unreleased, releases } = readChangelog(read('CHANGELOG.md')),
        { version } = JSON.parse(read('package.json'));
    assert.deepEqual(
        [...releases.values()].flatMap((r) => r.faults.map((fault) => `${r.version}: ${fault}`)),
        [],
    );
    assert.ok(unreleased || releases.has(version), 'it describes the version of package.json');
});

// ---- The rules that the owner imports, and the workflows

const ruleset = (name) => JSON.parse(read(`.github/rulesets/${name}.json`));

test('the rules keep the branch release from going, and let in only a commit that passed the release check', () => {
    const { rules, ...rest } = ruleset('release');
    assert.deepEqual(rest, {
        name: 'release',
        target: 'branch',
        enforcement: 'active',
        conditions: { ref_name: { include: ['refs/heads/release'], exclude: [] } },
        bypass_actors: [],
    });
    // without `non_fast_forward` and `update`: a rollback goes back to an earlier commit
    assert.deepEqual(rules.map((r) => r.type).sort(), ['deletion', 'required_status_checks']);
    assert.deepEqual(rules.find((r) => r.type === 'required_status_checks').parameters, {
        strict_required_status_checks_policy: false,
        required_status_checks: [{ context: 'release', integration_id: 15368 }],
    });
});

test('the rules let nobody move or delete the tag of a release, and let it be made', () => {
    const { rules, ...rest } = ruleset('tags');
    assert.deepEqual(rest, {
        name: 'tags',
        target: 'tag',
        enforcement: 'active',
        conditions: { ref_name: { include: ['refs/tags/v*'], exclude: [] } },
        bypass_actors: [],
    });
    assert.deepEqual(rules.map((r) => r.type).sort(), ['deletion', 'non_fast_forward', 'update']);
});

test('the rules let nobody change or delete the branch of an earlier version, and let it be made', () => {
    const { rules, ...rest } = ruleset('versions');
    assert.deepEqual(rest, {
        name: 'versions',
        target: 'branch',
        enforcement: 'active',
        conditions: { ref_name: { include: ['refs/heads/v*.*'], exclude: [] } },
        bypass_actors: [],
    });
    assert.deepEqual(rules, ruleset('v0').rules, 'the same as for v0');
    assert.deepEqual(rules.map((r) => r.type).sort(), ['deletion', 'non_fast_forward', 'update']);
});

/** The jobs of a workflow, each as its text. */
const jobsOf = (workflow) =>
    Object.fromEntries(
        read(`.github/workflows/${workflow}.yml`)
            .split(/^jobs:\n/m)[1]
            .split(/^(?= {2}\w+:\n)/m)
            .filter((job) => /^ {2}\w/.test(job))
            .map((job) => [/^ {2}(\w+):/.exec(job)[1], job]),
    );

test('the release workflow stops at the release check, moves, then proves', () => {
    const { release, move: moving, smoke } = jobsOf('release');
    // the name that the ruleset asks for, and only on the commit of a tag
    assert.match(release, /^ {4}name: \$\{\{ github\.event_name == 'push' && 'release' \|\| 'rollback' \}\}$/m);
    assert.match(release, /run: node build\/release\.mjs "\$MODE" "\$TAG"$/m);
    assert.match(moving, /^ {4}needs: release$/m);
    assert.match(smoke, /^ {4}needs: move$/m);
    for (const job of [moving, smoke])
        assert.doesNotMatch(job, /^ {4}if:/m, 'a job without a condition needs the one before');
    assert.match(
        read('.github/workflows/release.yml'),
        /\nconcurrency:\n {2}group: release\n {2}cancel-in-progress: false\n/,
    );
});

test('the owner can put an approval before the move, and before nothing else', () => {
    const { move: moving, ...others } = jobsOf('release');
    assert.match(moving, /^ {4}environment: live$/m);
    for (const [name, job] of Object.entries(others)) assert.doesNotMatch(job, /environment:/, name);
});

test('the live site is still proven when its notes cannot be published', () => {
    const step = jobsOf('release').move.split('- name: Publish the notes\n')[1],
        script = step.split('run: |\n')[1].replace(/^ {10}/gm, ''),
        bin = fs.mkdtempSync(path.join(os.tmpdir(), 'gh-'));
    folders.push(bin);
    fs.writeFileSync(path.join(bin, 'gh'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
    const { status, stdout } = spawnSync('bash', ['-e', '-c', script], {
        env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, TAG: 'v0.1.0', RUNNER_TEMP: bin },
        encoding: 'utf8',
    });
    assert.equal(status, 0, 'a step that fails would skip the smoke test');
    assert.match(stdout, /^::warning::The notes of v0\.1\.0 are not published/);
});

test('only the job that moves the live site may write, and it runs no package', () => {
    for (const workflow of ['ci', 'preview', 'release']) {
        const text = read(`.github/workflows/${workflow}.yml`);
        assert.match(text, /^permissions:\n {2}contents: read$/m, workflow);
        assert.doesNotMatch(text, /secrets\./, workflow);
        for (const [name, job] of Object.entries(jobsOf(workflow))) {
            const isMove = workflow === 'release' && name === 'move';
            assert.equal(/: write/.test(job), isMove, `${workflow}, ${name}`);
            assert.equal(/persist-credentials: true/.test(job), isMove, `${workflow}, ${name}`);
            if (job.includes('actions/checkout')) assert.match(job, /persist-credentials: /, `${workflow}, ${name}`);
            if (isMove) assert.doesNotMatch(job, /\bnpm |\bnpx /);
        }
    }
});

test('no text from outside becomes a part of a command, and every action has the pin that CI has', () => {
    const pins = (text) => new Set([...text.matchAll(/uses: (.+)/g)].map(([, use]) => use));
    const known = pins(read('.github/workflows/ci.yml'));
    for (const workflow of ['preview', 'release']) {
        const text = read(`.github/workflows/${workflow}.yml`),
            commands = [...text.matchAll(/^( *)(?:- )?run: (?:\|\n((?:\1 {2,}.*\n)+)|(.*))/gm)];
        assert.equal(commands.length, text.match(/\brun: /g).length, workflow);
        for (const [command] of commands) assert.doesNotMatch(command, /\$\{\{/, command);
        for (const pin of pins(text)) assert.ok(known.has(pin), pin);
    }
});
