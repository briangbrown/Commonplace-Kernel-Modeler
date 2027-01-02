// unset NODE_OPTIONS; node play-hand.mjs house   -- plays a session and writes ../app/data/<name>.v8. A name like r11 is a random session with that seed, of N steps (300)
import * as hand from './hand.mjs'; import { generateLong, record, store } from './record.mjs'; import { DATA } from '../patched.mjs';
for (const name of process.argv.slice(2)) {
    const steps = hand[name] ? hand[name]() : generateLong(Number(name.slice(1)), Number(process.env.N ?? 300)), t = Date.now();
    const { out, refused } = await record(steps, { quiet: true });
    store(`${DATA}/${name}.v8`, out);
    const by = {}; for (const r of refused) { const k = r.join(': ').slice(0, 120); by[k] = (by[k] ?? 0) + 1; }
    console.log(name, 'asked', steps.length, 'transitions', out.length, 'no change', refused.length, 'faces at the end', out.at(-1).total, 'largest definition', Math.max(...out.flatMap((o) => o.defs.map((d) => d.faces))), `${((Date.now() - t) / 1000).toFixed(0)} s`);
    if (process.env.WHY) console.log(by);
}
