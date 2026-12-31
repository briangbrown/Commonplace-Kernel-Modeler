// Undo/redo cost in detail: per step total, kernel undo, tessellation and view rebuild, for
//   (a) a model built in this session (its kernel history holds the N build steps) and
//   (b) the same model opened from a saved file (empty kernel history).
// Sequence: 8 pushes, 8 undos, 8 redos, then 6 x (undo, redo) alternating.
//   node undo-detail.mjs <N>
import fs from 'node:fs';
import { open, saveJSON } from './lib.mjs';
const N = +(process.argv[2] || 200);
const helpers = fs.readFileSync(new URL('./helpers-page.js', import.meta.url), 'utf8');
const out = {};
for (const mode of ['built', 'opened']) {
    const s = await open({ query: '?empty', instrument: true });
    const { page } = s; page.setDefaultTimeout(0);
    await page.evaluate(helpers);
    if (mode === 'built') await page.evaluate((n) => __h.build('root', n), N);
    else await page.evaluate((t) => plumbline.openText(t), fs.readFileSync(new URL(`./out/doc-root-${N}.json`, import.meta.url), 'utf8'));
    const r = await page.evaluate(async () => {
        const f = __h.topFace(plumbline.doc.root), rows = [];
        const rec = async (kind, fn) => { const o = await __h.op(fn); rows.push({ kind, total: +o.total_ms.toFixed(1), kernel: +(o.kernelVerb_ms + o.txUndo_ms + o.txRedo_ms).toFixed(1), sync: +o.syncView_ms.toFixed(1), tess: +o.tessellate_ms.toFixed(1), buildGeo: +o.buildGeo_ms.toFixed(1), panel: +o.updatePanel_ms.toFixed(1) }); };
        for (let i = 0; i < 8; i++) await rec('push', () => plumbline.ops.push(f, 0.1));
        for (let i = 0; i < 8; i++) await rec('undo', () => plumbline.undo());
        for (let i = 0; i < 8; i++) await rec('redo', () => plumbline.redo());
        for (let i = 0; i < 6; i++) { await rec('undo-alt', () => plumbline.undo()); await rec('redo-alt', () => plumbline.redo()); }
        return rows;
    });
    out[mode] = r;
    console.log(`\n${mode} root-${N}`);
    for (const kind of ['push', 'undo', 'redo', 'undo-alt', 'redo-alt']) {
        const rows = r.filter((x) => x.kind === kind);
        console.log(kind.padEnd(9), 'total', rows.map((x) => x.total).join(' '), '| kernel', rows.map((x) => x.kernel).join(' '), '| tess', rows.map((x) => x.tess).join(' '));
    }
    await s.close();
}
saveJSON(`undo-detail-${N}.json`, out);
