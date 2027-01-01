// What a saved file holds, as tests/fixtures/v1/manifest.json lists it.
// `node tests/fixtures/describe.mjs <file>` prints the entry of a new file, to add to that list with what "holds" says in words.
// Look at the numbers before you add them: they become what every later release must show.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import * as K from '@commonplace-technologies/kernel';
import { z } from '../../src/base/schema/library.js';
import { LIMITS, read } from '../../src/core/formats/read.js';

const { version: kernel } = JSON.parse(
    fs.readFileSync(
        new URL('../../node_modules/@commonplace-technologies/kernel/package.json', import.meta.url),
        'utf8',
    ),
);
/** What the strict reader needs beside a file, with the installed kernel. */
export const options = { limits: LIMITS, z, geometry: { kernel, loadModel: K.loadModel, validate: K.validate } };

/** One definition that was read. */
export function described({ id = 'root', name = 'Model', model, colors }) {
    const q = K.query(model),
        n = q.counts(),
        bodies = q.bodies(),
        solids = bodies.filter((b) => b.closed).length,
        paint = {};
    for (const face of q.faceIds()) if (colors.has(face)) paint[colors.get(face)] = (paint[colors.get(face)] ?? 0) + 1;
    return {
        id,
        name,
        faces: n.faceCount,
        edges: n.edgeCount,
        vertices: n.vertexCount,
        solids,
        open: bodies.length - solids,
        volume: q.massProperties()?.volume ?? null,
        paint,
    };
}

export const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

/** The entry of a file, as text. The kernel in it is the one that wrote the file, which the installed one may have replaced since. */
export async function entry(file) {
    await K.loadKernel();
    const r = await read(await fs.openAsBlob(file), options);
    if (!r.ok) throw new Error(JSON.stringify(r.error));
    const { units, root, defs, insts } = r.value.document,
        { generator } = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!generator?.kernel)
        throw new Error(
            `${path.basename(file)} does not say which kernel wrote it. Save the file with the built site, which \`npm run serve\` serves.`,
        );
    const members = {
        holds: '',
        sha256: sha256(file),
        kernel: generator.kernel,
        units,
        placed: insts.length,
        notices: r.notices.map((n) => n.code),
    };
    const lines = Object.entries(members).map(([key, value]) => `   ${JSON.stringify(key)}: ${JSON.stringify(value)},`),
        definitions = [root, ...defs].map((d) => `     ${JSON.stringify(described(d))}`);
    return `  ${JSON.stringify(path.basename(file))}: {\n${lines.join('\n')}\n   "definitions": [\n${definitions.join(',\n')}\n   ]\n  }`;
}
if (process.argv[1] === import.meta.filename) console.log(await entry(process.argv[2]));
