// Assembles the folder Cloudflare Pages serves: the app's static files and
// nothing else (no tests, sources or package files), with the stamp of this
// build in the page. Run after `npm run build`.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const FILES = ['index.html', 'app.js', 'vendor.js', 'vendor.js.LEGAL.txt', 'THIRD-PARTY-NOTICES.txt', '404.html', '404.css', '_headers', '_redirects'];
const PLACE = '<p id="build">Development copy</p>';

const versionOf = (folder) => JSON.parse(readFileSync(`${folder}/package.json`, 'utf8')).version;

/** The full hash of the commit that is built, with "+changes" when the files differ from it. */
function commitOf() {
    try {
        return execFileSync('git', ['describe', '--always', '--abbrev=40', '--exclude=*', '--dirty=+changes'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    } catch {
        return process.env.CF_PAGES_COMMIT_SHA || 'unknown';   // what the host calls it, where the files came without their history
    }
}

/** What this build is (D006). It holds no time, so two builds of one commit are the same bytes. */
const build = { release: versionOf('.'), commit: commitOf(), kernel: versionOf('node_modules/@commonplace-technologies/kernel') };

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
for (const f of FILES) cpSync(f, `dist/${f}`);

const page = readFileSync('index.html', 'utf8').split(PLACE);
if (page.length !== 2) throw new Error(`index.html must hold ${PLACE} once: the build puts its stamp there`);
const line = `Version ${build.release} (${build.commit.replace(/^([0-9a-f]{7})[0-9a-f]{33}/, '$1')}), kernel ${build.kernel}`;
writeFileSync('dist/index.html', page.join(`<p id="build" data-release="${build.release}" data-commit="${build.commit}" data-kernel="${build.kernel}">${line}</p>`));
console.log(`dist/: ${FILES.join(', ')}\n${line}`);
