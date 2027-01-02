// What the contract tests and update.mjs read from the project's files and from the kernel that is installed. Needs Node.
import fs from 'node:fs';
import { names as storedNames } from './stored-names.mjs';
import { entryNames, kernelImports, kernelUses, reachesKernel } from './uses.mjs';

const SCOPE = '@commonplace-technologies/';
export const read = (file) => fs.readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const json = (file) => JSON.parse(read(file));
const packageOf = (entry) => entry.split('/').slice(0, 2).join('/');
const unique = (list) => [...new Set(list)];

/** The scripts of the application that get the kernel: { file: text }. */
export const sources = Object.fromEntries(
    fs
        .readdirSync(new URL('../../src/', import.meta.url), { recursive: true, encoding: 'utf8' })
        .map((file) => `src/${file.replaceAll('\\', '/')}`)
        .filter((file) => /\.[jt]s$/.test(file) && file !== 'src/packages.ts')
        .map((file) => [file, read(file)])
        .filter(([file, text]) => reachesKernel(file, text)),
);
/** What src/packages.ts takes from the kernel's packages. */
export const imports = kernelImports(read('src/packages.ts'));
const bundled = unique(imports.map((i) => packageOf(i.from)));

/** The file that Node takes for one key of a package's `exports`: none when the key is for types only, or blocked. */
const target = (to) =>
    typeof to === 'string'
        ? to
        : Object.entries(to ?? {})
              .filter(([condition]) => ['node', 'import', 'default'].includes(condition))
              .map(([, inner]) => target(inner))
              .find(Boolean);

/**
 * The exports of each entry of a package, as { entry: exports }. Files that are not JavaScript, such as the materials, are left out.
 * An entry that cannot be loaded, for example because it imports a package that is not installed, is in `failed` with the reason.
 */
export async function loadEntries(name, exported, load = (entry) => import(entry)) {
    const loaded = {},
        failed = {};
    for (const [at, to] of Object.entries(exported)) {
        if (at.includes('*') || !/\.[cm]?js$/.test(target(to) ?? '')) continue;
        const entry = name + at.slice(1);
        try {
            loaded[entry] = await load(entry);
        } catch (error) {
            failed[entry] = String(error?.message ?? error).split('\n')[0];
        }
    }
    return { loaded, failed };
}

const entries = {};
/** { entry: reason }, for the entries that cannot be loaded. */
export const failed = {};
for (const name of bundled) {
    const found = await loadEntries(name, json(`node_modules/${name}/package.json`).exports);
    Object.assign(entries, found.loaded);
    Object.assign(failed, found.failed);
}

/** The kernel as src/packages.ts exports it. A name that the packages no longer have is undefined, and a whole package that is gone is empty. */
export const kernelFrom = (found) =>
    Object.fromEntries(
        imports.map(({ from, name, as }) => [as, name === '*' ? (found[from] ?? {}) : found[from]?.[name]]),
    );
export const kernel = kernelFrom(entries);

/** { entry: [name] }, as stored-names.mjs keeps it, with null for an entry that cannot be loaded. */
export const currentNames = Object.fromEntries(
    [...Object.keys(entries), ...Object.keys(failed)]
        .sort()
        .map((entry) => [entry, entries[entry] ? entryNames(entry, entries[entry]) : null]),
);
const main = imports.find((i) => i.name === '*').from;
const gone = (storedNames[main] ?? []).filter((name) => !currentNames[main]?.includes(name));

/** The kernel names that each script uses. */
export const usesIn = Object.fromEntries(
    Object.entries(sources).map(([file, text]) => [file, kernelUses(text, imports, kernel.K, gone)]),
);
/** The kernel names that the application uses, and in the form of the stored list those and what src/packages.ts imports. */
export const uses = unique(Object.values(usesIn).flat()).sort();
export const usedNames = Object.fromEntries(
    unique(imports.map((i) => i.from)).map((from) => [
        from,
        imports.filter((i) => i.from === from).flatMap((i) => (i.name === '*' ? uses : [i.name])),
    ]),
);

/** Where the versions of the kernel's packages are written, for versionProblems(). */
export function versionPlaces() {
    const manifest = json('package.json'),
        lock = json('package-lock.json');
    const asked = (m) =>
        ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']
            .flatMap((kind) => Object.entries(m[kind] ?? {}))
            .filter(([name]) => name.startsWith(SCOPE));
    // a package can also be locked a second time, inside the folder of one that wants another version
    const locked = Object.entries(lock.packages)
        .map(([at, { version }]) => [at.split('node_modules/').at(-1), version])
        .filter(([name]) => name.startsWith(SCOPE));
    const installed = fs
        .readdirSync(new URL(`../../node_modules/${SCOPE}`, import.meta.url))
        .map((dir) => json(`node_modules/${SCOPE}${dir}/package.json`));
    const packages = unique([...bundled, ...asked(manifest).map(([name]) => name)]);
    return [
        { where: 'package.json', packages, versions: asked(manifest) },
        { where: 'package-lock.json', packages, versions: [...asked(lock.packages['']), ...locked] },
        { where: 'node_modules', packages, versions: installed.map(({ name, version }) => [name, version]) },
    ];
}
