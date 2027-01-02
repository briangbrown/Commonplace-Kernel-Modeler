// A slow line: when can the first definition, half of the instances and everything be drawn? 5 Mbit/s, and 100 ms before the first
// byte. Also with the contents in the order of their labels, and for today's design, whose records need the kernel before a picture.
// Run: PLUMBLINE=.. MODELS=.. node stream.mjs <chromium|firefox|webkit> [runs] [model ...]
import { read, write, zip } from './archive.mjs';
import { fresh, median, serve } from './browser.mjs';
import { fileOf } from './files.mjs';
import { load } from './models.mjs';
import { todaysFile } from './today.mjs';

const [engine = 'chromium', runs = 5, ...names] = process.argv.slice(2), models = names.length ? names : ['house-sessions', 'building-sessions'], RATE = 5e6 / 8, DELAY = 100, routes = {};
/** The same file with its contents by label, not by what they show. */
async function byLabel(name) {
    const { entries } = await write(await read(await fileOf(name))), label = (e) => (/^(content|display)\//.test(e.path) ? e.path.replace(/^(content|display)\//, '') : null), own = entries.filter(label).sort((a, b) => (label(a) < label(b) ? -1 : label(a) > label(b) ? 1 : a.path < b.path ? -1 : 1));
    return Buffer.concat(zip([...entries.slice(0, entries.indexOf(entries.find(label))), ...own, ...entries.filter((e, i) => !label(e) && i > entries.indexOf(entries.find(label)))]));
}
const lists = new Map(), note = (row, ms) => { const all = lists.get(row) ?? lists.set(row, {}).get(row); for (const what in ms) (all[what] ??= []).push(ms[what]); };
for (const name of models) { routes[`files/${name}`] = await fileOf(name); routes[`files/${name}-by-label`] = await byLabel(name); }
const server = await serve(routes, { rate: RATE, delay: DELAY });
for (let i = 0; i < +runs; i++) for (const name of models) for (const kind of ['', '-by-label']) note(`${name}${kind}`, (await fresh(engine, server.address, 'open', { name: name + kind, from: 'server' })).ms);
console.log(`${engine}, ${runs} runs, each in a new browser, ${RATE} bytes a second after ${DELAY} ms`);
for (const [row, all] of lists) console.log(`${row}, ${routes[`files/${row}`].length} bytes: ${['document', 'first', 'half', 'all', 'end'].map((what) => `${what} ${(median(all[what]) / 1000).toFixed(2)} s`).join(', ')}`);
for (const name of models) { const { bytes } = await todaysFile(load(name)); console.log(`${name}, today's design, ${bytes} bytes: ${(DELAY / 1000 + bytes / RATE).toFixed(2)} s until the last byte is there (computed), and then the kernel`); }
server.close();
