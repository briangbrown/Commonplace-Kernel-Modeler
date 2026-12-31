// Bundles the npm packages into vendor.js, and writes THIRD-PARTY-NOTICES.txt:
// the license of every package that went into it (D006, "License and notices").
// Run by `npm run build` in the folder it builds. A package without a license
// text, or under a license that is not allowed, fails the build and nothing is written.
import { build } from 'esbuild';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

// The licenses D006 allows in shipped code. Any other needs a decision record first.
const ALLOWED = ['Apache-2.0', 'MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD'];
const LICENSE = /^(licen[cs]e|copying)/i,
  OWN_NOTICES = /^(notice|third.?party)/i,
  CODE = /\.([cm]?[jt]sx?|json|map)$/i;

const problems = [];

/** The folders of the packages among the bundler's inputs. Our own files have none. */
function packageFolders(inputs) {
  const found = new Set();
  for (const input of inputs) {
    // the last node_modules counts: a package can carry its own copy of another
    const inPackage = /^.*node_modules\/(?:@[^/]+\/)?[^/]+/.exec(input);
    if (inPackage) found.add(inPackage[0]);
    else if (input.startsWith('..'))
      problems.push(`${input} comes from outside this folder and node_modules, so its license is unknown.`);
  }
  return [...found];
}

function describe(dir) {
  const { name, version, license } = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'));
  const texts = (pattern) =>
    readdirSync(dir, { withFileTypes: true })
      .filter((f) => f.isFile() && pattern.test(f.name) && !CODE.test(f.name))
      .map((f) => ({
        file: f.name,
        text: readFileSync(path.join(dir, f.name), 'utf8')
          .replace(/\r\n/g, '\n')
          .replace(/^\s*\n/, '')
          .trimEnd(),
      }))
      .filter((f) => f.text)
      .sort((a, b) => (a.file < b.file ? -1 : 1));
  const licenses = texts(LICENSE);
  if (!ALLOWED.includes(license))
    problems.push(
      `${name} ${version}: the license ${JSON.stringify(license) ?? '(none stated)'} is not one of ${ALLOWED.join(', ')}.`,
    );
  if (!licenses.length) problems.push(`${name} ${version}: the package has no license text.`);
  return { title: `${name} ${version}`, license, texts: [...licenses, ...texts(OWN_NOTICES)] };
}

const result = await build({
  entryPoints: ['build/vendor-entry.js'],
  outfile: 'vendor.js',
  bundle: true,
  format: 'esm',
  minify: true,
  target: 'es2022',
  legalComments: 'linked',
  metafile: true,
  write: false,
});
const packages = packageFolders(Object.keys(result.metafile.inputs))
  .map(describe)
  .sort((a, b) => (a.title < b.title ? -1 : 1));
if (problems.length) {
  console.error(
    `The build stopped, because of the licenses of what vendor.js would contain:\n${problems.map((p) => `  ${p}`).join('\n')}`,
  );
  process.exit(1);
}

const rule = '='.repeat(78);
const notices = [
  'Third-party notices\n\nPlumbline includes the packages below, bundled into vendor.js.\n'
    + "Each entry gives the package's license and, if it has one, its own notices file.\n"
    + '`npm run build` writes this file: do not edit it.\n',
  ...packages.map(
    (p) =>
      `${rule}\n${p.title}\nLicense: ${p.license}\n${rule}\n`
      + p.texts.map((t) => `\n--- ${t.file} of ${p.title} ---\n\n${t.text}\n`).join(''),
  ),
].join('\n');

for (const file of result.outputFiles) writeFileSync(file.path, file.contents);
// The byte order mark makes a browser read the names in it as UTF-8, whatever the server says.
writeFileSync('THIRD-PARTY-NOTICES.txt', `\uFEFF${notices}`);
console.log(`vendor.js and THIRD-PARTY-NOTICES.txt: ${packages.map((p) => `${p.title} (${p.license})`).join(', ')}`);
