// Groups: shared definitions, and one group acting on another.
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
