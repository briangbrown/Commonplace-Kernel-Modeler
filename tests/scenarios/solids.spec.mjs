// Walls, openings, roofs and other solids, drawn from nothing.
import { expect, test } from './app.mjs';

test('walls from an offset ring, then a window and a door', async ({ app }) => {
    await app.open();
    await app.press('r');
    await app.click([0, 0, 0]);
    expect(await app.snap(), 'first corner snaps to the origin').toBe('Origin');
    await app.hover([6, 4, 0]);
    await app.type(`20',14'`);
    await app.view('fit');
    expect(await app.model(), `rectangle 20' × 14' drawn`).toMatchObject({ faces: 1, edges: 4 });
    await app.press('f');
    await app.click([2, 7, 0]);
    await app.hover([3, 7, 0]);
    await app.type('6"');
    expect(await app.model(), 'offset 6" inward leaves one ring and the inner face').toMatchObject({
        faces: 2,
        edges: 8,
    });
    await app.press('p');
    await app.click([0.25, 7, 0]);
    await app.nudge(0, -60);
    await app.type(`9'`);
    await app.view('fit');
    let m = await app.model();
    expect(m.volume, `ring pushed up 9': 297.00 ft³`).toBeCloseTo(297, 2);
    expect(m, 'walls are closed, no validate problems').toMatchObject({ solids: 1, open: 0 });
    expect(
        m.groups.map((g) => [g.name, g.faces]),
        'the floor went to its own group and the user is told',
    ).toEqual([['Floor', 1]]);
    expect(await app.status(), 'the floor went to its own group and the user is told').toMatch(/own group/);

    await app.press('r');
    await app.click([4, 0, 3]);
    expect(await app.snap(), 'window corner lands on the wall face').toBe('On Face');
    await app.hover([6, 0, 5]);
    await app.type(`4',4'`);
    await app.press('p');
    await app.click([6, 0, 5]);
    await app.hover([6, 2, 5]);
    await app.type('6"');
    m = await app.model();
    expect(m.volume, `4' × 4' window cut through: 289.00 ft³`).toBeCloseTo(289, 2);
    expect(m, 'still closed, no problems').toMatchObject({ solids: 1, open: 0 });

    await app.press('r');
    await app.click([12, 0, 0]);
    await app.hover([13, 0, 3]);
    await app.type(`3',7'`);
    await app.press('p');
    await app.click([13.5, 0, 3]);
    await app.hover([13.5, 2, 3]);
    await app.type('6"');
    m = await app.model();
    expect(m.volume, `3' × 7' door cut from the ground: 278.50 ft³`).toBeCloseTo(278.5, 2);
    expect(m, 'still closed, no problems').toMatchObject({ solids: 1, open: 0 });
});

test('box, ridge moved up, circle pushed through', async ({ app }) => {
    await app.open();
    await app.press('r');
    await app.click([0, 0, 0]);
    await app.hover([6, 4, 0]);
    await app.type(`20',14'`);
    await app.view('fit');
    await app.press('p');
    await app.click([10, 7, 0]);
    await app.nudge(0, -70);
    await app.type(`8'`);
    await app.view('fit');
    expect((await app.model()).volume, `box 20' × 14' × 8': 2240.00 ft³`).toBeCloseTo(2240, 2);
    await app.press('l');
    await app.click([0, 7, 8]);
    expect(await app.snap(), 'ridge starts on a midpoint').toBe('Midpoint');
    await app.click([20, 7, 8]);
    expect((await app.model()).faces, 'ridge line splits the top; the chain ended').toBe(7);
    await app.hover([10, 3, 8]);
    await app.type(`1'`);
    expect(await app.status(), 'ridge line splits the top; the chain ended').toMatch(/not a value this tool can use/);
    await app.press('m');
    await app.click([10, 7, 8]);
    await app.press('ArrowUp');
    await app.nudge(0, -80);
    await app.type(`5'`);
    await app.view('fit');
    let m = await app.model();
    expect(m.volume, `ridge moved up 5': 2940.00 ft³`).toBeCloseTo(2940, 2);
    expect(m, 'closed, no problems').toMatchObject({ solids: 1, open: 0 });
    await app.press('c');
    await app.click([10, 0, 4]);
    await app.hover([11, 0, 4]);
    await app.type(`1'6"`);
    await app.press('p');
    await app.click([10, 0, 4]);
    await app.hover([10, 3, 4]);
    await app.type(`14'`);
    m = await app.model();
    expect(m.volume, `circle r 1'-6" pushed through 14': 2841.04 ft³`).toBeCloseTo(2841.04, 2);
    expect(m, 'closed, no problems').toMatchObject({ solids: 1, open: 0 });
});

