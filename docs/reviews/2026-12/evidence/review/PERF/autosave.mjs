// Autosave limits, with the app AS COMMITTED (no instrumentation).
//   1. the localStorage quota of this browser for the autosave key
//   2. the model size at which the autosave stops fitting
//   3. what the user sees when it fails, and what a reload then restores
//   node autosave.mjs
import fs from 'node:fs';
import { open, saveJSON, sleep, summary } from './lib.mjs';
const out = {};
const big = JSON.parse(fs.readFileSync(new URL('./out/doc-defs-1000.json', import.meta.url), 'utf8'));
const slice = (n) => JSON.stringify({ ...big, defs: big.defs.slice(0, n), insts: big.insts.slice(0, n) });
const s = await open({ query: '?empty', instrument: false });
const { page } = s;
page.setDefaultTimeout(0);
const dialogs = []; page.on('dialog', (d) => { dialogs.push(d.message()); d.dismiss().catch(() => {}); });
const state = () => page.evaluate(() => ({
    status: document.querySelector('#status').textContent, statusClass: document.querySelector('#status').className, title: document.title,
    groups: plumbline.doc.insts.length, stored: (localStorage.getItem('plumbline.autosave.v1') || '').length,
    storedGroups: (() => { try { return JSON.parse(localStorage.getItem('plumbline.autosave.v1')).insts.length; } catch { return null; } })(),
    bodyText: document.body.innerText.length,
}));

// 1. quota: the longest value the autosave key can hold (prefs key present, as in normal use)
out.quota = await page.evaluate(() => {
    const key = 'plumbline.autosave.v1', before = localStorage.getItem(key);
    const fits = (n) => { try { localStorage.setItem(key, 'x'.repeat(n)); return true; } catch (e) { return false; } };
    let lo = 0, hi = 16 * 1024 * 1024;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (fits(mid)) lo = mid; else hi = mid; }
    let err = null; try { localStorage.setItem(key, 'x'.repeat(hi)); } catch (e) { err = { name: e.name, message: e.message }; }
    // does a failed setItem keep the previous value?
    localStorage.setItem(key, 'previous'); try { localStorage.setItem(key, 'x'.repeat(hi)); } catch { /* expected */ }
    const kept = localStorage.getItem(key);
    if (before === null) localStorage.removeItem(key); else localStorage.setItem(key, before);
    const others = Object.keys(localStorage).map((k) => [k, localStorage.getItem(k).length]);
    return { maxChars: lo, error: err, previousValueKeptAfterFailure: kept === 'previous', otherKeys: others, keyLength: key.length };
});
console.log('quota', JSON.stringify(out.quota));

// 2. threshold in boxes for "N separate group definitions" (each a 1 m cube: 6 faces)
{
    let lo = 1, hi = 1000;
    const fits = async (n) => page.evaluate((t) => { try { localStorage.setItem('probe', t); localStorage.removeItem('probe'); return true; } catch { return false; } }, slice(n));
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (await fits(mid)) lo = mid; else hi = mid; }
    out.threshold = { variant: 'defs', lastThatFits_boxes: lo, lastThatFits_chars: slice(lo).length, firstThatFails_boxes: hi, firstThatFails_chars: slice(hi).length, faces: lo * 6, charsPerBox: Math.round(slice(1000).length / 1000) };
    const rootChars = fs.statSync(new URL('./out/doc-root-1000.json', import.meta.url)).size;
    out.threshold.root_charsPerBox = Math.round(rootChars / 1000);
    out.threshold.root_estimatedBoxes = Math.floor(out.quota.maxChars / (rootChars / 1000));
    console.log('threshold', JSON.stringify(out.threshold));
}

// 3. the user's experience. Session A: a model that fits is autosaved. Then the model grows past the limit.
const nFit = out.threshold.lastThatFits_boxes - 20, nOver = out.threshold.firstThatFails_boxes + 20;
await page.evaluate((t) => plumbline.openText(t), slice(nFit));
await sleep(900);                                                     // autosave debounce is 300 ms
out.afterFittingSave = await state();
const warnBefore = s.warnings.length;
await page.evaluate((t) => plumbline.openText(t), slice(nOver));      // "the user keeps modelling": now nOver boxes
await sleep(900);
out.afterGrowing = await state();
// one more ordinary edit on the oversized model: move a group
const t0 = await page.evaluate(async () => { const t = performance.now(); await plumbline.ops.transform('Move', { insts: [plumbline.doc.insts[0]] }, new plumbline.THREE.Matrix4().makeTranslation(0, 0, 1)); return performance.now() - t; });
await sleep(900);
out.afterOneMoreEdit = await state();
out.failure = { consoleWarnings: s.warnings.slice(warnBefore).filter((w) => /Autosave/.test(w)).length, firstWarning: s.warnings.slice(warnBefore).find((w) => /Autosave/.test(w))?.slice(0, 200), dialogs: dialogs.slice(), pageErrors: s.errors.slice(0, 3), editTime_ms: +t0.toFixed(1) };
// time each failing autosave costs on the main thread
out.failingAutosave_ms = summary(await page.evaluate(() => { const a = []; for (let i = 0; i < 7; i++) { const t = performance.now(); plumbline.autosaveNow(); a.push(performance.now() - t); } return a; }), 1);
// the user closes the tab / reloads
await page.goto(s.base);
await page.evaluate(() => window.plumbline.ready);
out.afterReload = await state();
out.summary = { boxesInModelBeforeReload: nOver, boxesRestored: out.afterReload.groups, statusAfterReload: out.afterReload.status, lostBoxes: nOver - out.afterReload.groups };
console.log(JSON.stringify(out, null, 1));
saveJSON('autosave.json', out);
await s.close();
