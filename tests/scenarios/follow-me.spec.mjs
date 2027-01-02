// Follow Me around corners, and what it refuses.
import { expect, FT, test } from './app.mjs';

test('Follow Me all the way around a roof edge', async ({ app }) => {
    await app.open();
    await app.rectangle(12, 8);
    // the 1' × 1' profile, drawn with the Line tool against the outside of the front edge
    await app.press('l');
    await app.click([6, 0, 0]);
    expect(await app.snap(), 'profile starts at the edge midpoint').toBe('Midpoint');
    await app.press('ArrowUp');
    await app.hover([6, 0, 1.5]);
    await app.type(`1'`);
    await app.press('ArrowLeft');
    await app.hover([6, -1.5, 1]);
    await app.type(`1'`);
    await app.press('ArrowUp');
    await app.hover([6, -1, 0.2]);
    await app.type(`1'`);
    await app.press('ArrowDown');
    await app.click([6, 0, 0]);
    expect((await app.model()).faces, 'profile face formed against the edge').toBe(2);
    await app.press('Space');
    await app.click([3, 4, 0]);
    await app.press('w');
    await app.click([6, -0.5, 0.5]);
    const m = await app.model();
    expect(m.groups, 'no group is made').toEqual([]);
    expect(m.volume, '44.00 ft³').toBeCloseTo(44, 2);
    expect(m, 'one closed solid, and the roof').toMatchObject({ solids: 1, open: 1 });
    expect(
        m.box.map((v) => +v.toFixed(6)),
        'it sits where the profile was drawn: x −1…13, y −1…9, z 0…1',
    ).toEqual([-1, -1, 0, 13, 9, 1]);
    const [{ q }] = await app.parts(),
        solid = q.bodies().find((b) => b.closed).faceIds,
        where = (points) =>
            points
                .map((p) =>
                    q.classifyPointInBody(
                        p.map((c) => c * FT),
                        solid,
                    ),
                )
                .join();
    expect(
        where([
            [6, 4, 0.5],
            [1, 1, 0.5],
            [11, 7, 0.5],
            [0.2, 4, 0.5],
            [6, 0.2, 0.5],
        ]),
        'entirely outside the roof',
    ).toBe('out,out,out,out,out');
    expect(
        where([
            [6, -0.5, 0.5],
            [12.5, 4, 0.5],
            [-0.5, 4, 0.5],
            [6, 8.5, 0.5],
            [12.5, 8.5, 0.5],
        ]),
        'entirely outside the roof',
    ).toBe('in,in,in,in,in');
    expect(m.faces, 'the roof face is still there').toBe(solid.length + 1);
    await app.press('g');
    expect((await app.model()).groups, 'the solid is selected, so G makes a group of it').toMatchObject([
        { solids: 1, faces: solid.length },
    ]);
});

test('a curved path gets a clear message', async ({ app }) => {
    await app.open();
    await app.halfCylinder(2, 3);
    await app.click([2, 2, 3]);
    await app.press('w');
    await app.click([2, 0, 1.5]);
    expect(await app.status()).toMatch(/straight edges only/);
    expect(await app.model()).toMatchObject({ solids: 1, groups: [] });
    await app.press('Escape'); // nothing is selected
    await app.click([2, 0, 1.5]);
    expect(await app.status(), 'the path is still chosen').toMatch(/straight edges only/);
});

test('Follow Me without a path says what to do', async ({ app }) => {
    await app.open();
    await app.press('w');
    expect(await app.status()).toMatch(/Select the path first/);
});

/** Draws a molding with a sloped top, and a path around one corner that starts at `x`, and selects the path. */
async function moldingAndPath(app, x) {
    await app.open();
    await app.lines([
        [
            [0, 0, 0],
            [0, 2, 0],
            [0, 2, 1],
            [0, 0, 3],
            [0, 0, 0],
        ],
        [
            [x, 0, 0],
            [10, 0, 0],
            [10, 6, 0],
        ],
    ]);
    await app.view('fit');
    await app.click([5, 0, 0]);
    await app.click([10, 3, 0], { hold: 'Shift' });
    await app.press('w');
}

test('a molding with a sloped top goes around a corner as it was drawn', async ({ app }) => {
    await moldingAndPath(app, 0);
    await app.click([0, 0.5, 1]);
    const m = await app.model(),
        { undo } = await app.session();
    expect(m).toMatchObject({ solids: 1, groups: [] });
    // 4 ft² along 10' and 6', and 10" nearer to the inside of the corner
    expect(m.volume).toBeCloseTo(4 * (16 - 5 / 3), 2);
    expect(m.box.map((v) => +v.toFixed(6) + 0)).toEqual([0, 0, 0, 10, 6, 3]);
    const [{ q }] = await app.parts(),
        where = (p) => q.classifyPointInBody(p.map((c) => c * FT));
    expect(where([5, 0.2, 2.6]), 'the high side is at the path').toBe('in');
    expect(where([5, 1.8, 1.4]), 'the low side is away from it').toBe('out');
    expect(undo, 'after the two lines').toBe(3);
});

test('a profile that would come out moved is refused, and keeps its place and its path', async ({ app }) => {
    await moldingAndPath(app, 2);
    const before = await app.contents();
    await app.click([0, 0.5, 1]);
    const { status, undo } = await app.session();
    expect(status.text).toMatch(
        /^Follow Me would turn or move this profile, so it made nothing\. Draw the profile at the path/,
    );
    expect([status.error, undo], 'the two lines are the only steps').toEqual([true, 2]);
    expect(await app.contents()).toEqual(before);
    await app.press('Escape'); // nothing is selected
    await app.click([0, 0.7, 1]);
    expect(await app.status(), 'the path is still chosen').toMatch(/^Follow Me would turn or move/);
});
