// Files as the buttons deliver them, files opened again, and the model a reload brings back.
import { readStep } from '@commonplace-technologies/kernel-step';
import { boxOf, expect, FT, K, sizeOf, test } from './app.mjs';

function sameVolumeAndBounds(a, b) {
    expect(Math.abs(a.volume - b.volume), `${a.volume} ft³ in the file, ${b.volume} in the model`).toBeLessThan(0.01);
    a.box.forEach((c, i) =>
        expect(Math.abs(c - b.box[i]), `bounds ${a.box} in the file, ${b.box} in the model`).toBeLessThan(0.001),
    );
}

/** The volume inside the triangles of a text STL, which is below zero when they look inward, and their corners, in feet. */
function readStl(bytes) {
    const text = bytes.toString('latin1');
    expect(text).toMatch(/^solid plumbline/);
    // in millimeters: each three corners are a triangle
    const n = [...text.matchAll(/vertex (\S+) (\S+) (\S+)/g)].map((m) => m.slice(1).map((c) => Number(c) / 304.8)),
        normals = [...text.matchAll(/facet normal (\S+) (\S+) (\S+)/g)].map((m) => m.slice(1).map(Number));
    expect(normals.length, 'a normal for each triangle').toBe(n.length / 3);
    let volume = 0;
    for (let i = 0; i + 2 < n.length; i += 3) {
        const [a, b, c] = [n[i], n[i + 1], n[i + 2]];
        // the normal is the side that the corners turn around: a program may read either
        const [u, v] = [b, c].map((p) => p.map((x, k) => x - a[k])),
            turn = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
            along = turn.reduce((sum, x, k) => sum + x * normals[i / 3][k], 0);
        expect(along / Math.hypot(...turn), `the normal of triangle ${i / 3}`).toBeCloseTo(1, 2);
        volume +=
            (a[0] * (b[1] * c[2] - b[2] * c[1])
                + a[1] * (b[2] * c[0] - b[0] * c[2])
                + a[2] * (b[0] * c[1] - b[1] * c[0]))
            / 6;
    }
    return { volume, corners: [...new Map(n.map((p) => [p.map((c) => c.toFixed(4)).join(), p])).values()] };
}

// Limitation: step-holds-no-names-or-colors
test('STEP reads back as nine closed solids, with the volume and bounds of the model', async ({ app }) => {
    await app.open('?sample');
    const file = await app.download('step');
    expect(file?.name).toBe('model.step');
    const size = sizeOf(await app.parts()),
        back = await readStep(file.bytes);
    expect(back.ok).toBe(true);
    // the privacy page says so, and changes with it
    expect(file.bytes.toString(), 'no name of a group, and no color').not.toMatch(/roof|floor|porch|'post'|colou?r/i);
    const models = /** @type {Extract<typeof back, { ok: true }>} */ (back).bodies.map(({ model }) => K.query(model));
    const solids = models.flatMap((q) =>
        q.bodies().map((b) => ({ closed: b.closed, points: b.vertexIds.map((v) => q.position(v).map((c) => c / FT)) })),
    );
    expect(solids.map((s) => s.closed)).toEqual(Array(9).fill(true));
    sameVolumeAndBounds(
        {
            volume: models.reduce((sum, q) => sum + q.massProperties().volume / FT ** 3, 0),
            box: boxOf(solids.flatMap((s) => s.points)),
        },
        size,
    );
});

test('STL reads back with the volume and corners of the model, every group in its place', async ({ app }) => {
    await app.open('?sample');
    const file = await app.download('stl');
    expect(file?.name).toBe('model.stl');
    const size = sizeOf(await app.parts()),
        { volume, corners } = readStl(file.bytes);
    sameVolumeAndBounds({ volume, box: boxOf(corners) }, size);
    const missing = (from, to) => from.filter((p) => !to.some((q) => p.every((c, i) => Math.abs(c - q[i]) < 0.001)));
    expect(missing(corners, size.corners), 'no corner outside the model').toEqual([]);
    expect(missing(size.corners, corners), 'no corner of the model left out').toEqual([]);
});

test('a mirrored group comes out of the STL export with its faces outward', async ({ app }) => {
    await app.open();
    await app.box(6, 4, 3);
    await app.press('Control+a', 'g');
    const file = await app.contents();
    file.insts[0].matrix[0] = -1;
    await app.openFile({
        name: 'mirrored.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(file)),
    });
    const { volume, corners } = readStl((await app.download('stl')).bytes);
    sameVolumeAndBounds({ volume, box: boxOf(corners) }, { volume: 72, box: [-6, 0, 0, 0, 4, 3] });
});

test('the flat pattern arrives as a whole PDF', async ({ app }) => {
    await app.open('?sample');
    const file = await app.download('pdf');
    expect(file?.name).toBe('flat-pattern.pdf');
    expect(file.bytes.length).toBeGreaterThan(1000);
    expect(file.bytes.toString('latin1')).toMatch(/^%PDF-1\.4[\s\S]*%%EOF\s*$/);
});

test('a model that is one group has a flat pattern too', async ({ app }) => {
    await app.open();
    await app.box(6, 4, 3);
    await app.press('Control+a', 'g', 'Escape');
    const file = await app.download('pdf');
    expect(file?.name).toBe('flat-pattern.pdf');
    expect(file.bytes.toString('latin1')).toMatch(/^%PDF-1\.4[\s\S]*%%EOF\s*$/);
});

