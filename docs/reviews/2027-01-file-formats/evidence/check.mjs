// Is the form exact? Every model through the file and through its text, with Object.is; its display parts against the kernel; its
// records against reader.py; its CBOR against cborg and cbor2; and the same again in browsers. Refusals are in refuse.mjs.
// Run: PLUMBLINE=.. MODELS=.. [ONLY=<model>,..] node check.mjs [node|python|browsers <engine> ...|libraries <folder with cborg and cbor2>]
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { read, write } from './archive.mjs';
import { browse, serve } from './browser.mjs';
import { decode, encode } from './cbor.mjs';
import { matches, unpackDisplay } from './display.mjs';
import { STAMPS, fileOf, frameOf, makeFile } from './files.mjs';
import { load, saved } from './models.mjs';
import { differs } from './page.mjs';
import { pack, unpack } from './tables.mjs';
import { fromText, toText } from './text.mjs';

/** The made models to check: all, or those that ONLY names, as in ONLY=shapes,mixed. */
const MADE = ['shapes', 'mixed', 'house', 'house-sessions', 'building', 'building-sessions'].filter((name) => !process.env.ONLY || process.env.ONLY.split(',').includes(name));
/** Those without Building, for the two parts that take long. */
const SMALLER = MADE.filter((name) => !name.startsWith('building'));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const hasMinusZero = (v) => Object.is(v, -0) || (v !== null && typeof v === 'object' && Object.values(v).some(hasMinusZero));
let failed = 0;
const say = (good, ...words) => { if (!good) failed++; console.log(good ? 'good' : 'BAD ', ...words); };
/** The same record with the members of every map in another order. */
const turned = (v) => (Array.isArray(v) ? v.map(turned) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).reverse().map(([name, x]) => [name, turned(x)])) : v);

