// Browser check 1 (no app code runs): what localStorage holds at this origin in this Chromium,
// and how long a synchronous write of that size takes. Run: node storage.mjs
import { serve } from './browser.mjs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLUMBLINE + '/')('playwright');

const { server, base } = await serve();
const browser = await chromium.launch();
const page = await (await browser.newContext()).newPage();
const blank = base.replace('index.html', 'blank.html');
await page.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>blank</title>' }));
await page.goto(blank);
console.log('browser', browser.version());
const out = await page.evaluate(() => {
    const KEY = 'plumbline.autosave.v1';
    const fits = (n) => { try { localStorage.setItem(KEY, 'x'.repeat(n)); return true; } catch { return false; } finally { localStorage.removeItem(KEY); } };
    let lo = 0, hi = 64 * 1024 * 1024;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (fits(mid)) lo = mid; else hi = mid; }
    let err = null; try { localStorage.setItem(KEY, 'x'.repeat(lo + 1)); } catch (e) { err = `${e.name}: ${e.message}`; }
    const times = {};
    for (const mb of [0.1, 0.5, 1, 2, 4]) {
        const s = 'x'.repeat(Math.floor(mb * 1e6)); const t = [];
        for (let i = 0; i < 5; i++) { const t0 = performance.now(); localStorage.setItem(KEY, s); t.push(performance.now() - t0); }
        const g = []; for (let i = 0; i < 5; i++) { const t0 = performance.now(); localStorage.getItem(KEY); g.push(performance.now() - t0); }
        t.sort((a, b) => a - b); g.sort((a, b) => a - b);
        times[mb + ' MB'] = { setMs: +t[2].toFixed(2), getMs: +g[2].toFixed(2) };
    }
    localStorage.removeItem(KEY);
    // non-ASCII: does a two-byte character cost more of the quota?
    let lo2 = 0, hi2 = 64 * 1024 * 1024;
    const fits2 = (n) => { try { localStorage.setItem(KEY, 'é'.repeat(n)); return true; } catch { return false; } finally { localStorage.removeItem(KEY); } };
    while (hi2 - lo2 > 1) { const mid = (lo2 + hi2) >> 1; if (fits2(mid)) lo2 = mid; else hi2 = mid; }
    return { keyLength: KEY.length, largestValueChars: lo, errorPastIt: err, largestValueCharsNonAscii: lo2, times,
        hasIndexedDB: 'indexedDB' in window, hasOPFS: !!navigator.storage?.getDirectory, hasFilePicker: 'showSaveFilePicker' in window, hasCompressionStream: 'CompressionStream' in window, hasLocks: !!navigator.locks, hasBroadcastChannel: 'BroadcastChannel' in window };
});
console.log(JSON.stringify(out, null, 1));
const est = await page.evaluate(async () => { try { const e = await navigator.storage.estimate(); return { quotaMB: Math.round(e.quota / 1e6), usageMB: +(e.usage / 1e6).toFixed(3) }; } catch (e) { return String(e); } });
console.log('navigator.storage.estimate (IndexedDB, OPFS, caches):', JSON.stringify(est));
await browser.close(); server.close();
