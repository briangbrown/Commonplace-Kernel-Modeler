// B10: transact() ends with `finally { clearPreview(); syncView(); }` (app.js:231-234) and syncView ends with
// `fitShadow(); updatePanel(); scheduleAutosave(); requestRender();` (app.js:1027-1056).
// What does a caller of an operation see when the side panel code throws? (Simulated by removing one element the
// panel writes to; any exception in updatePanel has the same effect.)  Also: ?sample visit then leaving the page.
import { open } from './ui.mjs';
const KEY = 'plumbline.autosave.v1';
const u = await open({ query: '?empty' });
const { page, base } = u;
const out = await page.evaluate(async (KEY) => {
    const { ops, THREE, doc, history } = plumbline, V = (x, y) => new THREE.Vector3(x, y, 0), res = {};
    await ops.rectangle([V(0, 0), V(1, 0), V(1, 1), V(0, 1)]);
    await new Promise((r) => setTimeout(r, 450));
    res.savedFacesBefore = JSON.parse(localStorage.getItem(KEY)).root.mesh.mesh.faces.length;
    const unhandled = []; window.addEventListener('unhandledrejection', (e) => { unhandled.push(String(e.reason?.message || e.reason).slice(0, 70)); e.preventDefault(); });
    document.querySelector('#info').remove();                       // the panel's next write throws
    let outcome;
    try { const r = await ops.rectangle([V(3, 0), V(4, 0), V(4, 1), V(3, 1)]); outcome = 'resolved: ' + JSON.stringify(r).slice(0, 40); }
    catch (e) { outcome = 'REJECTED: ' + String(e.message).slice(0, 70); }
    await new Promise((r) => setTimeout(r, 450));
    res.operationPromise = outcome;
    res.facesInDocument = doc.root.q.counts().faceCount;
    res.undoLabels = history.undo.map((t) => t.label);
    res.status = document.querySelector('#status').textContent;
    res.savedFacesAfter = JSON.parse(localStorage.getItem(KEY)).root.mesh.mesh.faces.length;
    // the same through the keyboard path: undo, which has no try/catch (app.js:238-249)
    const before = unhandled.length;
    document.querySelector('#view canvas').focus();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }));
    await new Promise((r) => setTimeout(r, 300));
    res.afterCtrlZ = { facesInDocument: doc.root.q.counts().faceCount, undoLabels: history.undo.map((t) => t.label), unhandledRejections: unhandled.slice(before), status: document.querySelector('#status').textContent };
    return res;
}, KEY);
console.log('panel throws during a commit:', JSON.stringify(out, null, 1));
console.log('console errors seen:', u.errors.map((e) => e.slice(0, 90)));

// ?sample: saved work, then a visit to ?sample with no edit, then leaving
await page.goto(new URL(base).origin + '/package.json');
await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ app: 'plumbline', version: 1, units: 'ftin', root: { mesh: null, colors: [] }, defs: [], insts: [], marker: 'the user\'s work' })), KEY);
await page.goto(base + '?sample'); await page.evaluate(() => plumbline.ready);
const during = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).marker ?? null, KEY);
await page.goto(new URL(base).origin + '/package.json');
const after = await page.evaluate((k) => { const d = JSON.parse(localStorage.getItem(k)); return { marker: d.marker ?? null, groups: d.insts.length }; }, KEY);
console.log('?sample visit with no edit: slot while open ->', JSON.stringify(during), '| slot after leaving ->', JSON.stringify(after));
await u.close();
