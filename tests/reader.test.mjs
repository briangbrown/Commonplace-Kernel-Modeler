// The strict reader (D011) in Node: every frozen file opens with what it held, and every other one is refused by code.
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import test, { after, before } from 'node:test';
import * as K from '@commonplace-technologies/kernel';
import { say, sayStored } from '../src/core/formats/messages.js';
import { LIMITS, read } from '../src/core/formats/read.js';
import { described, options, sha256 } from './fixtures/describe.mjs';
import { documentOf, frozen, oversized, refused, unlisted } from './fixtures/index.mjs';

const { kernel } = options.geometry;
before(() => K.loadKernel());

const near = (a, b) => a === b || Math.abs(a / b - 1) < 1e-9;

test('no frozen file has changed, and every file is listed', () => {
    const changed = frozen.filter((f) => sha256(f.path) !== f.sha256).map((f) => f.name);
    assert.deepEqual(changed, [], 'people have files like these: take the change back, and add a file instead');
    assert.deepEqual([unlisted('v1', frozen), unlisted('refused', refused)], [[], []]);
});

for (const file of frozen)
    test(`${file.name} opens with its counts, volumes, names and paint`, async () => {
        const r = await read(await fs.openAsBlob(file.path), options);
        assert.ok(r.ok, JSON.stringify(r.error));
        const { units, root, defs, insts } = r.value.document,
            found = [root, ...defs].map(described);
        assert.deepEqual(
            { units, placed: insts.length, notices: r.notices.map((n) => n.code) },
            { units: file.units, placed: file.placed, notices: file.notices },
        );
        assert.deepEqual(
            found.map((d) => ({ ...d, volume: null })),
            file.definitions.map((d) => ({ ...d, volume: null })),
        );
        for (const [i, d] of file.definitions.entries())
            assert.ok(near(found[i].volume, d.volume), `${d.name}: ${found[i].volume} m³ for ${d.volume}`);
        for (const d of [root, ...defs])
            assert.ok(
                [...d.colors.keys()].every((face) => K.query(d.model).face(face)),
                'paint stays only on faces that are there',
            );
    });

test('each file with one thing wrong is refused, with its code and the place', async () => {
    const large = oversized();
    after(() => large.remove());
    for (const { name, path, code, data } of [...refused, ...large]) {
        const r = await read(await fs.openAsBlob(path), options);
        assert.deepEqual(r.ok || { code: r.error.code, data: r.error.data }, { code, data }, name);
        assert.match(say(r.error), /^[A-Z][^<>]*\.$/, name);
        assert.match(
            sayStored(r.error),
            /^Your last model was not opened: (?!.*(another copy|smaller model))[^<>]*\.$/,
            `${name}: a stored model has no other copy to try`,
        );
    }
    const codes = ['damaged', 'geometry', 'invalid', 'newer', 'not-plumbline', 'too-large'].map((c) => `file.${c}`);
    assert.deepEqual(
        [...new Set([...refused, ...large].map((f) => f.code))].sort(),
        codes,
        'every code of the design has a file',
    );
});

// Just outside of what a member of a curve or a surface record may be. The files hold one of each kind.
const OUTSIDE = {
    arc: { center: [0, 0], normal: [0, 0, 2], refAxis: [1, 1, 0], radius: 0, startAngle: '0' },
    ellipse: { center: [0, 0, 0, 0], axisU: [0, 0, 0], axisV: [0, 0, 0], startAngle: '0' },
    plane: { normal: [0, 0, 1.00001], offset: '0' },
    line: { point: [0, 0], direction: [0, 0, 2] },
};
test('a curve or a surface record with a member out of its range is refused', async () => {
    const text = readFileSync(frozen.find((f) => f.name === 'curves.json').path, 'utf8');
    for (const [kind, members] of Object.entries(OUTSIDE))
        for (const [member, value] of Object.entries(members)) {
            const data = JSON.parse(text),
                meshes = [data.root, ...data.defs].map((d) => d.mesh.mesh);
            const record = meshes
                .flatMap((m) => [...m.halfEdges.map((h) => h.curve), ...m.carriers])
                .find((r) => (r?.type ?? r?.kind) === kind);
            assert.ok(member in record, `${kind} ${member}`);
            record[member] = value;
            const { error } = await read(JSON.stringify(data), options);
            assert.deepEqual(
                [error?.code, error?.data.path.split('.').at(-1)],
                ['file.invalid', member],
                `${kind} ${member}`,
            );
        }
});