// Limitation: flat-pdf-holds-one-group
test('the flat pattern holds the one selected group, or else what is in no group, or else the first group', async ({
    app,
    page,
}) => {
    const rows = page.locator('#outline button'),
        pattern = async () => {
            const text = (await app.download('pdf')).bytes.toString('latin1');
            return { title: /\/Title \((.*?)\)/.exec(text)[1], text };
        };
    await app.open('?sample');
    const loose = await pattern();
    expect(loose.title, 'of the walls, which are in no group').toBe('Flat pattern');
    await rows.nth(0).click();
    expect((await pattern()).title, 'of the one selected group').toBe('Roof');
    await rows.nth(1).click({ modifiers: ['Shift'] });
    expect(await pattern(), 'two selected groups').toEqual(loose);

    await app.press('Escape');
    await app.click([16, 2, 2], { count: 3 }); // the walls
    await app.press('Delete');
    expect(await app.model(), 'all that is left is in groups').toMatchObject({ faces: 0 });
    expect((await pattern()).title, 'of the first group').toBe('Roof');
});

test('an empty model has nothing to export or to lay flat, and each button says so', async ({ app }) => {
    await app.open();
    const said = [];
    for (const name of ['step', 'pdf', 'stl']) {
        await app.command(name);
        said.push((await app.session()).status);
    }
    expect(said).toEqual(
        ['There is nothing to export.', 'There are no faces to lay flat.', 'There is nothing to export.'].map(
            (text) => ({ text, error: true }),
        ),
    );
});

test('Save delivers a file, and Open brings the same model back from it', { tag: '@core' }, async ({ app }) => {
    await app.open('?sample');
    const before = await app.contents(),
        file = await app.download('save');
    expect(file?.name).toBe('model.plumbline.json');
    await app.command('new');
    expect((await app.model()).groups).toEqual([]);
    await app.openFile(file.path);
    expect(await app.status()).toBe('Opened.');
    expect(await app.contents()).toEqual(before);
});

test('a model saved again after a reload, and after a loose line was drawn and erased, gives the same file', async ({
    app,
}) => {
    await app.open('');
    await app.command('new');
    await app.box(6, 4, 3);
    const save = async () => (await app.download('save')).bytes.toString();
    const first = await save();
    await app.idle();
    await app.reload();
    expect(await app.status()).toMatch(/Restored/);
    await app.press('l');
    await app.click([-3, 0, 0]);
    await app.click([-3, 4, 0]);
    await app.press('Escape', 'Space');
    expect((await app.model()).edges, 'the box and the line').toBe(13);
    expect((await save()) === first, 'the file has the line').toBe(false);
    await app.click([-3, 2, 0]);
    await app.press('Delete');
    expect((await app.model()).edges).toBe(12);
    expect((await save()) === first, 'the same file, byte for byte').toBe(true);
});

test('each tab gives ids with a beginning of their own, and a file keeps those that it has', async ({ app }) => {
    const tags = async () => [
        ...new Set((await app.contents()).root.mesh.mesh.faces.map(({ id }) => id.replace(/_.*/, ''))),
    ];
    await app.open();
    await app.box(6, 4, 3);
    const first = await tags();
    expect(first).toEqual([expect.stringMatching(/^[a-y][a-z0-9]{11}$/)]);
    const before = await app.contents(),
        file = await app.download('save');
    await app.open();
    await app.openFile(file.path);
    expect(await app.contents()).toEqual(before);
    await app.lines([
        [
            [-3, 0, 0],
            [-3, 4, 0],
            [-5, 4, 0],
            [-3, 0, 0],
        ],
    ]);
    const both = await tags();
    expect(both).toHaveLength(2);
    expect(both).toEqual(expect.arrayContaining([...first, expect.stringMatching(/^[a-y][a-z0-9]{11}$/)]));
});

test('a foreign file is refused with a message', async ({ app }) => {
    await app.open();
    await app.box(6, 4, 3);
    const before = await app.contents();
    await app.openFile({ name: 'other.json', mimeType: 'application/json', buffer: Buffer.from('{"not":"ours"}') });
    expect(await app.session()).toMatchObject({ status: { text: 'This is not a Plumbline file.', error: true } });
    expect(await app.contents()).toEqual(before);
});

test('reload: the model comes back unchanged', { tag: '@core' }, async ({ app }) => {
    await app.open(''); // a first visit, which shows the sample: a tab that a link opened is not saved
    // change the sample, so that the restored model is not just the default: move a post and paint a wall
    await app.press('m');
    await app.click([4.5, -4.667, 4]);
    await app.press('ArrowRight');
    await app.hover([9, -4.667, 4]);
    await app.type(`2'`);
    await app.press('b');
    await app.click([15, 0, 2]);
    const before = { contents: await app.contents(), model: await app.model() };
    expect(before.model.groups.filter((g) => g.name === 'Post').map((g) => +g.box[0].toFixed(3))).toContain(6.333);
    expect(before.contents.root.colors).toHaveLength(1);
    await app.reload();
    expect(await app.status(), 'restored from localStorage').toMatch(/Restored/);
    expect(await app.contents(), 'same faces, groups, placements and colors').toEqual(before.contents);
    const after = await app.model();
    expect(
        after.groups.map((g) => g.volume),
        'same volumes, no problems',
    ).toEqual(before.model.groups.map((g) => g.volume));
    expect(after.volume, 'same volumes, no problems').toBeCloseTo(before.model.volume, 9);
});
