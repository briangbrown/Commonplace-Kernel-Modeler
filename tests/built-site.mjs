// The site as the host builds it: the source files alone, committed in a folder of their own, then `npm run build:site`.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
// What the site does not need, and what the build writes: without the old files, a broken build cannot pass for a good one.
const LEFT_OUT = new Set(['.git', '.github', 'dist', 'docs', 'node_modules', 'test-results', 'tests', 'vendor.js', 'vendor.js.LEGAL.txt', 'THIRD-PARTY-NOTICES.txt']);

/** Builds the site. Answers with the folder it was built in, its `dist`, the commit that was built, and `remove`, which deletes the folder. */
export function buildSite() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-site-'));
  for (const name of fs.readdirSync(root)) if (!LEFT_OUT.has(name)) fs.cpSync(path.join(root, name), path.join(folder, name), { recursive: true });
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: folder, encoding: 'utf8' });
  git('init', '--quiet');
  git('add', '--all');
  git('commit', '--quiet', '--message', 'The source files');
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(folder, 'node_modules'));
  const { status, stderr } = spawnSync('npm', ['run', 'build:site'], { cwd: folder, encoding: 'utf8' });
  if (status !== 0) throw new Error(`The site was not built: ${stderr}`);
  return { folder, dist: path.join(folder, 'dist'), commit: git('rev-parse', 'HEAD').trim(), remove: () => fs.rmSync(folder, { recursive: true, force: true }) };
}
