// No browser test gets lost: Playwright finds as many in each file as tests/scenarios/count.json says (D005).
// It only lists them, so this needs no browser.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';

test('Playwright finds the browser tests that count.json counts', () => {
    const root = path.join(import.meta.dirname, '..');
    const args = ['node_modules/@playwright/test/cli.js', 'test', '--list', '--reporter=./tests/scenarios/count.mjs'];
    const { status, stdout, stderr } = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8' });
    assert.deepEqual({ status, says: stdout.trim() }, { status: 0, says: 'The count is right.' }, stdout + stderr);
});
