// Groups: shared definitions, and one group acting on another.
import { frozen } from '../fixtures/index.mjs';
import { expect, test } from './app.mjs';

test('subtract one group from another', async ({ app }) => {
    await app.open();
    await app.box(4, 4, 8);
    await app.click([2, 0, 4], { count: 3 });
    await app.press('g');
    let m = await app.model();
    expect([m.groups.length, m.faces], 'first box grouped').toEqual([1, 0]);
    // move it to x 6…10, y 2…6 by typed distances along locked axes
    await app.press('m');
    await app.click([0, 0, 0]);
    await app.press('ArrowRight');
    await app.hover([3, 0, 0]);
    await app.type(`6'`);
    await app.view('fit');
    await app.click([6, 0, 0]);
    await app.press('ArrowLeft');
    await app.hover([6, 3, 0]);
    await app.type(`2'`);
    await app.view('fit');
    await app.wheel([4, 4, 0], 500);
    expect((await app.screenOf([0, 0, 0])).onCanvas, 'the wheel zooms out to bring the origin into view').toBe(true);
    await app.press('r');
    await app.click([0, 0, 0]);
    await app.hover([8 / 3, 8 / 3, 0]);
    await app.type(`8',8'`);
    await app.view('fit');
    await app.press('p');
    await app.click([2, 1, 0]); // where the first group does not hide the ground face
    await app.nudge(0, -70);
    await app.type(`5'`);
    await app.view('fit');
    await app.press('Space');
    await app.click([4, 0, 2.5], { count: 3 });
    await app.press('g');
    m = await app.model();
    expect(
        m.groups.map((g) => g.volume.toFixed(2)),
        'two groups: 4×4×8 and 8×8×5',
    ).toEqual(['128.00', '320.00']);
    await app.view('fit');
    await app.click([2, 0, 2.5]); // the 8×8×5 group first: it keeps the result
    await app.click([9, 2, 7], { hold: 'Shift' }); // then the 4×4×8 group
    const volumes = new Map(m.groups.map((g) => [g.id, g.volume.toFixed(0)]));
    expect(
        (await app.session()).selection.instances.map((id) => volumes.get(id)),
        'both selected, large one first',
    ).toEqual(['320', '128']);
    await app.command('g-subtract');
    m = await app.model();
    expect(m.groups, 'subtract leaves one group of 280.00 ft³').toHaveLength(1);
    expect(m.groups[0].volume, 'subtract leaves one group of 280.00 ft³').toBeCloseTo(280, 2);
    expect(m.groups[0], 'closed, no problems').toMatchObject({ solids: 1, open: 0 });
});

test('the button Make group groups what is selected, as the key G does', async ({ app, page }) => {
    await app.open();
    await app.box(6, 4, 3);
    await app.press('Control+a');
    await page.click('[data-tool="group"]');
    await app.drawn();
    const { groups, faces } = await app.model();
    expect([groups.length, groups[0]?.volume.toFixed(2), faces]).toEqual([1, '72.00', 0]);
});

test('Paint colors a whole group, and the Eraser takes it whole', async ({ app }) => {
    await app.open();
    await app.box(6, 4, 3);
    await app.press('Control+a', 'g', 'Escape', 'b');
    await app.click([3, 2, 3]);
    const [, { colors }] = await app.parts();
    expect([...colors.values()], 'its six faces').toEqual(Array(6).fill('#c96f4a'));
    await app.press('e');
    await app.click([3, 2, 3]);
    expect((await app.model()).groups).toEqual([]);
});

test('with nothing selected, Move takes the group under the pointer', async ({ app }) => {
    await app.open();
    await app.box(6, 4, 3);
    await app.press('Control+a', 'g', 'Escape', 'm');
    await app.click([6, 0, 3]);
    await app.click([6, 4, 3]);
    const { groups } = await app.model();
    expect(groups.map((g) => g.box.map((c) => +c.toFixed(3)))).toEqual([[0, 4, 0, 6, 8, 3]]);
});

