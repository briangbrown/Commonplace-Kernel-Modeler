// The site as it is deployed: every file it names is there, and what each address opens.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LIBRARIES } from '../build/library-list.mjs';
import { fileNamed, plain } from '../build/names.mjs';
import { rulesOf } from '../build/serve.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PRODUCTION = 'https://cpk-model.pages.dev';
// The project's own build commands, run in folders of their own: a test never writes into the project.
const folders = [];
after(() => {
  for (const dir of folders) fs.rmSync(dir, { recursive: true, force: true });
});
const folder = () => {
  folders.push(fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-build-')));
  return folders.at(-1);
};
const run = (script, cwd, env = {}) =>
  spawnSync('npm', ['run', script], { cwd, encoding: 'utf8', env: { ...process.env, ...env } });

// `npm run build:site` as the host runs it: in a folder of its own, with the source files alone and in one commit.
// What the build writes is left out, so that an old file cannot pass for a new one.
const LEFT_OUT = new Set(['.git', '.github', 'dist', 'docs', 'node_modules', 'out', 'test-results', 'tests']);
const WHEN = '2027-01-01T00:00:00Z'; // so that the same files make the same commit
const gitIn =
  (cwd) =>
  (...args) =>
    execFileSync(
      'git',
      ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args],
      { cwd, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_DATE: WHEN, GIT_COMMITTER_DATE: WHEN } },
    ).trim();
/** Builds the site in `dir`, a folder that is not there yet or is empty. */
function buildSite(dir, env) {
  fs.mkdirSync(dir, { recursive: true });
  for (const name of fs.readdirSync(root))
    if (!LEFT_OUT.has(name)) fs.cpSync(path.join(root, name), path.join(dir, name), { recursive: true });
  const git = gitIn(dir);
  git('init', '--quiet');
  git('add', '--all');
  git('commit', '--quiet', '--message', 'The source files');
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(dir, 'node_modules'));
  const { status, stderr } = run('build:site', dir, env);
  assert.equal(status, 0, stderr);
}
const site = folder();
buildSite(site);
const git = gitIn(site),
  commit = git('rev-parse', 'HEAD');
const read = (file) => fs.readFileSync(path.join(site, 'dist', file), 'utf8');
/** Where the site has the file that is called so without its hash. */
const at = (name) => fileNamed(path.join(site, 'dist'), name);
const listed = (dist = path.join(site, 'dist')) =>
  JSON.parse(fs.readFileSync(path.join(dist, 'build.json'), 'utf8')).files.map((f) => f.path);
