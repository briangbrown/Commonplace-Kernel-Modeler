// The documentation check, tested with faults put into a copy of the real documents (D027).
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, beforeEach } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkDocs } from '../build/check-docs.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'check-docs-'));
after(() => fs.rmSync(copy, { recursive: true, force: true }));
for (const name of fs.readdirSync(root))
  if (!['.git', 'dist', 'node_modules'].includes(name)) fs.cpSync(path.join(root, name), path.join(copy, name), { recursive: true });

const file = (name) => path.join(copy, name);
const change = (name, edit) => {
  const before = fs.existsSync(file(name)) ? fs.readFileSync(file(name), 'utf8') : '', now = edit(before);
  assert.notEqual(now, before, `the fault changes nothing in ${name}`);
  fs.writeFileSync(file(name), now);
};
const append = (text) => (before) => `${before}\n${text}\n`;
const git = (...args) => execFileSync('git', ['-C', copy, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8' });

// A design and a record of its own, made from the templates, so that no test depends on what the real ones say today.
const DESIGN = 'docs/designs/D999-sample.md', INDEX = 'docs/designs/README.md';
const RECORD = 'docs/decisions/9999-sample.md', RECORDS = 'docs/decisions/README.md';
const STANDARD = 'docs/standards/documentation.md';
const fromTemplate = (folder, number, status) => fs.readFileSync(file(`docs/${folder}/TEMPLATE.md`), 'utf8')
  .replace(/n{3,}/g, number).replace(/^\| Status \|.*$/m, `| Status | ${status} |`);
const table = (header, row) => append(`| ${header} |\n|${header.replace(/[^|]+/g, ' --- ')}|\n| ${row} |`);
change(DESIGN, () => fromTemplate('designs', '999', 'Proposed'));
change(RECORD, () => fromTemplate('decisions', '9999', 'Accepted'));
change(INDEX, table('ID | Design | Status', '[D999](D999-sample.md) | Sample | Proposed'));
change(RECORDS, table('Record | Decision | Status', '[ADR-9999](9999-sample.md) | Sample | Accepted'));
const setStatus = (from, to) => {
  change(DESIGN, (t) => t.replace(`| Status | ${from} |`, `| Status | ${to} |`));
  change(INDEX, (t) => t.replace(`| Sample | ${from} |`, `| Sample | ${to} |`));
};

const commit = (message) => { git('add', '--all'); git('commit', '--quiet', '--message', message); };
git('init', '--quiet', '--initial-branch', 'work');
commit('Before');
git('tag', 'before');
beforeEach(() => { git('checkout', '--quiet', '--force', '-B', 'work', 'before'); git('clean', '--quiet', '--force', '-d'); });

// A fault that a real document has today fails 'the documents pass' and no other test.
const show = (list) => list.map((e) => `${e.file}:${e.line}: ${e.message}`);
const today = checkDocs(copy).errors;
const check = (base) => {
  const { errors, warnings } = checkDocs(copy, base);
  for (const known of today) {
    const at = errors.findIndex((e) => e.file === known.file && e.message === known.message);
    if (at >= 0) errors.splice(at, 1);
  }
  return { errors, warnings };
};

test('the documents pass', () => {
  assert.deepEqual(show(today), []);
});

const limit = (kind) => Number(fs.readFileSync(file(STANDARD), 'utf8').match(new RegExp(`^ *\\| ${kind} \\|[^|]*\\| ([\\d,]+) \\|$`, 'm'))[1].replace(',', ''));
const over = (kind) => 'word '.repeat(limit(kind));
/** Each fault: what it is, the file it is put into, the edit, and the one error it must cause, but for errors in a file named last. */
const FAULTS = [
  ['a link to no file', 'docs/glossary.md', append('[Gone](designs/gone.md "Title")'), 'docs/glossary.md', /leads to no file/],
  ['a link with its title in single quotes', 'README.md', append("[Gone](gone.md 'Title')"), 'README.md', /leads to no file/],
  ['a link to a name with a space', 'README.md', append('[Gone](<gone file.md>)'), 'README.md', /the link gone file\.md leads to no file/],
  ['a link that is defined apart from its text', 'README.md', append('[Gone][1]\n\n[1]: gone.md'), 'README.md', /leads to no file/],
  ['a link in HTML', 'README.md', append('<a href="gone.md">Gone</a>'), 'README.md', /the link gone\.md leads to no file/],
  ['a picture in HTML', 'README.md', append('<img width="400" alt="Gone" src=\'gone.png\'>'), 'README.md', /the link gone\.png leads to no file/],
  ['a link to no heading', 'README.md', append('[Gone](docs/roadmap.md#no-such-phase)'), 'README.md', /leads to no heading/],
  ['a link out of the repository', 'README.md', append('[Out](../elsewhere.md)'), 'README.md', /leaves the repository/],
  ['an unknown design', 'docs/glossary.md', append('See D998.'), 'docs/glossary.md', /D998 does not exist/],
  ['an unknown work item', DESIGN, (t) => t.replace('## Goals', 'See D999-99.\n\n## Goals'), DESIGN, /D999-99 does not exist/],
  ['an unknown decision record', 'AGENTS.md', append('See ADR-0999.'), 'AGENTS.md', /ADR-0999 does not exist/],
  ['an unknown finding', 'docs/glossary.md', append('See `PERF-999`.'), 'docs/glossary.md', /PERF-999 does not exist/],
  ['a range that ends in an unknown finding', 'docs/glossary.md', append('See PERF-3 to 999.'), 'docs/glossary.md', /PERF-999 does not exist/],
  ['a number used twice', 'docs/decisions/9999-again.md', () => fromTemplate('decisions', '9999', 'Accepted'), RECORD, /ADR-9999 is already the number of/, RECORDS],
  ['a design whose file name has no number', 'docs/designs/d031-x.md', () => '# x\n', 'docs/designs/d031-x.md', /the file name must be like D007-short-slug\.md/, INDEX],
  ['a record whose file name has too few digits', 'docs/decisions/99-x.md', () => '# x\n', 'docs/decisions/99-x.md', /the file name must be like/, RECORDS],
  ['a title with another number than the file', RECORD, (t) => t.replace('# ADR-9999', '# ADR-0001'), RECORD, /the title must start with ADR-9999/],
  ['a work item with the number of another design', DESIGN, (t) => t.replace(/^\| D999-1 \|.*\n/m, '$&| X-1 | | | | | |\n'), DESIGN, /"X-1" is not a work item of D999/],
  ['a work item listed twice', DESIGN, (t) => t.replace(/^\| D999-1 \|.*\n/m, '$&| D999-1 | | | | | |\n'), DESIGN, /D999-1 is listed twice/],
  ['a design missing from its index', INDEX, (t) => t.replace(/^\| \[D999\].*\n/m, ''), INDEX, /does not list docs\/designs\/D999-sample\.md/],
  ['a record missing from its index', RECORDS, (t) => t.replace(/^\| \[ADR-9999\].*\n/m, ''), RECORDS, /does not list docs\/decisions\/9999-/],
  ['a page missing from the index above its folder', 'docs/standards/new.md', () => '# New\n', 'docs/README.md', /does not list docs\/standards\/new\.md/],
  ['another status in the index', INDEX, (t) => t.replace('| Sample | Proposed |', '| Sample | Accepted |'), INDEX, /another status than docs\/designs\/D999/],
  ['a status that does not exist', RECORD, (t) => t.replace('| Status | Accepted |', '| Status | Agreed |'), RECORD, /"Agreed" is not a valid status/, RECORDS],
  ['an overview with a status that does not exist', 'docs/designs/D000-overview.md', (t) => t.replace(/^\| Status \|.*$/m, '| Status | Agreed |'), 'docs/designs/D000-overview.md', /"Agreed" is not a valid status/, INDEX],
  ['a design without a section', DESIGN, (t) => t.replace('## Risks\n', '### Risks\n'), DESIGN, /the section "Risks" of the template is missing/],
  ['a record with a section of its own', RECORD, append('## Notes'), RECORD, /the section "Notes" is not in the template/],
  ['a design without a line of its header', DESIGN, (t) => t.replace(/^\| Area \|.*\n/m, ''), DESIGN, /no row "Area"/],
  ['a table row with a cell too many', 'docs/glossary.md', table('One | Two | Three', '1 | 2 | 3 | 4'), 'docs/glossary.md', /4 cells and its header 3/],
  ['a term defined twice', 'docs/glossary.md', append('| Term | Meaning |\n| --- | --- |\n| Made-up term | One. |\n| made-up term | Two. |'), 'docs/glossary.md', /"made-up term" is already defined on line \d+/],
  ['a design over its limit', DESIGN, (t) => t.replace('## Problem\n', `## Problem\n\n${over('Design')}\n`), DESIGN, `words, over the limit of ${limit('Design')}`],
  ['a direction design over its own, lower limit', DESIGN, (t) => t.replace('## Summary\n', `## Summary\n\nThis is a direction design.\n${over('Direction design')}\n`), DESIGN, `words, over the limit of ${limit('Direction design')}`],
  ['a record over its limit', RECORD, append(over('Decision record')), RECORD, `words, over the limit of ${limit('Decision record')}`],
  ['instructions for agents over their limit', 'AGENTS.md', append(over('`AGENTS.md`')), 'AGENTS.md', `words, over the limit of ${limit('`AGENTS.md`')}`],
  ['a third diagram', 'docs/glossary.md', append('```mermaid\nflowchart LR\n```\n'.repeat(3)), 'docs/glossary.md', /3 diagrams, over the limit of 2/],
  ['a limit that the check does not know', STANDARD, (t) => t.replace(/^( *\| Design \|[^|]*\|[^|]*\|)$/m, '$1\n  | Poem | 10 | 20 |'), STANDARD, /cannot apply the limit of "Poem"/],
  ['a limit that is missing', STANDARD, (t) => t.replace(/^ *\| Direction design \|[^|]*\|[^|]*\|\n/m, ''), STANDARD, /the limit of "Direction design" is missing/],
  ['a table of limits that is missing', STANDARD, (t) => t.replace('| Document | Target words | Limit |', '| Document | Target | Limit |'), STANDARD, /the table "Document, Target words, Limit" is missing/],
  ['a British spelling', 'README.md', append('The colour is right.'), 'README.md', /"colour" is British spelling/],
  ['a path in a temporary folder, in a published review', 'docs/reviews/2026-12/reports/KA.md', append('`/tmp/run.mjs`'), 'docs/reviews/2026-12/reports/KA.md', /temporary folder/],
  ['a script that package.json lacks', 'AGENTS.md', append('Run `npm run no-such-script`.'), 'AGENTS.md', /package\.json has no script "no-such-script"/],
  ['a missing script in a code block', 'README.md', append('```sh\nnpm run no-such-script\n```'), 'README.md', /package\.json has no script "no-such-script"/],
  ['a path that does not exist', 'docs/architecture/README.md', append('See `build/gone.mjs`.'), 'docs/architecture/README.md', /no file or folder build\/gone\.mjs/],
  ['a file name that no folder holds', 'AGENTS.md', append('See `gone.mjs`.'), 'AGENTS.md', /no file or folder gone\.mjs/],
  ['a file without a type that does not exist', 'AGENTS.md', append('See `_gone`.'), 'AGENTS.md', /no file or folder _gone/],
  ['a hidden file that does not exist', 'AGENTS.md', append('See `.node-gone`.'), 'AGENTS.md', /no file or folder \.node-gone/],
  ['a missing path in a block of shell commands', 'README.md', append('```bash\nnode build/gone.mjs\n```'), 'README.md', /no file or folder build\/gone\.mjs/],
  ['a missing path in a block without a language', 'README.md', append('```\nnode build/gone.mjs\n```'), 'README.md', /no file or folder build\/gone\.mjs/],
  ['a pattern that no file matches', 'docs/architecture/README.md', append('See `tests/*.gone.mjs`.'), 'docs/architecture/README.md', /no file or folder tests\/\*\.gone\.mjs/],
];
for (const [name, target, edit, where, message, also] of FAULTS)
  test(`fails on ${name}`, () => {
    change(target, edit);
    const errors = check().errors.filter((e) => e.file !== also);
    assert.equal(errors.length, 1, show(errors).join('\n'));
    assert.equal(errors[0].file, where);
    assert.match(errors[0].message, new RegExp(message));
  });

test('fails when a script or a file that a document names is renamed', () => {
  change('README.md', append('Run `npm run check:docs`. The headers are in `_headers`.'));
  change('package.json', (t) => t.replace('"check:docs"', '"check:renamed"'));
  fs.renameSync(file('_headers'), file('_renamed'));
  const errors = show(check().errors).join('\n');
  assert.match(errors, /^README\.md:\d+: package\.json has no script "check:docs"$/m);
  assert.match(errors, /^README\.md:\d+: no file or folder _headers$/m);
});

test('fails without a template', () => {
  fs.rmSync(file('docs/decisions/TEMPLATE.md'));
  assert.ok(show(check().errors).includes('docs/decisions/TEMPLATE.md:1: the template is missing'));
});

test('allows what the standard allows', () => {
  change(DESIGN, append(`## Changes after acceptance\n\n${over('Design')}`));
  change('docs/glossary.md', append('`[Gone](gone)`\n\n```text\n[Gone](gone.md) and the colour of `gone.mjs`\n```\n\n<!-- [Gone](gone.md) -->'));
  change('docs/glossary.md', append('[Map](<README.md> \'Title\'), <a href="decisions/TEMPLATE.md#context">context</a>.'));
  change('AGENTS.md', append('A call of `.toFixed`, a `.step` file and the field `license`. In `tests/`, `check-docs.test.mjs` is one of `*.test.mjs`.'));
  change('docs/reviews/2026-12/README.md', append('The colour of `gone/gone.mjs`, by `npm run gone`.'));
  assert.deepEqual(show(check().errors), []);
});

/** Accepts the sample design on the branch, and edits one more document in the same commit. */
const acceptAndEdit = (name) => {
  setStatus('Proposed', 'Accepted');
  if (name) change(name, append('One more sentence.'));
  commit('Accept the sample');
};

test('an acceptance changes status lines and their index cells, and nothing else', () => {
  setStatus('Proposed', 'Accepted');
  assert.deepEqual(show(check('HEAD').errors), []);

  change(DESIGN, (t) => t.replace('## Goals', 'One more sentence.\n\n## Goals'));
  change(INDEX, (t) => t.replace('| Sample |', '| Example |'));
  change('README.md', append('One more sentence.'));
  const { errors } = check('HEAD');
  assert.deepEqual(errors.map((e) => e.file).sort(), ['README.md', INDEX, DESIGN].sort());
  for (const e of errors) assert.match(e.message, /changes more than a status, in a pull request that sets docs\/designs\/D999-sample\.md to Accepted/);
  // the same edits are nobody's concern once the design is accepted
  commit('After');
  assert.deepEqual(show(check('HEAD').errors), []);
});

test('warns, without failing, about a frozen document and a record that starts out Accepted', () => {
  const warned = () => {
    const { errors, warnings } = check('HEAD');
    assert.deepEqual(show(errors), []);
    return warnings.map((w) => `${w.file}: ${w.message.split(':')[0]}`).sort();
  };
  // what the standard asks for
  change(RECORD, append('- One more place in the code.'));
  change('docs/reviews/2026-12/measurements.md', append('A measurement made later.'));
  change(DESIGN, append('One more sentence.'));
  assert.deepEqual(warned(), []);

  setStatus('Proposed', 'Implemented');
  commit('Implement the sample');
  change(DESIGN, append('A correction.'));
  change(RECORD, (t) => t.replace('## Decision\n', '## Decision\n\nA correction.\n'));
  change('docs/reviews/2026-12/reports/KA.md', append('A correction.'));
  change('docs/decisions/9998-new.md', () => fromTemplate('decisions', '9998', 'Accepted'));
  change(RECORDS, append('[New](9998-new.md)'));
  assert.deepEqual(warned(), [
    'docs/decisions/9998-new.md: the record is new and already Accepted',
    `${RECORD}: the document is frozen`,
    `${DESIGN}: the document is frozen`,
    'docs/reviews/2026-12/reports/KA.md: the document is frozen',
  ]);
});

const run = (...args) => spawnSync(process.execPath, [file('build/check-docs.mjs'), ...args], { encoding: 'utf8' });

test('the command reports each error with its place, and its exit code says whether there was one', () => {
  assert.equal(run('--base', 'HEAD').status, today.length ? 1 : 0);
  change('README.md', () => '# Plumbline\n\n[Gone](gone.md)\n');
  const { status, stdout } = run();
  assert.equal(status, 1);
  assert.match(stdout, /^error: README\.md:3: the link gone\.md leads to no file$/m);
  assert.equal(run('--base', 'no-such-commit').status, 2);
});

test('the command compares the branch with the commit it is given, or else with origin/main', () => {
  acceptAndEdit('README.md');
  const fault = /^error: README\.md:1: changes more than a status/m;
  const given = run('--base', 'before');
  assert.equal(given.status, 1);
  assert.match(given.stdout, fault);

  assert.doesNotMatch(run().stdout, fault);
  git('update-ref', 'refs/remotes/origin/main', 'before');
  assert.match(run().stdout, fault);
  git('update-ref', '-d', 'refs/remotes/origin/main');
});

test('the command does not blame a branch for what its base has gained since', () => {
  acceptAndEdit();
  git('checkout', '--quiet', '-B', 'newer', 'before');
  change('README.md', append('Work of somebody else.'));
  commit('Move on');
  git('checkout', '--quiet', 'work');
  const { status, stdout } = run('--base', 'newer');
  assert.doesNotMatch(stdout, /changes more than a status/);
  assert.equal(status, today.length ? 1 : 0, stdout);
});