test('a matrix has 0, 0, 0, 1 as its last row', async () => {
    for (const at of [3, 7, 11, 15]) {
        const data = JSON.parse(documentOf(1, 1));
        data.insts[0].matrix[at] += 0.5;
        assert.deepEqual(
            (await read(JSON.stringify(data), options)).error?.data,
            { path: 'insts.0.matrix' },
            `number ${at}`,
        );
    }
});

test('a color in capital letters opens as it is written', async () => {
    const data = JSON.parse(readFileSync(frozen.find((f) => f.name === 'paint.json').path, 'utf8')),
        [face] = data.root.colors[0];
    data.root.colors = [[face, '#C96F4A']];
    assert.deepEqual([...(await read(JSON.stringify(data), options)).value.document.root.colors], [[face, '#C96F4A']]);
});

test('a long name is never cut inside a character', async () => {
    const named = (name) => read(documentOf(1, 1).replace('"Group"', JSON.stringify(name)), options);
    const [house, start] = ['\u{1f3e0}', 'x'.repeat(255)]; // the house takes two of the 256 places
    assert.equal((await named(start + house)).value.document.defs[0].name, start);
    assert.equal((await named(start.slice(1) + house + house)).value.document.defs[0].name, start.slice(1) + house);
});

test('the kernel gets the records alone, without its stamp and its list of edits', async () => {
    const got = [],
        loadModel = (saved, how) => {
            got.push([Object.keys(saved), how]);
            return K.loadModel(saved, how);
        };
    await read(readFileSync(frozen.find((f) => f.name === 'reopened.json').path, 'utf8'), {
        ...options,
        geometry: { ...options.geometry, loadModel },
    });
    assert.ok(got.length > 1);
    for (const one of got) assert.deepEqual(one, [['format', 'formatVersion', 'mesh'], { tolerances: 'keep' }]);
});

test('with a runner, the kernel loads here only what passed there, and looks for problems only there', async () => {
    const order = [],
        { geometry } = options;
    const watched = {
        kernel,
        loadModel: (saved, how) => {
            order.push('load');
            return geometry.loadModel(saved, how);
        },
        validate: () => assert.fail('the runner has done that'),
    };
    const text = documentOf(2, 2),
        open = (runner) => read(text, { ...options, geometry: watched, runner });
    const opened = await open(async (definitions, take) => {
        for (const [i, d] of definitions.entries()) {
            assert.deepEqual(Object.keys(d), ['format', 'formatVersion', 'mesh']);
            order.push(`try ${i}`);
            await null;
            take({ problems: i });
        }
        return { ok: true };
    });
    assert.deepEqual(order, ['try 0', 'load', 'try 1', 'load', 'try 2', 'load']);
    assert.equal(opened.value.document.defs.length, 2);
    assert.deepEqual(
        opened.notices.map((n) => [n.code, n.data.problems]),
        [
            ['file.geometry-problems', 1],
            ['file.geometry-problems', 2],
        ],
    );

    order.length = 0;
    const failed = await open(async (_, take) => {
        take({ error: { code: 'newer-format', message: 'Newer.' } });
        return { ok: true };
    });
    assert.deepEqual([failed.error.code, order], ['file.newer', []]);
    for (const code of ['runner.canceled', 'runner.silent', 'runner.failed', 'runner.unavailable']) {
        const { error } = await open(async () => ({
            ok: false,
            error: { code, kind: 'unavailable', data: {} },
            notices: [],
        }));
        assert.equal(error.code, code);
        assert.match(say(error), /^This file was not opened.*\.$/);
        assert.match(sayStored(error), /^Your last model was not opened: .*Reload the page to try again\.$/);
        assert.match(sayStored(error, 'The other model', ''), /^The other model was not opened: [^.]*\.$/, 'no advice');
    }
    assert.deepEqual(order, [], 'a document that did not pass is never loaded here');
});

test('a file that the browser cannot read to its end is refused as damaged', async () => {
    const start = new Blob(['{"app":"plumbline"']),
        broken = {
            size: 99,
            slice: (...range) => start.slice(...range),
            text: async () => {
                throw new DOMException('gone', 'NotReadableError');
            },
        };
    assert.equal((await read(broken, options)).error.code, 'file.damaged');
});

