// The test hook itself. The other scenarios rest on it.
import { expect, test } from './app.mjs';

test('direct: the test hook answers with copies, and says when it cannot do what it is asked', async ({ app, page }) => {
    await app.open('?sample');
    const copies = await page.evaluate(() => {
        const same = (f) => { const was = JSON.stringify(f()), spoil = (v) => { for (const k of Object.keys(v)) if (v[k] && typeof v[k] === 'object') spoil(v[k]); else v[k] = 'spoiled'; }; spoil(f()); return JSON.stringify(f()) === was; };
        return [same(plumbline.read), same(plumbline.session), same(plumbline.problems), same(plumbline.errors)];
    });
    expect(copies, 'read, session, problems, errors').toEqual([true, true, true, true]);
    expect(await app.run('explode-everything', {})).toEqual({ ok: false, error: { message: 'No operation is called “explode-everything”.' } });
    const kinds = await page.evaluate(async () => {
        const saved = await plumbline.save(), [step, stl, pdf] = [await plumbline.export('step'), await plumbline.export('stl'), await plumbline.export('pdf')];
        return {
            step: step.slice(0, 13), stl: stl.slice(0, 5), pdf: new TextDecoder('latin1').decode(pdf.slice(0, 5)), dwg: await plumbline.export('dwg').catch((e) => e.message),
            foreign: await plumbline.open('{"not":"ours"}'), opened: await plumbline.open(new TextEncoder().encode(saved)), groups: plumbline.read().instances.length,
        };
    });
    expect(kinds).toEqual({
        step: 'ISO-10303-21;', stl: 'solid', pdf: '%PDF-', dwg: expect.stringMatching(/^Export to dwg failed/),
        foreign: { ok: false, error: { message: 'This is not a Plumbline file.' } }, opened: { ok: true, value: true }, groups: 8,
    });
});