const parts = {
    async node() {
        const models = [...(await saved()), ...MADE.map(load)];
        let contents = 0, drawings = 0, files = 0;
        for (const model of models) {
            const bytes = model.source ? await makeFile(model) : await fileOf(model.name), file = await read(bytes, { kernel: '0.2.2' }), wrong = [];
            const same = (what, found) => { if (found) wrong.push(`${what} ${found}`); };
            same('document', differs(model.document, file.document)); same('contents', differs(model.contents, file.contents));
            same('assets', differs(model.assets, file.assets)); same('others', differs(model.others ?? [], file.others)); same('ext', differs(model.ext ?? {}, file.ext));
            if (model.thumbnail && Buffer.compare(model.thumbnail, file.thumbnail)) wrong.push('thumbnail');
            const again = await write(file);
            if (Buffer.compare(Buffer.concat(again.parts), bytes)) wrong.push('another file when written again');
            const kept = new Map(), [label0] = Object.keys(file.contents);
            await write(file, kept); kept.delete(label0);
            if (Buffer.compare(Buffer.concat((await write(file, kept)).parts), bytes)) wrong.push('another file when most entries are kept');
            const twin = fromText(toText(file)), fromTwin = await write(twin);
            same('document of the text', differs(model.document, twin.document)); same('contents of the text', differs(model.contents, twin.contents));
            if (fromTwin.sha256 !== again.sha256) wrong.push('another hash by way of the text');
            if (toText(await read(new Uint8Array(Buffer.concat(fromTwin.parts)))) !== toText(file)) wrong.push('another text by way of the text');
            for (const [label, content] of Object.entries(model.contents)) {
                if (sha256(encode(pack(content))) !== sha256(encode(pack(turned(content))))) wrong.push(`${label}: the order of members changes the bytes`);
                const part = file.displays[label];
                if (!part || !matches(unpackDisplay(part, file.contents[label].mesh), await frameOf(content), content.mesh)) wrong.push(`${label} is drawn in another way`); else drawings++;
                contents++;
            }
            files++;
            if (wrong.length || !model.source) say(!wrong.length, model.name, bytes.length, 'bytes', ...wrong.slice(0, 5));
        }
        say(!failed, files, 'files with', contents, 'contents, each value the same through the file and the text, and the same hashes;', drawings, 'display parts like the drawing of the kernel');
    },
    /** reader.py against ours. Both hash a record as a type and a value, one after the other, so that no number becomes text. */
    async python() {
        const four = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
        const plain = (v, out = []) => {
            if (v === null || typeof v === 'boolean') out.push(Buffer.from(v === null ? 'n' : v ? 't' : 'f'));
            else if (typeof v === 'number') { const b = Buffer.from('d--------'); b.writeDoubleBE(v, 1); out.push(b); }
            else if (typeof v === 'string') { const text = Buffer.from(v); out.push(Buffer.from('s'), four(text.length), text); }
            else if (Array.isArray(v)) { out.push(Buffer.from('l'), four(v.length)); for (const x of v) plain(x, out); }
            else { const names = Object.keys(v).sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b))); out.push(Buffer.from('m'), four(names.length)); for (const name of names) { plain(name, out); plain(v[name], out); } }
            return out;
        };
        const hash = (record) => sha256(Buffer.concat(plain(record))), dir = `${process.env.MODELS}/files/reader`, wrong = [];
        fs.mkdirSync(dir, { recursive: true });
        let records = 0, drawings = 0, farthest = 0, turnedMost = 0;
        for (const model of [...(await saved()), ...SMALLER.map(load)]) {
            const bytes = model.source ? await makeFile(model) : await fileOf(model.name), file = await read(bytes), path = `${dir}/file`;
            fs.writeFileSync(path, bytes);
            const { stdout, stderr, status } = spawnSync('python3', ['-I', `${import.meta.dirname}/reader.py`, path], { maxBuffer: 2 ** 30 });
            if (status) { wrong.push(`${model.name}: ${String(stderr).slice(-200)}`); continue; }
            const theirs = JSON.parse(stdout);
            for (const [name, record] of [['document', file.document], ...Object.entries(file.contents).map(([label, c]) => [`content/${label}`, c])]) if (theirs[name] === hash(record)) records++; else wrong.push(`${model.name} ${name}`);
            for (const [label, part] of Object.entries(file.displays)) {
                const { mesh } = file.contents[label], ours = unpackDisplay(part, mesh), { faces, edges } = theirs[`display/${label}`];
                ours.faces.forEach((place, i) => faces[mesh.faces[place].id].forEach(([point, normal], k) => { const v = 3 * ours.corners[ours.starts[i] + k]; for (let c = 0; c < 3; c++) { farthest = Math.max(farthest, Math.abs(ours.positions[v + c] - Math.fround(point[c]))); turnedMost = Math.max(turnedMost, Math.abs(ours.normals[v + c] - normal[c])); } }));
                edges.forEach(([id, soft, points], i) => { if (id !== mesh.halfEdges[ours.edges[i]].id || soft !== !!ours.soft[i] || points.length !== ours.pointStarts[i + 1] - ours.pointStarts[i]) wrong.push(`${model.name} ${label} ${id}`); points.flat().forEach((x, k) => { farthest = Math.max(farthest, Math.abs(x - ours.points[3 * ours.pointStarts[i] + k])); }); });
                drawings++;
            }
        }
        fs.rmSync(dir, { recursive: true });
        say(!wrong.length && farthest < 1e-6 && turnedMost < 2e-4, `reader.py: ${records} records and ${drawings} display parts as ours. Points differ by ${farthest.toExponential(1)} m at most, normals by ${turnedMost.toExponential(1)}`, ...wrong.slice(0, 5));
    },
    async browsers(engines) {
        const routes = {}, hashes = {};
        for (const name of MADE) { const model = load(name); routes[`files/${name}`] = await fileOf(name); routes[`texts/${name}`] = () => toText({ ...model, ...STAMPS }); }
        const server = await serve(routes);
        for (const engine of engines) for (const name of MADE) {
            hashes[name] ??= await (async () => { const file = await read(await fileOf(name)); return { hash: (await write(file)).sha256, text: sha256(toText(file)), contents: Object.keys(file.contents).length }; })();
            const b = await browse(engine, server.address), want = hashes[name];
            if (name === MADE[0]) console.log(engine, b.version, 'refuses bytes behind a deflate stream by itself:', await b.run('strict'));
            const got = await b.run('exact', { name, draw: true });
            say(!got.differs && got.hash === want.hash && got.hashOfTwin === want.hash && got.text === want.text && got.drawn === want.contents, engine, b.version, name, got.differs ?? '', `same records, hashes and text; ${got.drawn} of ${want.contents} display parts right, ${got.drawnAlike} with the same bytes; file ${got.sameFile ? 'with the same bytes' : `of ${got.bytes} bytes, packed in another way`}`);
            await b.close();
        }
        server.close();
    },
    /** Do others write and read the same CBOR? cborg and cbor2 are not part of the application: give the folder that holds them. */
    async libraries([folder]) {
        const cborg = await import(`${folder}/cborg/cborg.js`), cbor2 = await import(`${folder}/cbor2/lib/index.js`), { cdeDecodeOptions, cdeEncodeOptions } = cbor2;
        const sides = {
            cborg: { encode: (v) => cborg.encode(v, cborg.rfc8949EncodeOptions), decode: (b) => cborg.decode(b, { strict: true }) },
            cbor2: { encode: (v) => cbor2.encode(v, { ...cdeEncodeOptions, collapseBigInts: true }), decode: (b) => cbor2.decode(b, cdeDecodeOptions) },
        };
        const entries = [];
        for (const model of [...(await saved()), ...SMALLER.map(load)]) for (const record of [model.document, ...Object.values(model.contents)]) entries.push(encode(pack(record)));
        for (const [name, side] of Object.entries(sides)) {
            let same = 0, readAlike = 0, known = 0, why = '';
            for (const bytes of entries) {
                const form = decode(bytes);
                try { if (!Buffer.compare(side.encode(form), bytes)) same++; else if (hasMinusZero(form)) known++; else why ||= 'wrote other bytes'; } catch (e) { why ||= e.message; }
                try { if (!differs(unpack(side.decode(bytes)), unpack(form))) readAlike++; else why ||= 'read another value'; } catch (e) { why ||= e.message; }
            }
            say(same + known === entries.length && readAlike === entries.length, `${name}: writes ${same} and reads ${readAlike} of ${entries.length} entries as we do`, known ? `(the other ${known} hold -0)` : '', why);
        }
    },
};
const [what = 'node', ...rest] = process.argv.slice(2);
await parts[what](rest);
process.exit(failed ? 1 : 0);
