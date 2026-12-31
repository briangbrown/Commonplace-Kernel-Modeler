// Builds the scaling documents once and stores their saved text in out/doc-<variant>-<N>.json,
// so later scripts (profiles, previews, leak checks) can open them in the app as committed.
//   node gen-docs.mjs root:200 root:1000 defs:200 defs:1000 inst:1000
import fs from 'node:fs';
import { open } from './lib.mjs';
const helpers = fs.readFileSync(new URL('./helpers-page.js', import.meta.url), 'utf8');
for (const spec of process.argv.slice(2)) {
    const [variant, n] = spec.split(':');
    const s = await open({ query: '?empty', instrument: true });
    s.page.setDefaultTimeout(0);
    await s.page.evaluate(helpers);
    const t = Date.now();
    await s.page.evaluate(([v, k]) => __h.build(v, k), [variant, +n]);
    const text = await s.page.evaluate(() => JSON.stringify(plumbline.serialize()));
    fs.writeFileSync(new URL(`./out/doc-${variant}-${n}.json`, import.meta.url), text);
    console.log(spec, text.length, 'chars', ((Date.now() - t) / 1000).toFixed(1), 's');
    await s.close();
}