test('an action refused at its second step is taken back whole', async ({ app }) => {
    await app.open('?sample');
    // Intersect first gives a shared post its own definition, then finds no overlap with the roof
    await app.click([4.5, -4.75, 3]);
    await app.click([8, 6, 11], { hold: 'Shift' });
    const names = new Map((await app.model()).groups.map((g) => [g.id, g.name]));
    expect((await app.session()).selection.instances.map((id) => names.get(id))).toEqual(['Post', 'Roof']);
    const before = await app.contents(),
        { undo } = await app.session();
    await app.command('g-intersect');
    const after = await app.session();
    expect(after.status.error, await app.status()).toBe(true);
    expect(after.undo).toBe(undo);
    expect(await app.contents()).toEqual(before);
});

test('posts that share a definition: edit one, make one unique, unite one', async ({ app }) => {
    await app.open('?sample');
    const posts = async () => (await app.model()).groups.filter((g) => /^Post/.test(g.name));
    // the porch roof hides the tops of the posts
    await app.click([8, -2.75, 7.9]);
    await app.press('Delete');
    await app.click([4.5, -4.667, 4], { count: 2 });
    await app.press('p');
    await app.click([4.5, -4.5, 7.5]);
    await app.hover([4.5, -4.5, 8]);
    await app.type(`1'`);
    await app.press('Escape');
    expect((await app.session()).editing).toBe(null);
    let all = await posts();
    expect(
        all.map((p) => p.volume.toFixed(6)),
        'editing one post edits every copy',
    ).toEqual(Array(4).fill((8 / 9).toFixed(6)));
    const shared = all[0].definition;
    await app.press('Escape', 'Space');
    await app.click([11.5, -0.667, 4]);
    await app.command('g-unique');
    all = await posts();
    expect(
        all.map((p) => p.definition === shared),
        'make unique separates one copy',
    ).toEqual([true, true, true, false]);
    await app.click([8, -5, 0.25]);
    await app.click([4.5, -4.667, 4], { hold: 'Shift' });
    await app.command('g-union');
    const deck = (await app.model()).groups.find((g) => g.name === 'Porch deck');
    all = await posts();
    const wording = 'union of deck and a post: one group, 20.89 ft³; the other posts keep their definition';
    expect(deck.volume, wording).toBeCloseTo(20 + 8 / 9, 2);
    expect(deck, wording).toMatchObject({ solids: 1, open: 0 });
    expect(
        all.map((p) => p.definition === shared),
        wording,
    ).toEqual([true, true, false]);
});

test('explode unites a solid group into the model', async ({ app }) => {
    await app.open('?sample');
    const before = await app.model();
    await app.click([8, -2.75, 7.9]);
    await app.command('g-explode');
    const after = await app.model();
    expect(after.volume - before.volume).toBeCloseTo(9 * 5.5 * 0.4, 2);
    expect(after).toMatchObject({ solids: 1, open: 0 });
    expect(after.groups.map((g) => g.name)).toEqual(before.groups.map((g) => g.name).filter((n) => n !== 'Porch roof'));
});

test('a box that stands on the floor at a wall is exploded, joins both, and a line from it divides the floor', async ({
    app,
}) => {
    await app.open();
    await app.box(4, 3, 2);
    await app.click([2, 1.5, 2], { count: 3 });
    await app.press('g');
    await app.wheel([2, 1, 0], 900);
    await app.wheel([2, 1, 0], 900);
    await app.press('r');
    await app.click([-1, -4, 0]);
    await app.hover([6, 5, 0]);
    await app.type(`12',12'`);
    await app.view('fit');
    await app.press('f');
    await app.click([8, -2, 0]);
    await app.hover([7, -2, 0]);
    await app.type(`1'`);
    await app.press('p');
    await app.click([10.5, -1, 0]);
    await app.nudge(0, -40);
    await app.type(`1'`);
    const walls = await app.model();
    expect(walls.volume, `walls 1' thick and 1' high around the floor`).toBeCloseTo(44, 2);
    await app.press('Space');
    await app.click([2, 1.5, 2]);
    await app.command('g-explode');
    let m = await app.model();
    expect(await app.status()).not.toMatch(/nothing was changed/);
    expect(m.volume, 'the walls and the box').toBeCloseTo(68, 2);
    expect(m, 'one solid, without a group').toMatchObject({ solids: 1, open: 0, groups: [] });

    const { faces } = m;
    await app.press('l');
    await app.click([4, 1.5, 0]); // the middle of a side of the box, where the floor has no corner of its own
    await app.hover([7, 1.5, 0]);
    await app.type(`6'`);
    m = await app.model();
    expect(m.faces, 'the line to the other wall makes two faces of the floor').toBe(faces + 1);
    await app.press('p');
    await app.click([7, -1, 0]);
    await app.nudge(0, -20);
    await app.type('6"');
    m = await app.model();
    expect(m.volume, 'one of them is pulled up 6"').toBeCloseTo(68 + 19.5, 2);
    expect(m).toMatchObject({ solids: 1, open: 0 });
});

