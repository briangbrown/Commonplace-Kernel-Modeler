// A model in the design before this trial (D011 of 1 January 2027), to compare with: an archive with an entry of sorted JSON for each
// definition, all deflated, and a manifest that lists them. For sizes.mjs, times.mjs and stream.mjs.
import { entryOf, sha256, toHex, zip } from './archive.mjs';
import { STAMPS } from './files.mjs';
import { inline, lines } from './text.mjs';

const utf8 = (text) => new TextEncoder().encode(text), sum = (list) => list.reduce((a, b) => a + b, 0);
export async function todaysFile({ document, contents, assets = {}, thumbnail }) {
    const entries = [['document.json', utf8(inline(document))], ...Object.entries(document.definitions).map(([id, d]) => [`definitions/${id}.json`, utf8(inline(contents[d.version]))])], list = [];
    for (const [path, bytes] of entries) list.push({ path, role: 'record', sha256: toHex(await sha256(bytes)) });
    const all = [await entryOf('manifest.json', utf8(lines({ format: 'plumbline', ...STAMPS, entries: list }, (v) => lines(v)))), ...(await Promise.all(entries.map(([path, bytes]) => entryOf(path, bytes))))];
    for (const name in assets) all.push(await entryOf(`assets/${name}`, assets[name]));
    if (thumbnail) all.push(await entryOf('thumbnail.png', thumbnail, false));
    return { bytes: sum(zip(all).map((part) => part.length)), entries: all, plain: sum(entries.map(([, b]) => b.length)) };
}
