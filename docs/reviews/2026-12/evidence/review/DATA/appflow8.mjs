// Browser check 11: what today's build does to an autosave written by a later build that only
// ADDED fields (a higher version number, a scenes list, tags on a definition, a note on a face
// record). The page is opened and left; nothing is edited. Run: node appflow8.mjs
import { open } from './browser.mjs';
const KEY = 'plumbline.autosave.v1';
const { page, base, close } = await open({ query: '?sample' });
await page.route('**/peek.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>peek</title>' }));
const peek = () => page.goto(base.replace('index.html', 'peek.html'));
const look = () => page.evaluate((k) => { const d = JSON.parse(localStorage.getItem(k)); return { version: d.version, scenes: d.scenes?.length ?? 'gone', defTags: d.defs[0].tags ?? 'gone', instLayer: d.insts[0].layer ?? 'gone', faceNote: d.root.mesh.mesh.faces[0].note ?? 'gone', faces: d.root.mesh.mesh.faces.length, groups: d.insts.length }; }, KEY);

await page.evaluate(() => plumbline.autosaveNow());
await peek();
await page.evaluate((k) => {
    const d = JSON.parse(localStorage.getItem(k));
    d.version = 2; d.scenes = [{ name: 'Front', camera: [1, 2, 3] }, { name: 'Roof plan', camera: [0, 0, 30] }];
    d.defs[0].tags = ['structure']; d.insts[0].layer = 'Roof'; d.root.mesh.mesh.faces[0].note = 'north wall';
    localStorage.setItem(k, JSON.stringify(d));
}, KEY);
console.log('stored by a later build:   ', JSON.stringify(await look()));
await page.goto(base); await page.evaluate(() => window.plumbline.ready);
console.log('this build opens it: status', JSON.stringify(await page.evaluate(() => document.querySelector('#status').textContent)));
await peek();
console.log('after the page is left:    ', JSON.stringify(await look()));
await close();
