// Turns the test models into files, with the display parts that the kernel gives, for the scripts that check and measure.
// A file is made once and kept in MODELS/files. Run to make them anew: PLUMBLINE=.. MODELS=.. node files.mjs <model> ...
import fs from 'node:fs';
import { write } from './archive.mjs';
import { packDisplay } from './display.mjs';
import { kernel, load } from './models.mjs';

export const STAMPS = { schema: 2, requires: { read: 2, write: 2, kernel: '0.2.2' }, generator: { name: 'the trial of the file format' } };
const DIR = `${process.env.MODELS}/files`;
/** What the kernel draws for a content. */
export async function frameOf(content) {
    const K = await kernel(), loaded = K.loadModel({ format: 'commonplace-kernel-mesh', formatVersion: content.kernelFormat, mesh: content.mesh }, { tolerances: 'keep' });
    if (!loaded.ok) throw Error(JSON.stringify(loaded.error));
    return K.tessellate(loaded.model).frame({ curvature: false, faceDebug: false });
}
export async function displaysOf({ contents }) {
    const displays = {};
    for (const label in contents) displays[label] = packDisplay(contents[label].mesh, await frameOf(contents[label])) ?? undefined;
    return displays;
}
/** The bytes of a file for a model. */
export const makeFile = async (model) => new Uint8Array(Buffer.concat((await write({ ...model, ...STAMPS, displays: await displaysOf(model) })).parts));
/** The same for a model in MODELS, by its name. */
export async function fileOf(name, anew = false) {
    const path = `${DIR}/${name}.plumbline`;
    if (anew || !fs.existsSync(path)) {
        fs.mkdirSync(DIR, { recursive: true });
        fs.writeFileSync(path, await makeFile(load(name)));
    }
    return new Uint8Array(fs.readFileSync(path));
}
if (process.argv[1] === import.meta.filename) for (const name of process.argv.slice(2)) console.log(name, (await fileOf(name, true)).length, 'bytes');
