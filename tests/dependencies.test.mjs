// Every dependency is pinned exactly, and the update bot offers only what can be taken (D006, "Dependencies").
// Each rule is a function that answers with sentences, so that it can be tried on a copy with one fault too.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = path.join(import.meta.dirname, '..'),
    read = (file) => fs.readFileSync(path.join(root, file), 'utf8'),
    BOT = '.github/dependabot.yml',
    KERNEL = '@commonplace-technologies/';
/** Workflows, and actions of our own if there ever are some. */
const WORKFLOWS = fs
    .globSync('.github/**/*.{yml,yaml}', { cwd: root })
    .filter((file) => file !== BOT && !file.includes('ISSUE_TEMPLATE'));
const none = (sentences) => assert.ok(!sentences.length, `\n${sentences.join('\n')}`);

// ---- Exact versions

const EXACT = /^(?:npm:(?:@[\w.-]+\/)?[\w.-]+@)?\d+\.\d+\.\d+(?:-[\w.-]+)?$/; // with npm: it is a package under another name
const FIELDS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies', 'overrides'];

function rangesIn(manifest) {
    // an override can hold further ones
    const entries = (at, value) =>
        typeof value === 'object'
            ? Object.entries(value).flatMap(([name, inner]) => entries([...at, name], inner))
            : [[at.join(' > '), value]];
    return FIELDS.flatMap((field) => entries([field], manifest[field] ?? {}))
        .filter(([, version]) => !EXACT.test(version))
        .map(([at, version]) => `package.json, ${at}: "${version}" is not one exact version.`);
}

/** The lockfile decides what is installed: each package comes from npm's registry, under its own name and version. */
function foreignIn(lock) {
    const { '': root, ...packages } = lock.packages,
        ours = { ...root.dependencies, ...root.devDependencies };
    return Object.entries(packages).flatMap(([at, { version, resolved, integrity }]) => {
        const folder = at.split('node_modules/').at(-1),
            name = /^npm:(.+)@/.exec(ours[folder])?.[1] ?? folder,
            from = `https://registry.npmjs.org/${name}/-/${path.posix.basename(name)}-${version}.tgz`;
        return resolved === from && /^sha512-[\w+/]{86}==$/.test(integrity)
            ? []
            : [`package-lock.json, ${at}: it must come from ${from}, with a sha512 checksum.`];
    });
}

