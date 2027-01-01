// Makes the folder that the worker trial is served from: node worker/bundle.mjs
// The site's policy forbids `eval`, with which tests/core/seam.mjs runs the sections of app.js that need no page. So their
// text becomes a module of its own here, and the seam takes them from it.
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';
import { wantedSections } from '../../../../../tests/core/seam.mjs';
import { K } from '../../../../../vendor.js';
import { SIZES } from '../shapes.mjs';

const ROOT = path.join(import.meta.dirname, '../../../../..');
export const SITE = path.join(ROOT, 'test-results/read-model-spike');

/** Replaces a text that must be there once. */
function swap(text, was, is) {
    if (text.split(was).length !== 2) throw new Error(`Not there once: ${was}`);
    return text.replace(was, () => is);
}
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const seam = fs.readFileSync(path.join(ROOT, 'tests/core/seam.mjs'), 'utf8');
const sections = {
    name: 'sections of app.js',
    setup(b) {
        b.onResolve({ filter: /vendor\.js$/ }, () => ({ path: './vendor.js', external: true }));
        b.onResolve({ filter: /^sections$/ }, () => ({ path: 'sections', namespace: 'made' }));
        b.onLoad({ filter: /.*/, namespace: 'made' }, () => {
            const imports = app.match(/^import [^;]*;$/gm).join('\n');
            const names = /const NAMES = \[([^\]]*)\]/.exec(seam)[1].replaceAll("'", '');
            const body = wantedSections(swap(app, '    onDocument.shown(!failed.length);\n', '    onDocument.shown(!failed.length); globalThis.shown(doc);\n')).join('\n');
            return { contents: `${imports}\nexport function load(_, { console, reportError, setStatus, clearPreview, syncView }) { const BUILD = null;\n${body}\nreturn { ${names} }; }`, resolveDir: ROOT };
        });
        b.onLoad({ filter: /tests\/core\/seam\.mjs$/ }, () => {
            let text = swap(seam, "import fs from 'node:fs';", '');
            text = swap(text, "import vm from 'node:vm';", "import { load } from 'sections';");
            text = swap(text, "fs.readFileSync(APP, 'utf8')", "''");
            text = swap(text, 'function load(source, page) {', 'function loadInNode(source, page) {\nconst vm = null;');
            return { contents: text, loader: 'js' };
        });
    },
};

fs.rmSync(SITE, { recursive: true, force: true });
fs.mkdirSync(path.join(SITE, 'models'), { recursive: true });
await build({
    entryPoints: ['worker.js', 'core.js', 'page.js'].map((f) => path.join(import.meta.dirname, f)),
    outdir: SITE, bundle: true, splitting: true, format: 'esm', target: 'es2022', plugins: [sections], logLevel: 'warning',
});
for (const f of ['vendor.js', '_headers']) fs.copyFileSync(path.join(ROOT, f), path.join(SITE, f));
fs.copyFileSync(path.join(import.meta.dirname, 'page.html'), path.join(SITE, 'index.html'));
await K.loadKernel();
for (const [name, draw] of Object.entries(SIZES)) {
    const model = new K.Model();
    await draw(K, model);
    const { format, formatVersion, mesh } = K.saveModel(model);
    fs.writeFileSync(path.join(SITE, 'models', `${name}.json`), JSON.stringify({ format, formatVersion, mesh }));
    console.log(name, JSON.stringify(K.query(model).counts()));
}
