// The model library (D005): what each saved model holds may improve, and never regress. tests/models/measure.mjs has the rules.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { drawn, library, UPDATE, update } from './models/library.mjs';
import { compare, measure } from './models/measure.mjs';
import { models } from './models/models.mjs';

const { records } = library;

test('every model has edits, a saved document and a record, and the library stays small', () => {
    const named = Object.keys(models).sort();
    assert.deepEqual([library.names.sort(), Object.keys(records).sort()], [named, named], `run \`${UPDATE}\``);
    const bytes = named.reduce((sum, name) => sum + Buffer.byteLength(library.saved(name)), 0);
    assert.ok(bytes < 2 ** 20, `${bytes} bytes, and each clone of the repository holds every one of them`);
});

for (const [name, model] of Object.entries(models))
    test(`${name} is as good as its record, saved and drawn anew`, async (t) => {
        const results = {
            'the saved document': await measure(library.saved(name)),
            'the model drawn anew': await measure(await drawn(model)),
        };
        for (const [what, found] of Object.entries(results)) {
            const { worse, better } = compare(records[name], found);
            assert.ok(
                !worse.length,
                `${name}: ${what} is not as good as recorded. ${model.holds}.\n    ${worse.join('\n    ')}\nRepair it. If this result is right, run \`${UPDATE} -- --accept ${name}\`.`,
            );
            if (better.length)
                t.diagnostic(`${name}: ${what} got better. Run \`${UPDATE}\` to keep that: ${better.join('; ')}`);
        }
    });