// Limitation: shape-at-a-corner-becomes-a-group
test('rectangle touching a box at one corner', async ({ app }) => {
    await app.open();
    await app.box(4, 4, 4);
    const before = await app.model();
    await app.press('r');
    await app.click([4.03, 4.03, 0]); // from the ground beside it, because the face under the pointer gives the plane
    expect(await app.snap(), 'starts on the box corner').toBe('Endpoint');
    await app.hover([6, 6, 0]);
    await app.type(`4',4'`);
    const { groups, ...after } = await app.model(),
        [{ q }] = (await app.parts()).slice(1);
    expect(groups, 'the face is in its own group').toHaveLength(1);
    expect(groups[0], 'the face is in its own group').toMatchObject({ faces: 1 });
    expect(q.face(q.faceIds()[0]).area / 0.3048 ** 2, 'the face is in its own group').toBeCloseTo(16, 2);
    expect({ ...after, groups: [] }, 'the box is untouched and no stray outline is left').toEqual(before);
    expect(await app.status(), 'the user is told').toMatch(/corner/);
    // usable: enter the group and pull the face up 2'
    await app.press('Space');
    await app.click([6, 6, 0], { count: 2 });
    expect((await app.session()).editing, 'double-click enters the group').toBe(groups[0].id);
    await app.press('p');
    await app.click([6, 6, 0]);
    await app.nudge(0, -60);
    await app.type(`2'`);
    const [g] = (await app.model()).groups;
    expect(g.volume, 'the face pushes into a closed 32.00 ft³ solid').toBeCloseTo(32, 2);
    expect(g, 'the face pushes into a closed 32.00 ft³ solid').toMatchObject({ solids: 1, open: 0 });
    await app.press('Escape', 'Escape', 'Escape');
    expect((await app.session()).editing, 'Escape leaves the group').toBe(null);
});

/** A square of 10' that a line divides. */
async function dividedSquare(app) {
    await app.rectangle(10, 10);
    await app.lines([
        [
            [5, 0, 0],
            [5, 10, 0],
        ],
    ]);
}
/** Push its left half up by 3', and answer what the status line says. */
async function pushHalf(app) {
    await app.press('p');
    await app.click([2.5, 5, 0]);
    await app.nudge(0, -60);
    await app.type(`3'`);
    return (await app.session()).status;
}

test('two halves of a divided square, pulled to one height, are one plain box, and no group is made on the way', async ({
    app,
}) => {
    await app.open();
    await dividedSquare(app);
    const rows = async () => {
        const [names, values] = await Promise.all(
            ['dt', 'dd'].map((cell) => app.page.locator(`#info ${cell}`).allTextContents()),
        );
        return Object.fromEntries(names.map((name, i) => [name, values[i]]));
    };
    expect(await pushHalf(app)).toEqual({ text: '', error: false });
    await expect.poll(rows, 'the box, with the other half on it').toMatchObject({
        Faces: '7',
        Solids: '1',
        Volume: '150.00 ft³',
        Groups: '0',
    });
    await app.click([8, 3, 0]);
    await app.nudge(0, -60);
    await app.type(`2'`);
    await expect.poll(rows).toMatchObject({ Solids: '1', Volume: '250.00 ft³' });
    await app.type(`3'`); // corrects it
    await expect.poll(rows).toMatchObject({ Faces: '6', Edges: '12', Solids: '1', Volume: '300.00 ft³', Groups: '0' });
    await app.press('Control+z', 'Control+z');
    expect(await app.model(), 'each pull is one step').toMatchObject({ faces: 2, groups: [] });
});

test('while a part between a raised one and a flat one is pulled level with the first, the view shows one box, as the pull leaves it', async ({
    app,
}) => {
    await app.open();
    await app.rectangle(15, 10);
    for (const x of [5, 10])
        await app.lines([
            [
                [x, 0, 0],
                [x, 10, 0],
            ],
        ]);
    await pushHalf(app); // the first of three parts
    /** How far the darkest pixel of each place is from its lightest: a line makes that large. */
    const contrasts = () =>
        app.colors(
            // on the line between the tops, and on the one between the front sides
            [
                [5, 2, 3],
                [5, 7, 3],
                [5, 0, 1.5],
            ],
            {
                reach: 5,
                pick: (pixels) => {
                    const light = pixels.map(([r, g, b]) => r + g + b);
                    return Math.max(...light) - Math.min(...light);
                },
            },
        );
    const isPlain = (found) => found.map((contrast) => contrast < 40);
    await app.press('Space', 'Escape');
    expect(isPlain(await contrasts()), 'the edges of the part that is up').toEqual([false, false, false]);
    await app.press('p');
    await app.click([8, 3, 0]);
    await app.hover([2.5, 4, 3]);
    expect(await app.snap()).toBe('Flush with Face');
    expect(isPlain(await contrasts()), 'the preview').toEqual([true, true, true]);
    await app.click([2.5, 4, 3]);
    await app.press('Space', 'Escape');
    expect(await app.model()).toMatchObject({ faces: 7, solids: 1, groups: [] });
    expect(isPlain(await contrasts()), 'what the pull made').toEqual([true, true, true]);
});

test('a pull beside a flat face of a shape with a wall gives a solid, and the wall stays', async ({ app }) => {
    await app.open();
    await dividedSquare(app);
    await app.lines([
        [
            [10, 10, 0],
            [10, 10, 5],
            [10, 0, 5],
            [10, 0, 0],
        ],
    ]);
    expect(await pushHalf(app)).toEqual({ text: '', error: false });
    const m = await app.model();
    expect(m).toMatchObject({ faces: 8, solids: 1, open: 0, groups: [] });
    expect(m.volume).toBeCloseTo(150, 2);
});