test('each limit has a file that it alone stops: without that limit, the same file opens as it is', async () => {
    const large = oversized(),
        met = new Set();
    after(() => large.remove());
    /** What the reader answers for a file, and the limit that it refused it for, or cut a name to. */
    const judged = async (path, limits = LIMITS) => {
        const { ok, error, notices } = {
            error: null,
            ...(await read(await fs.openAsBlob(path), { ...options, limits })),
        };
        const cut = notices.some((n) => n.code === 'file.name-cut') ? 'nameLength' : null;
        return { ok, limit: error?.data.limit ?? cut };
    };
    for (const { name, path } of [...frozen, ...refused, ...large]) {
        const { limit } = await judged(path);
        if (!limit) continue;
        met.add(limit);
        const without = { ...LIMITS, [limit]: Number.POSITIVE_INFINITY };
        assert.deepEqual(await judged(path, without), { ok: true, limit: null }, `${name} without ${limit}`);
    }
    assert.deepEqual([...met].sort(), Object.keys(LIMITS).sort(), 'a new limit needs a file in tests/fixtures');
});

test('a document at its limits opens', async () => {
    const limits = { ...LIMITS, definitions: 3, instances: 5, depth: 6 }; // 6 levels hold a matrix's numbers and the kernel's lists
    const opens = async (...size) => (await read(documentOf(...size), { ...options, limits })).ok;
    assert.deepEqual([await opens(3, 5), await opens(4, 5), await opens(3, 6)], [true, false, false]);
});

test("a refusal of the kernel keeps the kernel's own code and sentence, and a kernel that throws is a refusal too", async () => {
    const text = readFileSync(refused.find((f) => f.code === 'file.geometry').path, 'utf8');
    const { error } = await read(text, options);
    assert.deepEqual([error.kernel.verb, error.kernel.code], ['loadModel', 'unreadable']);
    assert.ok(say(error).endsWith(error.kernel.message));
    const long = await read(
        text.replaceAll(/"z06\w+"/g, (id) => `"${id.slice(1, -1).padEnd(5000, 'x')}"`),
        options,
    );
    assert.ok(
        long.error.kernel.message.length > 5000 && say(long.error).length < 300,
        'however long the ids in the file are',
    );
    const broken = await read(documentOf(1, 1), {
        ...options,
        geometry: {
            ...options.geometry,
            validate() {
                throw new Error('out of order');
            },
        },
    });
    assert.deepEqual(
        [broken.error.code, broken.error.kernel.code, broken.error.kernel.message],
        ['file.geometry', 'threw', 'out of order'],
    );
});

test('geometry with problems opens, with a notice', async () => {
    const data = JSON.parse(readFileSync(frozen.find((f) => f.name === 'groups.json').path, 'utf8'));
    const [a, , , b] = data.root.mesh.mesh.halfEdges;
    a.twin = b.id; // two edges that no longer agree about which face is next to which
    const r = await read(JSON.stringify(data), options);
    assert.deepEqual(
        r.notices.map((n) => [n.code, n.level, n.data.definition]),
        [['file.geometry-problems', 'warning', 'root']],
    );
    assert.match(say(r.notices[0]), /^The kernel finds \d+ problems? in the geometry of this model\.$/);
});

test('a build stamp is ignored, and a kernel stamp is obeyed', async () => {
    const stamped = (generator, requires) =>
        read(JSON.stringify({ ...JSON.parse(documentOf(1, 1)), generator, requires }), options);
    assert.ok((await stamped({ release: '9.9.9', time: 1.8e12 }, { kernel })).ok);
    const [major, minor, patch] = kernel.split('.').map(Number);
    for (const [release, code] of [
        [`${major}.${minor}.${patch + 1}`, 'file.newer'],
        [`${major}.${minor + 10}.0`, 'file.newer'],
        [`${major + 1}.0.0`, 'file.newer'],
        ['0.0.99', undefined],
        ['new', 'file.invalid'],
        [['99.0.0'], 'file.invalid'],
    ])
        assert.equal((await stamped(null, { kernel: release })).error?.code, code, release);
});

test('ids that name members of every object are only ids', async () => {
    const text = documentOf(2, 2)
        .replaceAll('"d0"', '"constructor"')
        .replace('"d1"', '"__proto__"')
        .replace('"i0"', '"toString"');
    const {
        value: { document },
    } = await read(text, options);
    assert.deepEqual(
        [document.defs.map((d) => d.id), document.insts.map((i) => i.defId)],
        [
            ['constructor', '__proto__'],
            ['constructor', 'constructor'],
        ],
    );
});
