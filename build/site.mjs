// The second stage of the build (D002): makes the folder Cloudflare Pages serves. It holds the scripts of the application,
// made from `src/`, the libraries that build/libraries.mjs left in `out/`, the static files, and nothing else (no tests or
// package files). Scripts and styles go to `assets/` and get a name from their content (build/names.mjs). The stamp of this
// build goes into the page, and `build.json` lists every file that is served with its hash. Run after `npm run build`.
import { build as bundle } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { librariesApart, OPTIONS, OUT } from './bundle.mjs';
import { LIBRARIES } from './library-list.mjs';
import { ASSETS, BLANK, blank, withHashes } from './names.mjs';

/** What is served as it stands, under a name that stays. `_headers` has a rule for each. */
const FILES = ['LICENSE', 'NOTICE', '_headers', '_redirects'],
    NOTICES = 'THIRD-PARTY-NOTICES.txt';
/** The pages keep their names too. They name the files below. */
const PAGES = ['index.html', '404.html'];
const STYLES = ['app.css', '404.css'];
/** The scripts that a page or a worker asks for by its address. Those made together share code in more files. */
const SCRIPTS = [
    { boot: 'src/hosts/browser/boot.ts', app: 'src/app.js' },
    // alone, because a file that it shared with the application would bring three.js into the worker
    { 'runner-worker': 'src/hosts/browser/runner-worker.js' },
];
const PLACE = '<p id="build">Development copy</p>';

const versionOf = (folder) => JSON.parse(readFileSync(`${folder}/package.json`, 'utf8')).version;

/** The full hash of the commit that is built, with "+changes" when the files differ from it. */
function commitOf() {
    try {
        return execFileSync('git', ['describe', '--always', '--abbrev=40', '--exclude=*', '--dirty=+changes'], {
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore'],
        }).trim();
    } catch {
        return process.env.CF_PAGES_COMMIT_SHA || 'unknown'; // what the host calls it, where the files came without their history
    }
}

/** What this build is (D006). It holds no time, so two builds of one commit are the same bytes. */
const stamp = {
    release: versionOf('.'),
    commit: commitOf(),
    kernel: versionOf('node_modules/@commonplace-technologies/kernel'),
};

/** Gives the application the version of the kernel, and not the rest of the file that holds it. */
const kernelVersion = {
    name: 'kernel-version',
    setup(build) {
        build.onResolve({ filter: /\/kernel\/package\.json$/ }, () => ({ path: 'version', namespace: 'kernel' }));
        build.onLoad({ filter: /./, namespace: 'kernel' }, () => ({
            contents: JSON.stringify({ version: stamp.kernel }),
            loader: 'json',
        }));
    },
};

/**
 * Stops at a name that a script takes from a library file and that is not in it, `default` included. Otherwise only the
 * browser would say so. What a script takes as a whole, `K` and `THREE`, holds names that this does not see.
 */
function checkNames(scripts) {
    const libraries = JSON.parse(readFileSync(`${OUT}/libraries.json`, 'utf8'));
    for (const { path: file, text } of scripts)
        for (const [, first, names, library] of text.matchAll(
            /\bimport(?: ([\w$]+),?)?(?:\{([^}]*)\}|\*as [\w$]+)? ?from"\.\/(\w+)\.[\w-]+\.js"/g,
        )) {
            const taken = names?.split(',').map((n) => n.split(' as ')[0]) ?? [];
            if (first) taken.push('default');
            for (const name of taken)
                if (library in LIBRARIES && !libraries[`${OUT}/${blank(`${library}.js`)}`].exports.includes(name))
                    throw new Error(
                        `${relative('.', file)}: ${library}.js has no ${name}. build/library-list.mjs says what is in it`,
                    );
        }
}

rmSync('dist', { recursive: true, force: true });
mkdirSync(`dist/${ASSETS}`, { recursive: true });

const results = await Promise.all(
    SCRIPTS.map((entryPoints) =>
        bundle({
            ...OPTIONS,
            entryPoints,
            outdir: `dist/${ASSETS}`,
            entryNames: `[name].${BLANK}`,
            chunkNames: `[name]-[hash].${BLANK}`,
            splitting: true, // what a part loads on demand gets a file of its own
            sourcemap: 'linked',
            plugins: [librariesApart(), kernelVersion],
        }),
    ),
);
const scripts = results.flatMap((r) => r.outputFiles);
checkNames(scripts);

const read = (/** @type {string} */ file) => readFileSync(file, 'utf8');
const unnamed = new Map(scripts.map((file) => [basename(file.path), file.text]));
for (const library of Object.keys(LIBRARIES).map((name) => blank(`${name}.js`)))
    unnamed.set(library, read(`${OUT}/${library}`));
for (const style of STYLES) unnamed.set(blank(style), read(style));
const { files: assets, named } = withHashes(unnamed);

const line = `Version ${stamp.release} (${stamp.commit.replace(/^([0-9a-f]{7})[0-9a-f]{33}/, '$1')}), kernel ${stamp.kernel}`;
/** A page with the names of its files, and the start page with the stamp. */
function pageOf(name) {
    const page = named(read(name));
    if (name !== 'index.html') return page;
    const parts = page.split(PLACE);
    if (parts.length !== 2) throw new Error(`index.html must hold ${PLACE} once: the build puts its stamp there`);
    return parts.join(
        `<p id="build" data-release="${stamp.release}" data-commit="${stamp.commit}" data-kernel="${stamp.kernel}">${line}</p>`,
    );
}

for (const file of FILES) cpSync(file, `dist/${file}`);
cpSync(`${OUT}/${NOTICES}`, `dist/${NOTICES}`);
for (const [name, content] of assets) writeFileSync(`dist/${ASSETS}/${name}`, content);
for (const page of PAGES) writeFileSync(`dist/${page}`, pageOf(page));
// The build record of the application: what each script exports, and what is in it with how many bytes.
writeFileSync(
    `${OUT}/application.json`,
    `${named(JSON.stringify(Object.assign({}, ...results.map((r) => r.metafile.outputs)), null, 2))}\n`,
);

// The host reads `_headers` and `_redirects`, and serves neither.
const files = readdirSync('dist', { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && !f.name.startsWith('_'))
    .map((f) => relative('dist', join(f.parentPath, f.name)))
    .sort()
    .map((path) => {
        const content = readFileSync(`dist/${path}`);
        return { path, sha256: createHash('sha256').update(content).digest('hex'), bytes: content.length };
    });
writeFileSync('dist/build.json', `${JSON.stringify({ product: 'plumbline', ...stamp, files }, null, 2)}\n`);
console.log(`dist/: ${[...files.map((f) => f.path), 'build.json'].join(', ')}\n${line}`);
