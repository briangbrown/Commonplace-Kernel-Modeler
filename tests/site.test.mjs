// The site as it is deployed: every file it names is there, and what each address opens.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PRODUCTION = 'https://cpk-model.pages.dev';
execFileSync(process.execPath, ['build/site.mjs'], { cwd: root });
const read = (file) => fs.readFileSync(path.join(root, 'dist', file), 'utf8');

test('every file that the pages and scripts name is deployed', () => {
  const named = [];
  for (const page of ['index.html', '404.html'])
    for (const [, url] of read(page).matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g))
      if (!url.startsWith('data:')) named.push(url);
  for (const [, url] of read('app.js').matchAll(/^import[^;]*from '([^']+)'/gm)) named.push(url);
  assert.ok(named.includes('/404.css') && named.some((u) => u.endsWith('app.js')) && named.some((u) => u.endsWith('vendor.js')), named.join(' '));
  for (const url of named) assert.ok(fs.existsSync(path.join(root, 'dist', url)), `${url} is named but not in dist/`);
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
