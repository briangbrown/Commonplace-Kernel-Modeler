// Undo, redo, and edits that are refused.
import { expect, test } from './app.mjs';

test('copy a group, 4x, then undo and redo every step', async ({ app }) => {
    await app.open();
    const state = async () => {
        const m = await app.model();
        return {
            faces: m.faces,
            edges: m.edges,
            vertices: m.vertices,
            groups: m.groups.map((g) => [g.definition, g.faces, g.matrix.map((v) => +v.toFixed(6))]),
        };
    };
    const trail = [await state()],
        steps = [];
    /** Runs one user action, and notes how many undo steps it made and the state it left. */
    const step = async (action) => {
        const { undo } = await app.session();
        await action();
        steps.push((await app.session()).undo - undo);
        trail.push(await state());
    };
    await app.press('r');
    await app.click([0, 0, 0]);
    await app.hover([1, 1, 0]);
    await step(() => app.type(`3',3'`));
    await app.view('fit');
    await app.press('p');
    await app.click([1.5, 1.5, 0]);
    await app.nudge(0, -60);
    await step(() => app.type(`3'`));
    await app.view('fit');
    await app.press('Space');
    await app.click([1.5, 0, 1.5], { count: 3 });
    await step(() => app.press('g'));
    await app.press('m');
    await app.click([0, 0, 0], { hold: 'Control' });
    await app.press('ArrowRight');
    await app.hover([2, 0, 0]);
    await step(() => app.type(`5'`));
    expect((await app.model()).groups, 'Ctrl + Move copies the group').toHaveLength(2);
    await step(() => app.type('4x'));
    const { groups } = await app.model();
    expect(
        [new Set(groups.map((g) => g.definition)).size, groups.map((g) => +g.box[0].toFixed(4))],
        `4x: five in total, one shared definition, 5' apart`,
    ).toEqual([1, [0, 5, 10, 15, 20]]);
    expect(steps, 'five undo steps recorded (rectangle, push, group, copy, 4x)').toEqual([1, 1, 1, 1, 1]);
    for (let i = trail.length - 2; i >= 0; i--) {
        await app.press('Control+z');
        expect(await state(), `undo returns every step in order: step ${i}`).toEqual(trail[i]);
    }
    expect(await app.model(), 'nothing left to undo: empty model').toMatchObject({ faces: 0, groups: [] });
    expect((await app.session()).undo, 'nothing left to undo: empty model').toBe(0);
    for (let i = 1; i < trail.length; i++) {
        await app.press('Control+y');
        expect(await state(), `redo restores them: step ${i}`).toEqual(trail[i]);
    }
    await app.type('/5'); // not valid after undo and redo reset the tool; must not change anything
    expect((await app.model()).groups, 'five groups again').toHaveLength(5);
});

test('New is undoable', async ({ app }) => {
    await app.open('?sample');
    const before = await app.contents();
    await app.command('new');
    expect(await app.model(), 'New empties the model').toMatchObject({ faces: 0, groups: [] });
    await app.press('Control+z');
    expect(await app.contents(), 'undo brings the model back').toEqual(before);
});

test('undo list capped at 48', async ({ app }) => {
    await app.open();
    await app.lines(
        Array.from({ length: 55 }, (_, i) => [
            [i, 0, 0],
            [i, 1, 0],
        ]),
    );
    expect([(await app.session()).undo, (await app.model()).edges]).toEqual([48, 55]);
    let undone = 0;
    for (; undone < 60; undone++) {
        await app.press('Control+z');
        if ((await app.status()) === 'Nothing to undo.') break;
    }
    expect([undone, (await app.model()).edges], '48 undos, then nothing to undo').toEqual([48, 7]);
});

test('direct: a refused edit shows its message and records nothing', async ({ app }) => {
    await app.open();
    await app.box(4, 4, 4);
    const before = await app.contents(),
        { undo } = await app.session();
    const answer = await app.run('push', { face: 'no-such-face', distance: 1 });
    expect(answer).toEqual({ ok: false, error: { message: 'That face is no longer there.' } });
    expect(await app.session()).toMatchObject({ undo, status: { text: 'That face is no longer there.', error: true } });
    expect(await app.contents()).toEqual(before);
});