/** What the build noted of each script of the application, by its plain name. */
const made = () =>
  Object.fromEntries(
    Object.entries(JSON.parse(fs.readFileSync(path.join(site, 'out/application.json'), 'utf8'))).map(
      ([file, output]) => [plain(file.replace(/^dist\//, '')), output],
    ),
  );

test('every file that the pages and scripts name is deployed', () => {
  const named = [];
  for (const page of ['index.html', '404.html'])
    for (const [, url] of read(page).matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g))
      if (!url.startsWith('data:')) named.push(url);
  const scripts = [at('boot.js')]; // and every file that one of them imports
  for (const script of scripts)
    for (const [, url] of read(script).matchAll(
      /\b(?:(?:import|export)[\w\s$,*{}]*from|import\(?|new Worker\(new URL\()"(\.[^"]+)"/g,
    )) {
      const file = path.posix.join(path.posix.dirname(script), url);
      named.push(file);
      if (!scripts.includes(file)) {
        assert.ok(fs.existsSync(path.join(site, 'dist', file)), `${file} is imported but not in dist/`);
        scripts.push(file);
      }
    }
  const names = named.map((url) => plain(path.posix.join('.', url).replace(/^\//, '')));
  for (const name of ['404.css', 'app.css', 'boot.js', 'app.js', 'kernel.js', 'three.js', 'zod.js', 'runner-worker.js'])
    assert.ok(names.includes(name), `${name}: ${named.join(' ')}`);
  for (const url of named) assert.ok(fs.existsSync(path.join(site, 'dist', url)), `${url} is named but not in dist/`);
});

test('the first script needs no other, so that it can say that one is missing (D006)', () => {
  assert.deepEqual(
    made()['boot.js'].imports.map(({ path: file, kind }) => [file, kind]),
    [[`dist/${at('app.js')}`, 'dynamic-import']],
  );
});

test('the page asks at once for every script that the application needs to start, and for no other (D006)', () => {
  const needed = [at('app.js')]; // and all that one of them imports before it runs
  for (const script of needed)
    for (const [, name] of read(script).matchAll(/\b(?:import|export)\b[\w\s$,*{}]*(?:from)?"\.\/([^"]+)"/g))
      if (!needed.includes(`assets/${name}`)) needed.push(`assets/${name}`);
  const preloaded = [...read('index.html').matchAll(/<link rel="modulepreload" href="\.\/([^"]+)">/g)].map((m) => m[1]);
  assert.deepEqual(preloaded.sort(), needed.sort());
  assert.deepEqual(needed.map(plain).sort(), ['app.js', 'kernel.js', 'three.js', 'zod.js']);
});

// A change here is a decision about security: an exception gets a decision record (D008).
const HEADERS = `/*
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  Cross-Origin-Opener-Policy: same-origin
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), hid=(), bluetooth=(), midi=()
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Cache-Control: no-cache
/assets/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
/assets/runner-worker.*
  Content-Security-Policy: default-src 'none'; script-src 'self'
`;

test('the site sends these headers, and no others, with every response (D008)', () => {
  assert.equal(read('_headers').replace(/^(#.*)?\n/gm, ''), HEADERS);
});

test('the page carries the policy of the headers, before it loads anything (D008)', () => {
  const [, sent] = /^ {2}Content-Security-Policy: (.+)$/m.exec(read('_headers')) ?? [];
  // The browser must meet it as the second element of the head: anything above it loads without it, and inside a comment or
  // another element it has no effect.
  const [, copy] =
    /^<!doctype html>\s*<html lang="en">\s*<head>\s*<meta charset="utf-8">\s*<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(
      read('index.html').replace(/<!--[\s\S]*?-->/g, ''),
    ) ?? [];
  assert.ok(sent && copy, 'both are there, and the copy is the first thing after the encoding');
  // a <meta> element cannot hold this rule, and a browser would complain about it
  assert.equal(`${copy}; frame-ancestors 'none'`, sent);
});

test('the worker of the runner gets the policy of the page and its own, and no other address does (D008)', () => {
  const { headersAt } = rulesOf(path.join(site, 'dist')),
    policyOf = (address) => headersAt(address)['content-security-policy'];
  const workers = [at('runner-worker.js'), `${at('runner-worker.js')}.map`];
  for (const worker of workers)
    assert.equal(
      policyOf(`/${worker}`),
      `${policyOf('/')}, default-src 'none'; script-src 'self'`,
      `${worker}: as the host joins them, and a browser keeps to both`,
    );
  for (const file of listed()) if (!workers.includes(file)) assert.equal(policyOf(`/${file}`), policyOf('/'), file);
});

test('a browser keeps a file with a hash in its name for good, and asks each time about any other (D006)', () => {
  const { headersAt } = rulesOf(path.join(site, 'dist')),
    kept = (file) => headersAt(`/${file}`)['cache-control'];
  const hashed = listed().filter((file) => file.startsWith('assets/'));
  for (const file of hashed) {
    assert.match(file, /^assets\/[\w-]+\.[0-9a-f]{12}\.(?:css|js|js\.map)$/);
    assert.equal(kept(file), 'public, max-age=31536000, immutable', file);
  }
  const fixed = ['', 'build.json', ...listed().filter((file) => !hashed.includes(file))];
  assert.deepEqual(fixed, ['', 'build.json', '404.html', 'LICENSE', 'NOTICE', 'THIRD-PARTY-NOTICES.txt', 'index.html']);
  for (const file of fixed) assert.equal(kept(file), 'no-cache', file);
});

test('no server code answers in place of the files, because the host sends none of the headers with it (ADR-0003)', () => {
  // the host runs this folder beside the site, and `_worker.js` inside it, which the test of build.json would find
  assert.ok(!fs.existsSync(path.join(root, 'functions')), 'functions/');
});

test('no package runs a program of its own when it is installed (D008)', () => {
  const answer = execFileSync('npm', ['config', 'get', 'ignore-scripts'], { cwd: site, encoding: 'utf8' });
  assert.equal(answer.trim(), 'true', '.npmrc');
});

test('build.json names the build, and every file that is served with its hash (D006)', () => {
  const dist = path.join(site, 'dist');
  const served = fs
    .readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && !['_headers', '_redirects', 'build.json'].includes(f.name))
    .map((f) => path.join(f.parentPath, f.name))
    .sort()
    .map((file) => ({
      path: path.relative(dist, file),
      sha256: createHash('sha256').update(fs.readFileSync(file)).digest('hex'),
      bytes: fs.statSync(file).size,
    }));
  const { product, commit: of, files } = JSON.parse(read('build.json'));
  assert.deepEqual([product, of], ['plumbline', commit]);
  assert.deepEqual(files, served);
});

test('the page names the release, the commit and the kernel of its build (D006)', () => {
  const version = (name) => JSON.parse(fs.readFileSync(path.join(root, name, 'package.json'), 'utf8')).version;
  const release = version('.'),
    kernel = version('node_modules/@commonplace-technologies/kernel');
  const stamp = () =>
    /<p id="build" data-release="(.+?)" data-commit="(.+?)" data-kernel="(.+?)">(.+?)<\/p>/
      .exec(read('index.html'))
      ?.slice(1);
  assert.match(release, /^\d+\.\d+\.\d+$/);
  assert.deepEqual(stamp(), [release, commit, kernel, `Version ${release} (${commit.slice(0, 7)}), kernel ${kernel}`]);

  const again = (env = {}) => {
    execFileSync(process.execPath, ['build/site.mjs'], {
      cwd: site,
      env: { ...process.env, CF_PAGES_COMMIT_SHA: '', ...env },
    });
    return stamp()[1];
  };
  const page = path.join(site, 'index.html'),
    before = fs.readFileSync(page, 'utf8'),
    list = read('build.json');
  try {
    fs.appendFileSync(page, '<!-- not committed -->\n');
    assert.equal(again(), `${commit}+changes`, 'files that differ from the commit are not that commit');
    fs.renameSync(path.join(site, '.git'), path.join(site, 'no-git'));
    assert.equal(again(), 'unknown', 'files without their history');
    assert.equal(again({ CF_PAGES_COMMIT_SHA: commit }), commit, 'but for what the host says');
  } finally {
    fs.renameSync(path.join(site, 'no-git'), path.join(site, '.git'));
    fs.writeFileSync(page, before);
    again();
  }
  assert.equal(read('build.json'), list, 'another build of the same commit is the same, byte for byte');
});

test('each earlier version opens at an origin of its own (ADR-0013)', () => {
  const rules = Object.fromEntries(
    read('_redirects')
      .split('\n')
      .filter((l) => l && !l.startsWith('#'))
      .map((l) => {
        const [from, to, status] = l.split(/\s+/);
        return [from, { to: new URL(to, PRODUCTION), status }];
      }),
  );
  const versions = Object.keys(rules).filter((from) => !from.endsWith('/*'));
  assert.deepEqual(versions, ['/v0']);
  for (const v of versions) {
    const { to, status } = rules[v],
      deep = rules[`${v}/*`];
    assert.notEqual(to.origin, PRODUCTION, `${v} must not share browser storage with the current release`);
    assert.equal(to.pathname, '/');
    assert.equal(deep?.to.href, `${to.origin}/:splat`, `${v}/ and the addresses under it must open the same version`);
    // temporary, so a browser asks again after the site moves to another address (D006-10)
    assert.deepEqual([status, deep.status], ['302', '302']);
  }
});

test('an unknown address gets its own page, not a broken copy of the application', () => {
  const page = read('404.html');
  assert.match(page, /<a href="\/">/);
  // it is served at any depth, so every address in it is absolute
  for (const [, url] of page.matchAll(/(?:src|href)="([^"]+)"/g)) assert.ok(url.startsWith('/'), url);
  assert.doesNotMatch(page, /<style|style="|<script/);
});

test('the notices are deployed and linked, with the license text of every bundled package', () => {
  const [, attributes] = /<a\b([^>]*\bhref="\.\/THIRD-PARTY-NOTICES\.txt"[^>]*)>/.exec(read('index.html')) ?? [];
  // in this tab it would replace the page, and with it work that is not saved
  assert.match(attributes ?? '', /\btarget="_blank"/);

  const notices = read('THIRD-PARTY-NOTICES.txt');
  const titles = [...notices.matchAll(/^={78}\n(.+)\nLicense: .+\n={78}$/gm)];
  const entries = Object.fromEntries(titles.map((m, i) => [m[1], notices.slice(m.index, titles[i + 1]?.index)]));
  const kernel = '@commonplace-technologies/kernel',
    step = '@commonplace-technologies/kernel-step';
  const installed = (name, file) => fs.readFileSync(path.join(root, 'node_modules', name, file), 'utf8');
  const names = [kernel, step, 'three', 'zod'];
  assert.deepEqual(
    Object.keys(entries),
    names.map((name) => `${name} ${JSON.parse(installed(name, 'package.json')).version}`),
  );
  for (const [i, name] of names.entries()) {
    const entry = Object.values(entries)[i];
    assert.ok(entry.includes(installed(name, 'LICENSE').trimEnd().replace(/^\n+/, '')), `the license text of ${name}`);
    // where the kernel names the code it carries from others, such as fdlibm
    if (name === kernel || name === step)
      assert.ok(entry.includes(installed(name, 'THIRD_PARTY_NOTICES.md').trimEnd()), `the notices of ${name}`);
  }
  // since kernel 0.2.2 a copy of earcut is part of the kernel, and its license asks for this notice
  const [own] = Object.values(entries);
  for (const words of ['**earcut**', 'ISC License', 'Copyright (c) 2024, Mapbox', 'Permission to use, copy, modify'])
    assert.ok(own.includes(words), `the license of earcut: ${words}`);
});

test('a build of the same commit in another folder, time zone and language is the same, byte for byte', () => {
  const other = path.join(folder(), 'deeper/down');
  buildSite(other, { TZ: 'Pacific/Kiritimati', LC_ALL: 'de_DE.UTF-8' });
  // it holds the commit, and the hash of every file
  assert.equal(fs.readFileSync(path.join(other, 'dist/build.json'), 'utf8'), read('build.json'));
});

test('a change renames the file that it is in and every file that leads there, and nothing else has another name (D006)', () => {
  const other = folder();
  buildSite(other);
  const gitThere = gitIn(other),
    dist = path.join(other, 'dist'),
    before = listed(dist);
  /** Commits a change, builds, and answers the plain names of the files with a hash that have another name now. */
  const renamed = (file, change) => {
    if (file) fs.writeFileSync(path.join(other, file), change(fs.readFileSync(path.join(other, file), 'utf8')));
    gitThere('commit', '--quiet', '--all', '--allow-empty', '--message', 'Another commit');
    execFileSync(process.execPath, ['build/site.mjs'], { cwd: other });
    const now = listed(dist);
    assert.ok(fs.readFileSync(path.join(dist, 'index.html'), 'utf8').includes(gitThere('rev-parse', 'HEAD')));
    return now.filter((name) => !before.includes(name)).map(plain);
  };
  assert.deepEqual(renamed(), [], 'another commit of the same files');
  const styles = renamed('app.css', (text) => `${text}/* changed */\n`);
  assert.deepEqual(styles, ['app.css'], 'only the page names it');
  const worker = renamed('src/hosts/browser/runner-worker.js', (text) => `${text}postMessage('more');\n`);
  assert.deepEqual(
    worker.sort(),
    ['app.css', 'app.js', 'app.js.map', 'boot.js', 'boot.js.map', 'runner-worker.js', 'runner-worker.js.map'],
    'the application starts the worker, and the first script loads the application',
  );
  const library = path.join(other, 'out/zod.content-hash.js');
  fs.appendFileSync(library, '// another version\n');
  const all = renamed();
  for (const name of ['zod.js', 'kernel.js']) assert.ok(all.includes(name), `${name}: ${all}`);
  assert.ok(!all.includes('three.js'), 'it does not use that library');
});

test('the build writes only where git does not look, and nothing of it is committed', () => {
  assert.deepEqual(git('status', '--porcelain', '--ignored').split('\n'), ['?? node_modules', '!! dist/', '!! out/']);
  assert.equal(execFileSync('git', ['ls-files', 'dist', 'out'], { cwd: root, encoding: 'utf8' }), '');
});

test('each library file has every name that it should, and the scripts of the application hold no code of a package', async () => {
  for (const [library, { packages }] of Object.entries(LIBRARIES)) {
    const found = Object.keys(await import(pathToFileURL(path.join(site, 'dist', at(`${library}.js`))).href));
    for (const [name, taken] of Object.entries(packages))
      assert.deepEqual(
        (taken === '*' ? Object.keys(await import(name)) : taken).filter((n) => !found.includes(n)),
        [],
        `${library}.js, from ${name}`,
      );
  }
  // code from a package would be deployed without its license in the notices
  const inputs = [...new Set(Object.values(made()).flatMap((output) => Object.keys(output.inputs)))];
  assert.ok(inputs.includes('src/app.js'), inputs.join());
  assert.deepEqual(
    inputs.filter((file) => !file.startsWith('src/')),
    ['kernel:version'],
  );
});

test('the schema library is told to make no code from text before anything can use it, because the policy forbids it (D008)', async () => {
  const { z } = await import(pathToFileURL(path.join(site, 'dist', at('zod.js'))).href);
  assert.equal(z.config().jitless, true);
  assert.match(read(at('kernel.js')), /\bimport\{z as \w+\}from"\.\/zod\.[0-9a-f]{12}\.js"/);
});

test('the map of each script of ours is deployed and names its sources, and no library names a map', () => {
  const maps = listed().filter((file) => file.endsWith('.map'));
  assert.deepEqual(maps.map(plain), ['app.js.map', 'boot.js.map', 'runner-worker.js.map']);
  for (const map of maps) {
    const script = map.replace(/\.map$/, '');
    assert.ok(read(script).endsWith(`\n//# sourceMappingURL=${path.basename(map)}\n`), script);
    for (const source of JSON.parse(read(map)).sources.filter((name) => name !== 'kernel:version'))
      assert.ok(fs.existsSync(path.join(site, 'dist', path.dirname(map), source)), source);
  }
  for (const library of Object.keys(LIBRARIES))
    assert.doesNotMatch(read(at(`${library}.js`)), /\n\/\/# sourceMappingURL/);
});

test('the build stops at a package that no library file holds, and at a name that one lacks', () => {
  const app = path.join(site, 'src/app.js'),
    before = fs.readFileSync(app, 'utf8');
  try {
    for (const [line, says] of [
      ["import earcut from 'earcut';\nconsole.log(earcut);\n", /earcut is in no library file/],
      [
        "import { readStep } from '@commonplace-technologies/kernel-step';\nreadStep();\n",
        /kernel\.js has no readStep/,
      ],
      ["import zod from 'zod';\nconsole.log(zod);\n", /zod\.js has no default/],
      ["import zod, { z as Z } from 'zod';\nconsole.log(zod, Z);\n", /zod\.js has no default/],
      [
        "import kernel, * as Kernel from '@commonplace-technologies/kernel';\nconsole.log(kernel, Kernel);\n",
        /kernel\.js has no default/,
      ],
      // such an object would lack readStep, and nothing would say so
      [
        "import * as Step from '@commonplace-technologies/kernel-step';\nconsole.log(Step.readStep);\n",
        /kernel\.js holds a part of @commonplace-technologies\/kernel-step/,
      ],
      [
        "const Step = await import('@commonplace-technologies/kernel-step');\nconsole.log(Step.readStep);\n",
        /kernel\.js holds a part of @commonplace-technologies\/kernel-step/,
      ],
    ]) {
      fs.writeFileSync(app, line + before);
      const { status, stderr } = spawnSync(process.execPath, ['build/site.mjs'], { cwd: site, encoding: 'utf8' });
      assert.equal(status, 1);
      assert.match(stderr, says);
    }
  } finally {
    fs.writeFileSync(app, before);
    execFileSync(process.execPath, ['build/site.mjs'], { cwd: site });
  }
});

test('the build stops at a package without a license text or with an unlisted license', () => {
  const WRITTEN = ['out/fixture.content-hash.js', 'out/THIRD-PARTY-NOTICES.txt'];
  const build = (license, files) => {
    const dir = folder();
    const at = path.join(dir, 'node_modules', 'fixture');
    fs.mkdirSync(at, { recursive: true });
    fs.symlinkSync(path.join(root, 'node_modules', 'esbuild'), path.join(dir, 'node_modules', 'esbuild'));
    fs.copyFileSync(path.join(root, 'package.json'), path.join(dir, 'package.json'));
    fs.cpSync(path.join(root, 'build'), path.join(dir, 'build'), { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'build', 'library-list.mjs'),
      "export const LIBRARIES = { fixture: { packages: { fixture: '*' } } };\n",
    );
    fs.writeFileSync(
      path.join(at, 'package.json'),
      JSON.stringify({ name: 'fixture', version: '1.2.3', main: 'index.js', license }),
    );
    fs.writeFileSync(path.join(at, 'index.js'), 'export const answer = 42;\n');
    for (const [file, text] of Object.entries(files)) fs.writeFileSync(path.join(at, file), text);
    const { status, stderr } = run('build', dir);
    const written = WRITTEN.filter((f) => fs.existsSync(path.join(dir, f)));
    return {
      status,
      stderr,
      written,
      notices: () => fs.readFileSync(path.join(dir, 'out/THIRD-PARTY-NOTICES.txt'), 'utf8'),
    };
  };
  const text = 'Permission is granted, says the fixture.\n';

  const good = build('MIT', { 'LICENSE.md': text, NOTICE: 'The fixture carries a part of another package.\n' });
  assert.equal(good.status, 0, good.stderr);
  assert.deepEqual(good.written, WRITTEN);
  for (const part of ['fixture 1.2.3', text, 'carries a part of another'])
    assert.ok(good.notices().includes(part), part);

  for (const [why, license, files, message] of [
    [
      'an unlisted license',
      'GPL-3.0-only',
      { LICENSE: text },
      /fixture 1\.2\.3: the license "GPL-3\.0-only" is not one of/,
    ],
    ['no stated license', undefined, { LICENSE: text }, /fixture 1\.2\.3: the license \(none stated\) is not one of/],
    ['no license text', 'MIT', {}, /fixture 1\.2\.3: the package has no license text/],
    ['an empty license text', 'MIT', { LICENSE: '\n' }, /fixture 1\.2\.3: the package has no license text/],
  ]) {
    const bad = build(license, files);
    assert.equal(bad.status, 1, why);
    assert.match(bad.stderr, message);
    assert.deepEqual(bad.written, [], `${why}: nothing is written`);
  }
});
