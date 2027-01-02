// How long opening and saving take in a fresh browser, and how much memory. Medians, with the least and the most in brackets.
// Run on a quiet computer: PLUMBLINE=.. MODELS=.. node times.mjs <chromium|firefox|webkit> <open|kernel|save|memory> [runs] [model ...]
import fs from 'node:fs';
import os from 'node:os';
import { inflateRawSync } from 'node:zlib';
import { browse, fresh, median, serve } from './browser.mjs';
import { fileOf } from './files.mjs';
import { load } from './models.mjs';
import { todaysFile } from './today.mjs';

const [engine = 'chromium', part = 'open', runs = 7, ...names] = process.argv.slice(2), models = names.length ? names : ['house-sessions', 'building-sessions'];
/** Today's design as the page takes it: the number of entries, the packed and plain length of each, and the packed bytes. */
async function frame(name) {
    const entries = (await todaysFile(load(name))).entries.filter((e) => e.method && e.path !== 'manifest.json'), head = Buffer.alloc(4 + 8 * entries.length);
    head.writeUInt32LE(entries.length);
    entries.forEach((e, i) => { head.writeUInt32LE(e.packed.length, 4 + 8 * i); head.writeUInt32LE(e.size, 8 + 8 * i); });
    JSON.parse(inflateRawSync(entries[0].packed)); // the document record comes first
    return Buffer.concat([head, ...entries.map((e) => e.packed)]);
}
const routes = {};
for (const name of models) { routes[`files/${name}`] = await fileOf(name); if (part === 'open') routes[`today/${name}`] = await frame(name); }
const server = await serve(routes), times = new Map();
const note = (row, ms) => { if (!times.has(row)) times.set(row, {}); const all = times.get(row); for (const what in ms) (all[what] ??= []).push(ms[what]); };
/** The peak of the memory of the process that grew most: resident bytes, below this process. */
function peak() {
    const parents = new Map(), most = [];
    for (const id of fs.readdirSync('/proc').filter((f) => /^\d+$/.test(f))) try { const text = fs.readFileSync(`/proc/${id}/status`, 'utf8'); parents.set(+id, +/PPid:\s+(\d+)/.exec(text)[1]); most.push([+id, +(/VmHWM:\s+(\d+)/.exec(text)?.[1] ?? 0) / 1024]); } catch { /* it ended */ }
    const below = (id) => { for (let n = 0; id > 1 && n < 20; n++, id = parents.get(id)) if (parents.get(id) === process.pid) return true; return false; };
    return Math.max(...most.filter(([id]) => below(id)).map(([, mb]) => mb));
}
const parts = {
    async open() {
        for (const name of models) for (const from of ['blob', 'server']) {
            note(`${name}, ${from}, new`, (await fresh(engine, server.address, 'open', { name, from })).ms);
            note(`${name}, ${from}, new, records only`, (await fresh(engine, server.address, 'open', { name, from, draw: false })).ms);
            note(`${name}, ${from}, today, records only`, (await fresh(engine, server.address, 'today', { name, from })).ms);
        }
    },
    async kernel() { for (const name of models) note(name, (await fresh(engine, server.address, 'kernel', { name })).ms); },
    async save() { for (const name of models) { const { ms, faces } = await fresh(engine, server.address, 'save', { name }); note(`${name} (small: ${faces[0]} faces, large: ${faces[1]})`, ms); } },
    async memory() {
        for (const [what, task, args] of [['a page that does nothing', 'nothing', {}], ...models.flatMap((name) => [[`${name}, new, all drawings ready`, 'open', { name, from: 'blob' }], [`${name}, new, records only`, 'open', { name, from: 'blob', draw: false }]])]) {
            const b = await browse(engine, server.address);
            await b.run(task, args);
            note(what, { MB: peak() });
            await b.close();
        }
    },
};
const before = os.loadavg()[0];
for (let i = 0; i < +runs; i++) await parts[part]();
console.log(`${engine}, ${part}, ${runs} runs, each in a new browser; load ${before.toFixed(1)} before and ${os.loadavg()[0].toFixed(1)} after`);
for (const [row, all] of times) console.log(`${row}: ${Object.entries(all).map(([what, list]) => `${what} ${median(list).toFixed(0)} (${Math.min(...list).toFixed(0)}-${Math.max(...list).toFixed(0)})`).join(', ')}`);
server.close();
