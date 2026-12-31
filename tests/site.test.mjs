// The site as it is deployed: every file it names is there, and what each address opens.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildSite } from './built-site.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PRODUCTION = 'https://cpk-model.pages.dev';
// The project's own build commands, run in folders of their own: a test never writes into the project.
const folders = [];
after(() => { for (const dir of folders) fs.rmSync(dir, { recursive: true, force: true }); });
const folder = () => { folders.push(fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-build-'))); return folders.at(-1); };
const run = (script, cwd) => spawnSync('npm', ['run', script], { cwd, encoding: 'utf8' });

const { folder: site, commit } = buildSite();
folders.push(site);
const read = (file) => fs.readFileSync(path.join(site, 'dist', file), 'utf8');

test('every file that the pages and scripts name is deployed', () => {
  const named = [];
  for (const page of ['index.html', '404.html'])
    for (const [, url] of read(page).matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g))
      if (!url.startsWith('data:')) named.push(url);
  for (const [, url] of read('app.js').matchAll(/^import[^;]*from '([^']+)'/gm)) named.push(url);
  assert.ok(named.includes('/404.css') && named.some((u) => u.endsWith('app.js')) && named.some((u) => u.endsWith('vendor.js')), named.join(' '));
  for (const url of named) assert.ok(fs.existsSync(path.join(site, 'dist', url)), `${url} is named but not in dist/`);
});

test('the page names the release, the commit and the kernel of its build (D006)', () => {
  const version = (name) => JSON.parse(fs.readFileSync(path.join(root, name, 'package.json'), 'utf8')).version;
  const release = version('.'), kernel = version('node_modules/@commonplace-technologies/kernel');
  const stamp = () => /<p id="build" data-release="(.+?)" data-commit="(.+?)" data-kernel="(.+?)">(.+?)<\/p>/.exec(read('index.html'))?.slice(1);
  assert.match(release, /^\d+\.\d+\.\d+$/);
  assert.deepEqual(stamp(), [release, commit, kernel, `Version ${release} (${commit.slice(0, 7)}), kernel ${kernel}`]);

  const again = (env = {}) => { execFileSync(process.execPath, ['build/site.mjs'], { cwd: site, env: { ...process.env, CF_PAGES_COMMIT_SHA: '', ...env } }); return stamp()[1]; };
  const page = path.join(site, 'index.html'), before = fs.readFileSync(page, 'utf8');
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
});

test('each earlier version opens at an origin of its own (ADR-0013)', () => {
  const rules = Object.fromEntries(read('_redirects').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => {
    const [from, to, status] = l.split(/\s+/);
    return [from, { to: new URL(to, PRODUCTION), status }];
  }));
  const versions = Object.keys(rules).filter((from) => !from.endsWith('/*'));
  assert.deepEqual(versions, ['/v0']);
  for (const v of versions) {
    const { to, status } = rules[v], deep = rules[`${v}/*`];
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

test('the notices are deployed and linked, with the license text of all five bundled packages', () => {
  const [, attributes] = /<a\b([^>]*\bhref="\.\/THIRD-PARTY-NOTICES\.txt"[^>]*)>/.exec(read('index.html')) ?? [];
  // in this tab it would replace the page, and with it work that is not saved
  assert.match(attributes ?? '', /\btarget="_blank"/);

  const notices = read('THIRD-PARTY-NOTICES.txt');
  const titles = [...notices.matchAll(/^={78}\n(.+)\nLicense: .+\n={78}$/gm)];
  const entries = Object.fromEntries(titles.map((m, i) => [m[1], notices.slice(m.index, titles[i + 1]?.index)]));
  const kernel = '@commonplace-technologies/kernel', step = '@commonplace-technologies/kernel-step';
  const installed = (name, file) => fs.readFileSync(path.join(root, 'node_modules', name, file), 'utf8');
  const names = [kernel, step, 'earcut', 'three', 'zod'];
  assert.deepEqual(Object.keys(entries), names.map((name) => `${name} ${JSON.parse(installed(name, 'package.json')).version}`));
  for (const [i, name] of names.entries()) {
    const entry = Object.values(entries)[i];
    assert.ok(entry.includes(installed(name, 'LICENSE').trimEnd().replace(/^\n+/, '')), `the license text of ${name}`);
    // where the kernel names the code it carries from others, such as fdlibm
    if (name === kernel || name === step) assert.ok(entry.includes(installed(name, 'THIRD_PARTY_NOTICES.md').trimEnd()), `the notices of ${name}`);
  }
});

test('the committed notices are the ones the build writes', () => {
  assert.ok(read('THIRD-PARTY-NOTICES.txt') === fs.readFileSync(path.join(root, 'THIRD-PARTY-NOTICES.txt'), 'utf8'),
    'THIRD-PARTY-NOTICES.txt differs from what the build writes: run `npm run build` and commit the result');
});

test('the build stops at a package without a license text or with an unlisted license', () => {
  const build = (license, files) => {
    const dir = folder();
    const at = path.join(dir, 'node_modules', 'fixture');
    fs.mkdirSync(at, { recursive: true });
    fs.symlinkSync(path.join(root, 'node_modules', 'esbuild'), path.join(dir, 'node_modules', 'esbuild'));
    fs.copyFileSync(path.join(root, 'package.json'), path.join(dir, 'package.json'));
    fs.cpSync(path.join(root, 'build'), path.join(dir, 'build'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'build', 'vendor-entry.js'), "export * from 'fixture';\n");
    fs.writeFileSync(path.join(at, 'package.json'), JSON.stringify({ name: 'fixture', version: '1.2.3', main: 'index.js', license }));
    fs.writeFileSync(path.join(at, 'index.js'), 'export const answer = 42;\n');
    for (const [file, text] of Object.entries(files)) fs.writeFileSync(path.join(at, file), text);
    const { status, stderr } = run('build', dir);
    const written = ['vendor.js', 'THIRD-PARTY-NOTICES.txt'].filter((f) => fs.existsSync(path.join(dir, f)));
    return { status, stderr, written, notices: () => fs.readFileSync(path.join(dir, 'THIRD-PARTY-NOTICES.txt'), 'utf8') };
  };
  const text = 'Permission is granted, says the fixture.\n';

  const good = build('MIT', { 'LICENSE.md': text, NOTICE: 'The fixture carries a part of another package.\n' });
  assert.equal(good.status, 0, good.stderr);
  assert.deepEqual(good.written, ['vendor.js', 'THIRD-PARTY-NOTICES.txt']);
  for (const part of ['fixture 1.2.3', text, 'carries a part of another']) assert.ok(good.notices().includes(part), part);

  for (const [why, license, files, message] of [
    ['an unlisted license', 'GPL-3.0-only', { LICENSE: text }, /fixture 1\.2\.3: the license "GPL-3\.0-only" is not one of/],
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