/** What a workflow or an action names as a program of somebody else, as [match, key, value with its comment]. */
const named = (text) => text.matchAll(/(?:^|[\s{,])["']?(uses|image|container)["']?[ \t]*:[ \t]+(\S.*)$/gm);
const ACTION = /^[\w-]+\/[\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/,
    OWN_ACTION = /^\.\/[\w./-]+$/,
    IMAGE = /^["']?(?:docker:\/\/)?[\w./:-]+(?:@sha256:[0-9a-f]{64}|:v?\d+\.\d+\.\d+(?:[-.][\w.-]+)?)["']?(?: +#.*)?$/;

function unpinnedIn(file, text) {
    return [...named(text)].flatMap(([, key, value]) => {
        if (key === 'uses' && !/^["']?docker:/.test(value))
            return ACTION.test(value) || OWN_ACTION.test(value)
                ? []
                : [`${file}: ${value} needs the 40 characters of its commit, and its version as a comment: # v1.2.3`];
        return IMAGE.test(value) ? [] : [`${file}: ${value} needs a tag such as 1.2.3, or a digest.`];
    });
}

test('package.json names one exact version of each package, and .node-version one of Node', () => {
    none(rangesIn(JSON.parse(read('package.json'))));
    assert.match(read('.node-version'), /^\d+\.\d+\.\d+\n$/);
});

test('each action is pinned by its commit, with its version beside it, and each container image by tag or digest', () => {
    assert.ok(WORKFLOWS.length > 4);
    none(WORKFLOWS.flatMap((file) => unpinnedIn(file, read(file))));
    // The container to work in is described in JSON, where a comma can follow the image.
    const file = '.devcontainer/devcontainer.json',
        text = read(file).replace(/,$/gm, '');
    assert.equal([...named(text)].length, 1);
    none(unpinnedIn(file, text));
});

test('a range is found in every field of package.json', () => {
    for (const field of FIELDS)
        for (const version of [
            '^1.2.3',
            '~1.2.3',
            '>=1.2.3',
            '1.2.x',
            '1.2',
            '*',
            '',
            'latest',
            'github:a/b',
            'npm:b@^1.2.3',
        ]) {
            const copy = JSON.parse(read('package.json'));
            copy[field] = { ...copy[field], sample: version };
            assert.deepEqual(rangesIn(copy), [
                `package.json, ${field} > sample: "${version}" is not one exact version.`,
            ]);
        }
    assert.equal(rangesIn({ overrides: { a: { b: '^1.0.0' } } }).length, 1);
    const exact = { a: '1.2.3', b: '1.2.3-rc.1', c: 'npm:@scope/d@1.2.3' };
    assert.deepEqual(rangesIn({ dependencies: exact, overrides: { a: { b: '1.0.0' } } }), []);
});

test('package-lock.json takes every package from the registry of npm', () => {
    // a package of our own: one that only another package brings can leave with it
    const at = 'node_modules/zod',
        lock = () => JSON.parse(read('package-lock.json')),
        { version } = lock().packages[at],
        elsewhere = `https://registry.npmjs.org/other/-/other-${version}.tgz`;
    none(foreignIn(lock()));
    for (const fault of [
        { resolved: `https://example.com/zod/-/zod-${version}.tgz` },
        { resolved: `https://registry.npmjs.org.example.com/zod/-/zod-${version}.tgz` },
        { resolved: elsewhere },
        { name: 'other', resolved: elsewhere },
        { resolved: 'git+ssh://git@github.com/a/b.git#0' },
        { resolved: undefined },
        { integrity: undefined },
        { integrity: 'sha1-AAAAAAAAAAAAAAAAAAAAAAAAAAA=' },
    ]) {
        const copy = lock();
        Object.assign(copy.packages[at], fault);
        assert.match(
            foreignIn(copy).join(),
            /^package-lock\.json, node_modules\/zod: [^,]+, with a sha512 checksum\.$/,
        );
    }
    const renamed = lock();
    renamed.packages[''].devDependencies.older = `npm:zod@${version}`;
    renamed.packages['node_modules/older'] = { ...renamed.packages[at], name: 'zod' };
    none(foreignIn(renamed));
});

test('an action or image that could change is found in a workflow', () => {
    const file = '.github/workflows/ci.yml',
        text = read(file),
        [, sha, version] = /actions\/checkout@([0-9a-f]{40}) # (v[\d.]+)/.exec(text),
        first = `uses: actions/checkout@${sha} # ${version}`,
        digest = `sha256:${'0'.repeat(64)}`;
    const found = (line) =>
        unpinnedIn(
            file,
            text.replace(first, () => line),
        ).length;
    for (const line of [
        `uses: actions/checkout@${version}`,
        'uses: actions/checkout@main',
        `uses: actions/checkout@${sha.slice(0, 7)} # ${version}`,
        `uses: actions/checkout@${sha}`,
        `uses: actions/checkout@${sha} # v7`,
        `"uses" : "actions/checkout@${version}"`,
        'uses: docker://alpine:3',
        'container: node',
        'container: node:latest',
        'image: node:22',
        'image: ghcr.io:443/a/b',
        `{ uses: actions/checkout@${version} }`,
        'container: { image: node:22 }',
    ])
        assert.equal(found(line), 1, line);
    for (const line of [
        first,
        `uses: a/b/folder@${sha} # v1.2.3`,
        'uses: ./.github/actions/ours',
        'uses: docker://alpine:3.21.0',
        'container: mcr.microsoft.com/playwright:v1.63.0-noble',
        `image: node@${digest}`,
        `image: "node:22@${digest}" # 22.24.0`,
    ])
        assert.equal(found(line), 0, line);
});

// ---- The update bot

/** The forms of YAML that the configuration uses. Any other line is refused: GitHub would say nothing before the merge. */
function parsed(text) {
    const lines = text
        .split('\n')
        .filter((line) => !/^\s*(?:#.*)?$/.test(line))
        .map((line) => {
            const parts = /^( *)(- )?([a-z-]+):(?: (\[.*?\]|".*?"|\w[\w.-]*|\/))?(?: +#.*)?$/.exec(line);
            assert.ok(parts, `${BOT}: this test cannot read the line "${line}".`);
            return { at: parts[1].length, item: Boolean(parts[2]), key: parts[3], value: parts[4] };
        });
    const list = (at) => {
        const items = [];
        while (lines[0]?.at === at && lines[0].item) {
            Object.assign(lines[0], { at: at + 2, item: false });
            items.push(map(at + 2));
        }
        return items;
    };
    const map = (at) => {
        const members = {};
        while (lines[0]?.at === at && !lines[0].item) {
            const { key, value } = lines.shift();
            assert.ok(!(key in members), `${BOT} says "${key}" twice.`);
            if (value) members[key] = /^["[]/.test(value) ? JSON.parse(value) : value;
            else {
                assert.ok(lines[0]?.at > at, `${BOT}: nothing stands below "${key}".`);
                members[key] = lines[0].item ? list(lines[0].at) : map(lines[0].at);
            }
        }
        return members;
    };
    const whole = map(0);
    assert.equal(lines.length, 0, `${BOT}: "${lines[0]?.key}" is indented wrongly.`);
    return whole;
}

/** D006's table of groups. The bot takes the first group that fits, so their order counts. */
function demandRoutine(text) {
    const { version, updates } = parsed(text),
        common = { directory: '/', schedule: { interval: 'monthly' } };
    assert.equal(version, '2');
    const found = updates.map(({ ignore, groups, ...rest }) => ({
        ...rest,
        groups: Object.entries(groups ?? {}),
        ignores: Boolean(ignore),
    }));
    assert.deepEqual(found, [
        {
            'package-ecosystem': 'npm',
            ...common,
            cooldown: { 'default-days': '7', exclude: [`${KERNEL}*`] },
            groups: [
                ['kernel', { patterns: [`${KERNEL}*`] }],
                ['three', { patterns: ['three', '@types/three'] }],
                ['tools', { 'dependency-type': 'development' }],
            ],
            ignores: true,
        },
        {
            'package-ecosystem': 'github-actions',
            ...common,
            cooldown: { 'default-days': '7' },
            groups: [['actions', { patterns: ['*'] }]],
            ignores: false,
        },
    ]);
}

test('the update bot looks once a month, waits seven days, and opens its pull requests in groups', () => {
    const bot = read(BOT);
    demandRoutine(bot);

    const [npm, actions] = bot.split(/(?=^ {2}- package-ecosystem: github-actions$)/m),
        ignore = npm.slice(npm.indexOf('    ignore:\n')).trimEnd(),
        groups = npm.slice(npm.indexOf('    groups:\n'), npm.indexOf('    ignore:\n')),
        three = /^ {6}three:\n.*\n/m.exec(npm)[0];
    for (const [fault, copy] of Object.entries({
        'no groups': npm.replace(groups, '') + actions,
        'no actions': npm,
        'a misspelled key': bot.replace('groups:', 'group:'),
        'a misspelled interval': bot.replace('monthly', 'montly'),
        'no wait': bot.replaceAll(/^ {4}cooldown:\n {6}default-days: 7\n/gm, ''),
        'the kernel waits': bot.replace(/^ +exclude: .*\n/m, ''),
        'tools of the wrong kind': bot.replace('dependency-type: development', 'dependency-type: production'),
        'the types of three.js among the tools':
            npm.replace(three, '').replace(/^ {6}tools:\n.*\n/m, `$&${three}`) + actions,
        'ignored in the wrong block': `${npm.replace(ignore, '')}${actions}${ignore}\n`,
        'a line that is no YAML': bot.replace('updates:\n', 'updates:\n  : [\n'),
        'a wrong indentation': bot.replace('      interval', '     interval').replace('    cooldown', '   cooldown'),
        'an entry twice': bot.replace('    directory: /\n', '$&$&'),
    })) {
        assert.notEqual(copy, bot, fault);
        assert.throws(() => demandRoutine(copy), assert.AssertionError, fault);
    }
});

const kernelPackages = fs.readdirSync(path.join(root, 'node_modules', KERNEL)).map((name) => KERNEL + name);

/** The first version above a range that the kernel asks for. */
function above(range) {
    const limit = /^>=[\d.]+ <(\d+\.\d+\.\d+)$/.exec(range),
        caret = /^\^([1-9]\d*)\.\d+\.\d+$/.exec(range);
    assert.ok(limit || caret, `This test cannot read the range "${range}" of the kernel. Teach it.`);
    return limit ? limit[1] : `${Number(caret[1]) + 1}.0.0`;
}

const TYPES = '@types/three';

/** The packages that Plumbline and the kernel both name are on the site once, so the bot must stay in the kernel's range. */
function heldWrongly(bot, manifests, ours) {
    const ignored = parsed(bot).updates.find((entry) => entry['package-ecosystem'] === 'npm').ignore ?? [],
        held = (name, from) =>
            ignored.some((entry) => entry['dependency-name'] === name && entry.versions?.includes(`>=${from}`));
    return manifests
        .flatMap((kernel) => Object.entries({ ...kernel.dependencies, ...kernel.peerDependencies }))
        .filter(([name]) => ours[name] && !name.startsWith(KERNEL))
        .flatMap(([name, range]) => (name === 'three' ? [name, TYPES] : [name]).map((held) => [held, range]))
        .filter(([name, range]) => !held(name, above(range)))
        .map(([name, range]) => `${BOT} must ignore ${name} ">=${above(range)}", because the kernel accepts ${range}.`);
}

/** The types of three.js have its minor version. Their last number is their own. */
function typesApart({ dependencies, devDependencies }) {
    const all = { ...dependencies, ...devDependencies },
        minor = (version) => version.split('.').slice(0, 2).join('.');
    return !all[TYPES] || minor(all[TYPES]) === minor(all.three)
        ? []
        : [`package.json: ${TYPES} ${all[TYPES]} does not describe three ${all.three}. Take the same minor version.`];
}

test('the types of three.js, once they are there, have its minor version', () => {
    none(typesApart(JSON.parse(read('package.json'))));
    const both = (types) => typesApart({ dependencies: { three: '0.181.2' }, devDependencies: { [TYPES]: types } });
    assert.deepEqual(both('0.181.0'), []);
    assert.equal(both('0.182.0').length, 1);
});

test('the update bot offers three.js and zod only in versions that the installed kernel accepts', () => {
    const ours = JSON.parse(read('package.json')).dependencies,
        manifests = kernelPackages.map((name) => JSON.parse(read(`node_modules/${name}/package.json`)));
    none(heldWrongly(read(BOT), manifests, ours));

    const without = read(BOT).replace(/ +- dependency-name: three\n.*\n/, '');
    assert.match(heldWrongly(without, manifests, ours).join(), /must ignore three ">=/);
    const wider = [{ peerDependencies: { three: '>=0.181.2 <0.200.0' }, dependencies: { zod: '^5.1.0' } }];
    assert.deepEqual(heldWrongly(read(BOT), wider, ours), [
        `${BOT} must ignore zod ">=6.0.0", because the kernel accepts ^5.1.0.`,
        `${BOT} must ignore three ">=0.200.0", because the kernel accepts >=0.181.2 <0.200.0.`,
        `${BOT} must ignore @types/three ">=0.200.0", because the kernel accepts >=0.181.2 <0.200.0.`,
    ]);
});
