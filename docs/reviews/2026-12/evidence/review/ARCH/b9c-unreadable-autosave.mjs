// B9c: an autosave the app cannot read (for example after a kernel upgrade that changes the saved-mesh format,
// or a document written by a newer version of the app). What does the user see, and what happens to the stored file?
import { open } from './ui.mjs';
const KEY = 'plumbline.autosave.v1';
const u = await open({ query: '?sample' });
const { page, ctx, base } = u;
const origin = new URL(base).origin;
// the user's work: the sample plus five rectangles
await page.evaluate(async () => { const { ops, THREE } = plumbline; const V = (x, y) => new THREE.Vector3(x, y, 0); for (let i = 0; i < 5; i++) await ops.rectangle([V(10 + i, 0), V(10.5 + i, 0), V(10.5 + i, 0.5), V(10 + i, 0.5)]); });
await page.waitForTimeout(500);
await page.goto(origin + '/package.json');                       // same origin, no app code: the slot is now at rest
const describe = () => page.evaluate((k) => { const t = localStorage.getItem(k); if (!t) return null; const d = JSON.parse(t); return { chars: t.length, groups: d.insts.length, rootFaces: d.root.mesh?.mesh?.faces?.length ?? null, meshFormatVersion: d.root.mesh?.formatVersion }; }, KEY);
console.log('slot at rest (the user\'s work):', JSON.stringify(await describe()));
for (const [label, damage] of [
    ['mesh format version the kernel does not know', (d) => { d.root.mesh.formatVersion = 999; }],
    ['one group\'s mesh missing', (d) => { delete d.defs[0].mesh; }],
]) {
    const original = await page.evaluate((k) => localStorage.getItem(k), KEY);
    await page.evaluate(([k, t, fn]) => { const d = JSON.parse(t); new Function('d', `(${fn})(d)`)(d); localStorage.setItem(k, JSON.stringify(d)); }, [KEY, original, damage.toString()]);
    const before = await describe();
    const warnings = []; const onC = (m) => { if (m.type() === 'warning') warnings.push(m.text().slice(0, 100)); }; page.on('console', onC);
    await page.goto(base); await page.evaluate(() => plumbline.ready);
    const shown = await page.evaluate(() => ({ groups: plumbline.doc.insts.length, rootFaces: plumbline.doc.root.q.counts().faceCount, status: document.querySelector('#status').textContent, statusIsError: document.querySelector('#status').classList.contains('err') }));
    const stillThere = await describe();
    await page.evaluate(async () => { const { ops, THREE } = plumbline; const V = (x, y) => new THREE.Vector3(x, y, 0); await ops.rectangle([V(30, 0), V(31, 0), V(31, 1), V(30, 1)]); });
    await page.waitForTimeout(500);
    const after = await describe();
    page.off('console', onC);
    console.log(`\n${label}:\n  slot before start      `, JSON.stringify(before), '\n  the app shows          ', JSON.stringify(shown), '\n  console warnings       ', JSON.stringify(warnings), '\n  slot after start       ', JSON.stringify(stillThere), '\n  slot after one edit    ', JSON.stringify(after));
    await page.goto(origin + '/package.json');
    await page.evaluate(([k, t]) => localStorage.setItem(k, t), [KEY, original]);      // put the user's work back for the next case
}
console.log('\npage errors:', u.errors.filter((e) => !/404/.test(e)));
await u.close();