test('a closed group from a file of release 0.1.0 is a solid, although that release left a point in it that nobody sees', async ({
    app,
}) => {
    await app.open();
    await app.openFile(frozen.find((f) => f.name === 'unseen-points.json').path);
    await app.view('fit');
    expect(await app.info()).toBe('Model|Faces0Edges0Solids0Groups2');
    await app.click([12, 3, 1.5]);
    expect(await app.info()).toMatch(/Size4' × 2' × 1' 6"Volume12\.00 ft³/);
    await app.command('g-explode');
    expect(await app.model()).toMatchObject({ solids: 1, open: 0 });
});

/** Groups everything, and stretches the group with the grip at a point of its side to `factor` times its size. */
async function stretch(app, grip, towards, factor) {
    await app.press('Space', 'Control+a', 'g', 's');
    await app.click(grip);
    await app.hover(towards);
    await app.type(String(factor));
    await app.press('Space');
    await app.view('fit');
}

test('inside a stretched group the panel gives no sizes and says why, and a circle is refused', async ({ app }) => {
    await app.open();
    await app.box(4, 4, 4);
    await stretch(app, [2, 2, 4], [2, 2, 5], 2);
    expect((await app.model()).groups[0].box).toEqual([0, 0, 0, 4, 4, 8].map((v) => expect.closeTo(v, 6)));
    expect(await app.info(), 'from outside, its sizes are right').toMatch(/Size4' × 4' × 8'Volume128\.00 ft³/);
    await app.click([2, 0, 4], { count: 2 });
    expect(await app.status()).toMatch(/This group is stretched, so its sizes are not shown\.$/);
    const why = 'Sizesnot shown, because this group is stretched. Measure with Tape.';
    expect(await app.info()).toBe(`Inside “Group”|Faces6Edges12Solids1${why}`);
    await app.click([2, 0, 4]);
    expect(await app.info()).toBe(`Face|Surfaceflat` + `Unrolls flatyesEdges4Paintnone${why}`);
    const before = await app.contents();
    await app.press('c');
    await app.click([2, 0, 4]);
    await app.hover([3, 0, 4]);
    await app.type(`1'`);
    expect((await app.session()).status).toEqual({
        text: 'This group is stretched, so a circle in it would become an ellipse. Leave the group and draw it there.',
        error: true,
    });
    expect(await app.contents()).toEqual(before);
});

test('in a group stretched along red, a typed offset of a face that looks along red is right', async ({ app }) => {
    await app.open();
    await app.box(4, 4, 4);
    await stretch(app, [4, 2, 2], [5, 2, 2], 2);
    await app.click([8, 2, 2], { count: 2 });
    await app.press('f');
    await app.click([8, 2, 2]);
    await app.hover([8, 2, 3]);
    await app.type(`6"`);
    expect((await app.session()).status).toEqual({ text: '', error: false });
    const [, { q }] = await app.parts();
    const areas = q.faceIds().map((id) => q.massProperties({ faceIds: [id] }).area / 0.3048 ** 2);
    const [ring, inner] = areas.sort((a, b) => a - b);
    expect(inner, 'a border of 6″ leaves 3′ by 3′ of the face of 4′ by 4′').toBeCloseTo(9, 6);
    expect(ring).toBeCloseTo(16 - 9, 6);
});

test('a rectangle that misses the slope of a stretched roof is flagged', async ({ app }) => {
    await app.open();
    await app.box(4, 4, 4);
    await app.press('m');
    await app.click([2, 4, 4]);
    await app.press('ArrowUp');
    await app.hover([2, 4, 4.5]); // only the direction counts; higher up lies a notice, which a wide font makes longer
    await app.type(`3'`);
    await app.view('fit');
    await stretch(app, [2, 0, 3.5], [2, -2, 3.5], 3); // the slope now rises from y −8 to 4, and z 4 to 7
    await app.click([2, -2, 5.5], { count: 2 });
    await app.press('r');
    await app.click([1, -4, 5]);
    await app.hover([3, -3, 5.25]);
    await app.type(`1',1'`);
    expect((await app.session()).status).toEqual({
        text: 'This group is stretched, so this rectangle does not lie on the face. Undo, then draw it with Line.',
        error: true,
    });
});

// The group list (D001-11, BUG-22). The first of two clicks moves the list, so the second falls beside the row.
const rowsOf = (app) => app.page.locator('#outline button');

test('a double-click on any row of the group list opens that group, and no other', async ({ app }) => {
    await app.open('?sample');
    const ids = (await app.model()).groups.map((g) => g.id);
    for (const before of ['nothing selected', 'another group being edited']) {
        for (const [i, id] of ids.entries()) {
            if (before === 'nothing selected') await app.press('Escape', 'Escape');
            await rowsOf(app).nth(i).dblclick();
            await app.drawn();
            expect((await app.session()).editing, `row ${i + 1}, ${before}`).toBe(id);
            await expect(app.page.locator('#view canvas')).toBeFocused();
        }
    }
    await rowsOf(app).last().dblclick();
    await app.drawn();
    expect(await app.session(), 'nor does it leave the group or touch a color').toMatchObject({
        editing: ids.at(-1),
        undo: 0,
    });
});

test('a click on a row of the group list selects its group, and the one after it, elsewhere, acts for itself', async ({
    app,
    page,
}) => {
    await app.open('?sample');
    const ids = (await app.model()).groups.map((g) => g.id);
    await rowsOf(app).nth(1).click();
    await rowsOf(app)
        .nth(3)
        .click({ modifiers: ['Shift'] });
    expect((await app.session()).selection.instances).toEqual([ids[1], ids[3]]);
    await expect(page.locator('#outline .on')).toHaveCount(2);
    await page.click('.sw[data-color="#a8482e"]');
    await app.drawn();
    expect((await app.session()).undo, 'painted').toBe(1);
});

/** Opens the sample and erases all that is in the first of its four posts, which share their shape. */
async function emptyPost(app) {
    await app.open('?sample');
    const posts = (await app.model()).groups.filter((g) => /^Post/.test(g.name));
    await rowsOf(app).filter({ hasText: 'Post' }).first().click();
    await app.command('g-edit');
    await app.press('Control+a', 'Delete');
    expect((await app.session()).editing).toBe(posts[0].id);
    return posts[0];
}
for (const [how, leave] of /** @type {[string, (app: any) => Promise<any>][]} */ ([
    ['Escape', (app) => app.press('Escape')],
    ['the button Done', (app) => app.command('exit-group')],
    ['a double-click beside it', (app) => app.click([8, 2, 10.2], { count: 2 })],
    ['a click on another row', (app) => rowsOf(app).filter({ hasText: 'Roof' }).first().click()],
    ['a double-click on its own row', (app) => rowsOf(app).filter({ hasText: 'editing' }).dblclick()],
]))
    test(`an emptied group and its copies leave the list when ${how} leaves the group`, async ({ app }) => {
        await emptyPost(app);
        await leave(app);
        await app.drawn();
        expect(await app.session()).toMatchObject({
            editing: null,
            undo: 2,
            status: { text: '“Post” was empty, so its 4 copies were removed.', error: false },
        });
        await expect(rowsOf(app)).toHaveText(['Roof', 'Floor', 'Porch deck', 'Porch roof']);
    });

test('undo after an emptied group was left leads back into it, and then brings its geometry back', async ({ app }) => {
    const post = await emptyPost(app);
    await app.press('Escape', 'Control+z');
    expect(await app.session()).toMatchObject({ editing: post.id, undo: 1, redo: 1 });
    await expect(rowsOf(app).filter({ hasText: 'Post' })).toHaveText(['Post (editing)', 'Post', 'Post', 'Post']);
    expect(await app.info()).toMatch(/^Inside “Post”\|Faces0/);
    await app.press('Control+z');
    expect((await app.model()).groups.find((g) => g.id === post.id)).toEqual(post);
    await app.press('Control+y', 'Control+y');
    expect((await app.session()).editing).toBe(null);
    await expect(rowsOf(app)).toHaveCount(4);
});
