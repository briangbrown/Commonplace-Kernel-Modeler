// Random edits: whatever the order, the model stays valid, a refused edit changes nothing, and undo gives back every
// state (D005). tests/random/ makes the sequences from seeds and plays them.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { DEFECTS } from './defects/defects.mjs';
import { generate } from './random/generate.mjs';
import { difference, differenceAfterUndo, play } from './random/play.mjs';

const ROOT = path.join(import.meta.dirname, '..'),
    COMMAND = 'tests/random/run.mjs',
    STORED = 'tests/sequences';
// Twenty short ones that together make every kind of edit, and notice each fault in BROKEN, as the last three alone do. The
// first notices a rollback that does not happen.
const SEEDS = [5, 51, 53, 59, 75, 87, 94, 105, 118, 135, 140, 146, 157, 161, 165, 172, 176, 9, 40, 57];

const played = new Map();
async function playSeed(seed) {
    if (!played.has(seed)) played.set(seed, await play(generate(seed)));
    return played.get(seed);
}

for (const seed of SEEDS)
    test(`random edits of seed ${seed}`, async () => {
        const { failure } = await playSeed(seed);
        if (failure) assert.fail(`${failure.describe(`seed ${seed}`)}\nTo shorten it: node ${COMMAND} ${seed}`);
    });

// A failure of random edits is kept for good. `known` names what will repair it: until then it has to fail the same way.
for (const name of fs.readdirSync(path.join(ROOT, STORED)).sort())
    test(`the stored sequence ${name}`, async () => {
        const { steps, failure: was, known } = JSON.parse(fs.readFileSync(path.join(ROOT, STORED, name), 'utf8'));
        const { failure } = await play(steps);
        const again = `\nTo play it: node ${COMMAND} ${STORED}/${name}`;
        if (!known && failure) assert.fail(failure.describe(name) + again);
        if (known)
            assert.deepEqual(
                { check: failure?.check, kind: failure?.kind },
                { check: was.check, kind: was.kind },
                `${name} no longer fails as it did. If ${known} repaired it, remove "known" from the file.${again}`,
            );
    });

test('a comparison after undo leaves out a lost hanging line, and nothing beside it', () => {
    const [a, b, c, d, tip] = [0, 1, 2, 3, 4].map((x) => [x, 0, x % 3]);
    const part = (hole, wires, volume = 1.5012353201039998) => {
        const edges = Object.entries({ hanging: [b, tip], other: [a, b] });
        return {
            volume,
            faces: [JSON.stringify({ normal: [0, 1, 0], outline: [a, b, c], holes: [hole], color: null })],
            edges: edges.map(([name, [start, end]]) => JSON.stringify({ start, end, wire: wires.includes(name) })),
        };
    };
    const state = (root) => ({ root, placed: [root] });
    const whole = [a, b, tip, b, c, d],
        was = state(part(whole, [], 1.5012353201040003));
    assert.equal(differenceAfterUndo(was, state(part([b, c, d, a], ['hanging']))), '');
    const defects = {
        'another edge became a wire': part([b, c, d, a], ['hanging', 'other']),
        'the volume changed': part([b, c, d, a], ['hanging'], 1.5012354),
        'the opening changed': part([b, c, a], ['hanging']),
        'the line is still there, and became a wire': part(whole, ['hanging'], was.root.volume),
        'the outline begins elsewhere, and no line was lost': part([b, tip, b, c, d, a], [], was.root.volume),
    };
    for (const [name, root] of Object.entries(defects))
        assert.notEqual(differenceAfterUndo(was, state(root)), '', name);

    assert.equal(difference({ z: -0 }, { z: 0 }), '');
    assert.equal(difference({ z: 0 }, { z: 1e-15 }), 'the model, z was 0 and is 1e-15');
});

test('a sequence is plain data and belongs to its seed', () => {
    assert.deepEqual(generate(SEEDS[0]), JSON.parse(JSON.stringify(generate(SEEDS[0]))));
    assert.notDeepEqual(generate(SEEDS[0]), generate(SEEDS[1]));
});

