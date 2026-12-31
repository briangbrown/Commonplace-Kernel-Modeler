// The files that the reader's tests share: real ones that must open for good, and hand-made ones that it refuses.
import { mkdtempSync, readdirSync, readFileSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const here = (name) => path.join(import.meta.dirname, name),
    json = (name) => JSON.parse(readFileSync(here(name), 'utf8'));
const listed = (folder, files) =>
    Object.entries(files).map(([name, expected]) => ({ name, path: here(`${folder}/${name}`), ...expected }));

/**
 * Files that a release wrote, with what it showed of them: its counts, volumes in cubic meters, names, and faces by paint.
 * They are frozen. Add a file for a new release, and never change one: people have such files.
 */
export const frozen = listed('v1', json('v1/manifest.json').files);
/** Documents with one thing wrong, with the code and the data of their refusal. */
export const refused = listed('refused', json('refused/manifest.json'));
/** The names in a folder that its manifest does not list. */
export const unlisted = (folder, files) =>
    readdirSync(here(folder)).filter((f) => f !== 'manifest.json' && !files.some((x) => x.name === f));

const empty =
    '{"mesh":{"format":"commonplace-kernel-mesh","formatVersion":"2026-05-06","mesh":{"vertices":[],"halfEdges":[],"faces":[]}},"colors":[]';
const list = (n, item) => Array.from({ length: n }, (_, i) => item(i)).join();
/** The text of a document with so many empty groups, and so many placements of the first one. */
export const documentOf = (groups, placements) =>
    `{"app":"plumbline","version":1,"units":"m","root":${empty}},`
    + `"defs":[${list(groups, (i) => `${empty},"id":"d${i}","name":"Group"}`)}],`
    + `"insts":[${list(placements, (i) => `{"id":"i${i}","defId":"d0","matrix":[1,0,0,0,0,1,0,0,0,0,1,0,${i},0,0,1]}`)}]}`;

/** Makes the files that are past a limit only by their size, which the repository does not keep: like `refused`, with `remove()`. */
export function oversized() {
    const folder = mkdtempSync(path.join(tmpdir(), 'plumbline-limits-')),
        made = [];
    const add = (name, limit, most, write) => {
        const at = path.join(folder, name);
        write(at);
        made.push({ name, path: at, code: 'file.too-large', data: { limit, most } });
    };
    add('bytes.json', 'bytes', 2 ** 27, (at) => {
        writeFileSync(at, '{"app":"plumbline"');
        truncateSync(at, 2 ** 27 + 1);
    });
    add('groups.json', 'definitions', 10_000, (at) => writeFileSync(at, documentOf(10_001, 1)));
    add('placements.json', 'instances', 100_000, (at) => writeFileSync(at, documentOf(1, 100_001)));
    return Object.assign(made, { remove: () => rmSync(folder, { recursive: true, force: true }) });
}
