// The test hook itself. The other scenarios rest on it.
import { App, expect, test } from './app.mjs';

test('direct: the test hook answers with copies, and says when it cannot do what it is asked', async ({
    app,
    page,
}) => {
    await app.open('?sample');
    const copies = await page.evaluate(() => {
        const same = (f) => {
            const was = JSON.stringify(f()),
                spoil = (v) => {
                    for (const k of Object.keys(v))
                        if (v[k] && typeof v[k] === 'object') spoil(v[k]);
                        else v[k] = 'spoiled';
                };
            spoil(f());
            return JSON.stringify(f()) === was;
        };
        return [same(plumbline.read), same(plumbline.session), same(plumbline.problems), same(plumbline.errors)];
    });
    expect(copies, 'read, session, problems, errors').toEqual([true, true, true, true]);
    expect(await app.run('explode-everything', {})).toEqual({
        ok: false,
        error: { message: 'No operation is called “explode-everything”.' },
    });
    const kinds = await page.evaluate(async () => {
        const saved = await plumbline.save(),
            [step, stl, pdf, png] = [
                await plumbline.export('step'),
                await plumbline.export('stl'),
                await plumbline.export('pdf'),
                await plumbline.export('png'),
            ];
        return {
            step: step.slice(0, 13),
            stl: stl.slice(0, 5),
            pdf: new TextDecoder('latin1').decode(pdf.slice(0, 5)),
            png: [...png.slice(0, 8)],
            dwg: await plumbline.export('dwg').catch((e) => e.message),
            foreign: await plumbline.open('{"not":"ours"}'),
            opened: await plumbline.open(new TextEncoder().encode(saved)),
            groups: plumbline.read().instances.length,
        };
    });
    expect(kinds).toEqual({
        step: 'ISO-10303-21;',
        stl: 'solid',
        pdf: '%PDF-',
        png: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
        dwg: expect.stringMatching(/^Export to dwg failed/),
        foreign: { ok: false, error: { message: 'This is not a Plumbline file.' } },
        opened: { ok: true, value: true },
        groups: 8,
    });
});

test('a scenario fails when the kernel finds a problem in the model after an edit, an undo or a redo', async ({
    page,
    address,
}) => {
    const app = new App(page, address); // not the fixture, because this one must not pass
    await app.open();
    await app.box(4, 4, 4);
    const file = JSON.parse(await page.evaluate(() => plumbline.save())),
        { vertices, carriers } = file.root.mesh.mesh;
    // every point and direction mirrored, but no face turned round: the box is inside out
    for (const part of [...vertices, ...carriers])
        for (const at of Object.values(part)) if (Array.isArray(at)) at[0] *= -1;
    await app.openFile({
        name: 'inside-out.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(file)),
    });
    await app.press('b');
    await app.click([-2, 0, 2]);
    await app.press('Control+z', 'Control+y');
    const problems = await page.evaluate(() => plumbline.problems());
    expect(
        problems.map((p) => p.split(':')[0]),
        'each step is checked once',
    ).toEqual(['Open', 'Paint', 'Undo Paint', 'Redo Paint']);
    await expect(app.finish(), 'and the end of the scenario reports it').rejects.toThrow(
        'no problem in the model after any edit',
    );
});

test('a promise that the page lets fail is among the errors of the hook, which fail the scenario', async ({
    page,
    address,
}) => {
    const app = new App(page, address); // not the fixture, because this one must not pass
    await app.open();
    await page.evaluate(() => {
        Promise.reject(new Error('nobody waits for this'));
    });
    await expect.poll(() => page.evaluate(() => plumbline.errors())).toEqual(['nobody waits for this']);
    await expect(app.finish()).rejects.toThrow('no error on the page');
});