// Each of these leaves the application running, and takes something away from a model.
const BROKEN = [
    {
        what: 'walls that do not close around their floor',
        // their bottom is missing, as after the kernel's push beside other faces
        find: 'await pushFace(tx, c.part, faceId, by, !!moved)',
        replace: `await pushFace(tx, c.part, faceId, by, !!moved).then(async (made) => {
            const { q } = c.part,
                bottom = q.faceIds().filter((id) => q.face(id).outline.every((v) => !q.position(v)[2]));
            await tx.k(c.part, 'erase', (m) => K.erase(m, { entityIds: bottom }));
            return made;
        })`,
        model: 'walls-around-a-divided-floor',
        worse: [
            /^shapes: 1 closed and 1 open in the record, now 0 closed and 2 open$/,
            /^volume in m³: 8\.41.* now 0$/,
        ],
    },
    {
        what: 'a push that goes a hundred-thousandth too far',
        find: '{ mode, faceIds: [faceId], distance }',
        replace: '{ mode, faceIds: [faceId], distance: distance * 1.00001 }',
        model: 'row-of-five',
        worse: [/^volume in m³: 9\.061/, /^bounds in m: /],
    },
    {
        what: 'a save that leaves the paint out',
        find: 'colors: [...p.colors]',
        replace: 'colors: []',
        model: 'studio',
        worse: [/^paint: \{"of":"Roof","color":"#a8482e","faces":2,.* now nothing else$/],
        saved: true,
    },
    {
        what: 'a save that gives each painted face the color of the next one',
        find: 'colors: [...p.colors]',
        replace: 'colors: [...p.colors].map(([face], i, all) => [face, all[(i + 1) % all.length][1]])',
        model: 'painted-plan-with-loose-lines',
        worse: [/^paint: \{"of":"Model","color":"#\w+","faces":1,.* and 1 more in the record, now .* and 1 more$/],
        saved: true,
    },
    {
        what: 'a row whose copies stand on each other, between the first and the last',
        find: 'matrixAt(k).multiply(b.matrix)',
        replace: 'matrixAt(k < count ? 1 : k).multiply(b.matrix)',
        model: 'row-of-five',
        worse: [/^places in m: \["Group",3\.65.* now \["Group",1\.82/],
    },
    {
        what: 'an opened copy that stands where its group was drawn',
        find: 'fromArray(i.matrix)',
        replace: 'identity()',
        model: 'turned-mirrored-and-stretched',
        worse: [/^bounds in m: /],
        saved: true,
    },
];
const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const escaped = (/** @type {string} */ text) => text.replace(/[^\w\s]/g, '\\$&');
/** The text of app.js with one of the defects above. It is found by its words, however the lines are broken. */
function broken({ find, replace }) {
    const place = new RegExp(find.split(' ').map(escaped).join('\\s+'));
    assert.equal(app.split(place).length, 2, `app.js must hold this once, so correct it here: ${find}`);
    return { source: app.replace(place, () => replace) };
}
for (const defect of BROKEN)
    test(`the library notices ${defect.what}`, async () => {
        const { model, saved, worse } = defect,
            core = broken(defect);
        const notices = async (text) => {
            const found = compare(records[model], await measure(text, core));
            for (const line of worse)
                assert.ok(
                    found.worse.some((w) => line.test(w)),
                    `${line} is not in:\n${found.worse.join('\n')}`,
                );
        };
        await notices(await drawn(models[model], core));
        if (saved) await notices(library.saved(model));
    });

const RECORD = {
    problems: 1,
    undrawn: 1,
    open: 1,
    solids: 2,
    groups: 1,
    copies: 3,
    faces: 17,
    edges: 36,
    corners: 24,
    volume: 10,
    bounds: [
        [0, 0, 0],
        [5, 4, 3],
    ],
    places: [
        ['Model', 0, 0, 0, 2, 4, 3],
        ['Wall', 1, 0, 0, 5, 4, 3],
        ['Wall', 0, 0, 0, 4, 4, 3],
    ],
    paint: [
        { of: 'Wall', color: '#aaaaaa', faces: 2, area: 6, middle: [1, 2, 3] },
        { of: 'Wall', color: '#bbbbbb', faces: 1, area: 6, middle: [4, 2, 3] },
    ],
};
const { paint, places } = RECORD;
const against = (changes) => compare(RECORD, { ...RECORD, ...changes });

test('a record gets worse by each of its numbers', () => {
    for (const changes of [
        { problems: 2 },
        { undrawn: 2 },
        { open: 2 },
        { open: 2, solids: 1 }, // a solid that came open
        { open: 0 }, // a loose face that is gone is no improvement
        { solids: 1 },
        { solids: 3 },
        { groups: 2 },
        { copies: 2 },
        { faces: 16 },
        { edges: 37 },
        { corners: 25 },
        { volume: 10 + 2e-8 },
        { volume: 0 },
        { volume: NaN },
        { volume: undefined },
        {
            bounds: [
                [0, 0, 0],
                [5, 4, 3 + 2e-7],
            ],
        },
        { places: [places[0], places[1], ['Wall', 2e-7, 0, 0, 4, 4, 3]] },
        { places: [places[0], places[1], places[1]] },
        { places: [places[0], places[1], ['Roof', ...places[2].slice(1)]] },
        { places: [places[0], places[1], ['Wall', NaN, 0, 0, 4, 4, 3]] },
        { paint: [] },
        { paint: [{ ...paint[0], faces: 3 }, paint[1]] },
        { paint: [{ ...paint[0], area: 7 }, paint[1]] },
        { paint: [{ ...paint[0], area: NaN }, paint[1]] },
        { paint: paint.map((p, i) => ({ ...p, middle: paint[1 - i].middle })) }, // each on the faces of the other
    ]) {
        const { worse, better } = against(changes);
        assert.deepEqual([worse.length, better], [1, []], JSON.stringify(changes));
    }
    const { volume: _, ...silent } = RECORD;
    assert.equal(compare(/** @type {any} */ (silent), RECORD).worse.length, 1, 'a record without its volume');
    // and an improvement beside it does not outweigh that
    assert.equal(against({ problems: 0, volume: 9 }).worse.length, 1);
});

test('a record gets better by fewer defects, and then its counts may change', () => {
    for (const [changes, lines] of /** @type {[object, number][]} */ ([
        [{ problems: 0 }, 1],
        [{ undrawn: 0, edges: 35 }, 2],
        [{ open: 0, solids: 3, volume: 12, faces: 18 }, 2], // an open shape holds no volume, until it is closed
    ])) {
        const { worse, better } = against(changes);
        assert.deepEqual([worse, better.length], [[], lines], JSON.stringify(changes));
    }
    // it closed, and something else lost volume
    assert.equal(against({ open: 0, solids: 3, volume: 9 }).worse.length, 1);
});

test('the last digits of a volume and of a place do not count, nor does the order of the copies and colors', () => {
    const changes = {
        volume: 10 + 5e-9,
        bounds: [
            [0, 0, -5e-8],
            [5, 4, 3],
        ],
        places: [places[2], ['Model', 0, 0, 5e-8, 2, 4, 3], places[1]],
        paint: paint.toReversed(),
    };
    assert.deepEqual(against(changes), { worse: [], better: [] });
});

test('the update keeps what is better, and refuses what is worse unless its model is named', async () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-models-')),
        wanted = Object.fromEntries(['open-tray', 'rectangle-at-a-corner'].map((name) => [name, models[name]])),
        file = (name) => path.join(folder, `${name}.json`),
        read = (name) => JSON.parse(fs.readFileSync(file(name), 'utf8'));
    const run = (options = {}) => update({ folder, wanted, ...options });
    try {
        assert.deepEqual(await run(), { lines: ['open-tray: new', 'rectangle-at-a-corner: new'], refused: [] });
        for (const name of Object.keys(wanted)) assert.deepEqual(read('records')[name], records[name]);

        // the record of a time when the kernel named a problem, and when the box held more
        const older = read('records'),
            tray = { ...older['open-tray'], problems: 1 },
            corner = { ...older['rectangle-at-a-corner'], volume: 3 };
        fs.writeFileSync(file('records'), JSON.stringify({ 'open-tray': tray, 'rectangle-at-a-corner': corner }));
        const before = fs.readFileSync(file('rectangle-at-a-corner'), 'utf8');
        const { lines, refused } = await run();
        assert.match(lines[0], /^open-tray: better\n {4}problems that the kernel names: 1 in the record, now 0$/);
        assert.match(
            lines[1],
            /^rectangle-at-a-corner: worse, or only different, so NOT STORED\n {4}volume in m³: 3 in/,
        );
        assert.deepEqual(refused, ['rectangle-at-a-corner']);
        assert.deepEqual(read('records'), { ...older, 'rectangle-at-a-corner': corner });
        assert.equal(fs.readFileSync(file('rectangle-at-a-corner'), 'utf8'), before);

        // a record is not forgotten with its document
        fs.rmSync(file('rectangle-at-a-corner'));
        assert.deepEqual((await run()).refused, ['rectangle-at-a-corner']);
        assert.ok(!fs.existsSync(file('rectangle-at-a-corner')));
        // naming another model does not help, and a name that is no model is an error
        assert.deepEqual((await run({ accept: 'open-tray' })).refused, ['rectangle-at-a-corner']);
        await assert.rejects(run({ accept: 'tray' }), /There is no model tray/);
        assert.deepEqual((await run({ accept: 'rectangle-at-a-corner' })).refused, []);
        assert.deepEqual(read('records'), older);
        assert.deepEqual((await run()).lines, ['open-tray: as recorded', 'rectangle-at-a-corner: as recorded']);
    } finally {
        fs.rmSync(folder, { recursive: true, force: true });
    }
});