test('the stored seeds make every kind of edit, and most of their edits are possible', async () => {
    const runs = [];
    for (const seed of SEEDS) runs.push(await playSeed(seed));
    const steps = runs.flatMap((r, i) => {
        const planned = generate(SEEDS[i]);
        return r.done.map((s, n) => ({ ...s, kind: planned[n].kind ?? s.do }));
    });
    const made = steps.filter((s) => s.ok);
    assert.ok(made.length > 0.8 * steps.length, `${made.length} of ${steps.length} steps were made`);
    const kinds =
        'arc circle closeChainAsGroup correct erase explode followMe inset intersect line makeGroup makeUnique';
    const more = 'move paint push rectangle redo rename reopen scale subtract turn undo unite';
    assert.deepEqual([...new Set(made.map((s) => s.kind))].sort(), `${kinds} ${more}`.split(' '));
    // the one refusal that first takes back an older step, and has to bring it again
    assert.ok(
        steps.some((s) => s.do === 'correct' && !s.ok && !s.gone),
        'no correction of a push is refused',
    );

    const reached = runs.filter(({ core }) => {
        const { definitions, instances } = core.read();
        const openings = definitions.some((d) => core.faces(d.id).some((f) => f.holes.length));
        return openings && instances.length && definitions.some((d) => d.closed.includes(true));
    });
    assert.ok(
        reached.length > 0.8 * runs.length,
        `${reached.length} of ${runs.length} end with solids, openings and groups`,
    );
});

// What the random edits have to notice in a copy of app.js: what stands there, what the copy has, and the check that fails.
const BROKEN = {
    'the undo list keeps only five steps': ['UNDO_CAP = 48', 'UNDO_CAP = 5', 'history'],
    'a refused correction loses the push it was for': [
        'if (replaced && (await replaced.restore(!tx.ran))) history.undo.push(replaced);',
        'if (replaced) await replaced.restore(!tx.ran);',
        'refusal',
    ],
    'undo puts a removed group at the end of the list': [
        'doc.insts.splice(Math.min(at, doc.insts.length), 0, inst);',
        'doc.insts.push(inst);',
        'undo',
    ],
    'Delete takes a face along with a shape that was drawn on it': [
        'stays = new Set(merged.flatMap((plane) => [...plane.faces, ...(taken.has(plane) ? plane.bounds : [])]));',
        'stays = new Set();',
        'leftover',
    ],
    'undo keeps the colors that an edit carried to new faces': [
        '                part.colors = before;\n            },\n        );\n    }\n    setColors(',
        '            },\n        );\n    }\n    setColors(',
        'undo',
    ],
};
for (const [name, [find, replace, check]] of Object.entries(BROKEN))
    test(`the stored seeds notice when ${name}`, async () => {
        const app = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');
        assert.equal(app.split(find).length, 2, `app.js should have "${find}" once: correct it here`);
        const source = app.replace(find, () => replace);
        // the last seeds were chosen for these
        for (const seed of [...SEEDS].reverse()) {
            const { failure } = await play(generate(seed), { source });
            if (failure) return assert.equal(failure.check, check, failure.describe(`seed ${seed}`));
        }
        assert.fail('no stored seed fails');
    });

test('a rollback that does not happen is found, shortened and reported with its seed', async (t) => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'random-'));
    t.after(() => fs.rmSync(folder, { recursive: true }));
    // the same defect that the browser tests have to notice
    const { file, find, replace } = DEFECTS.find((d) => d.id === 'refusal-keeps-earlier-steps'),
        app = path.join(folder, 'app.js'),
        source = fs.readFileSync(path.join(ROOT, file), 'utf8').replace(find, () => replace);
    fs.writeFileSync(app, source);
    let seed = null;
    // the adapter sees it too, after some other edits, when a step names a definition that should not be there
    for (const s of SEEDS)
        if (seed === null && (await play(generate(s), { source })).failure?.check === 'refusal') seed = s;
    assert.ok(seed !== null, 'none of the stored seeds finds it');

    const { GITHUB_OUTPUT, NODE_TEST_CONTEXT, ...env } = process.env;
    const command = (...args) => spawnSync(process.execPath, [COMMAND, ...args], { cwd: ROOT, env, encoding: 'utf8' });
    const { status, stdout, stderr } = command(String(seed), '--app', app, '--out', folder);
    assert.equal(status, 1, stdout + stderr);
    assert.match(stdout, new RegExp(`seed ${seed} fails at step \\d+, .*, in the check "refusal"`));
    assert.match(stdout, new RegExp(`node ${COMMAND} ${seed} `));

    const [name] = fs.readdirSync(folder).filter((f) => f.endsWith('.json'));
    const stored = JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8'));
    assert.equal(stored.seed, seed);
    assert.match(stored.commit, /^[0-9a-f]{40}$|^unknown$/);
    assert.ok(stored.steps.length <= 6, `${stored.steps.length} steps are left`);
    // each step that is left is needed, and only the broken copy fails
    for (const i of stored.steps.keys()) {
        const { failure } = await play(stored.steps.toSpliced(i, 1), { source });
        assert.notEqual(failure?.check, 'refusal', `without step ${i + 1} it still fails`);
    }
    assert.equal(command(path.join(folder, name), '--app', app).status, 1);
    assert.equal((await play(stored.steps)).failure, null);
});
