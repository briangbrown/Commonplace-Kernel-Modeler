// The first stage of the build (D002): makes each library file from the npm packages, and THIRD-PARTY-NOTICES.txt:
// the license of every package that went into one (D006, "License and notices").
// Run by `npm run build` in the folder it builds. It writes to `out/`, and build/site.mjs takes from there what is served.
// A package without a license text, or under a license that is not allowed, fails the build and nothing is written.
import { build } from 'esbuild';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { librariesApart, OPTIONS, OUT } from './bundle.mjs';
import { LIBRARIES } from './library-list.mjs';
import { ASSETS, blank } from './names.mjs';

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

const exported = ([name, taken]) => `export ${taken === '*' ? '*' : `{ ${taken.join(', ')} }`} from '${name}';\n`;
const buildLibrary = ([library, { packages, entry }]) =>
  build({
    ...OPTIONS,
    stdin: {
      contents: entry ? exported([entry, '*']) : Object.entries(packages).map(exported).join(''),
      resolveDir: '.',
      sourcefile: `${library}.js`,
    },
    outfile: `${OUT}/${blank(`${library}.js`)}`,
    plugins: [librariesApart({ own: library })],
    sourcemap: 'external', // it stays in `out/`, and the file does not name it: the kernel's has 14 MB (D006)
    legalComments: 'eof',
  });
const results = await Promise.all(Object.entries(LIBRARIES).map(buildLibrary));
const packages = packageFolders(results.flatMap(({ metafile }) => Object.keys(metafile.inputs)))
  .map(describe)
  .sort((a, b) => (a.title < b.title ? -1 : 1));
if (problems.length) {
  console.error(
    `The build stopped, because of the licenses of what the site would contain:\n${problems.map((p) => `  ${p}`).join('\n')}`,
  );
  process.exit(1);
}

const rule = '='.repeat(78);
const notices = [
  'Third-party notices\n\nPlumbline includes the packages below, '
    + `bundled into the files of ${ASSETS}/ whose names begin with ${Object.keys(LIBRARIES).join(', ')}.\n`
    + "Each entry gives the package's license and, if it has one, its own notices file.\n"
    + 'The build writes this file.\n',
  ...packages.map(
    (p) =>
      `${rule}\n${p.title}\nLicense: ${p.license}\n${rule}\n`
      + p.texts.map((t) => `\n--- ${t.file} of ${p.title} ---\n\n${t.text}\n`).join(''),
  ),
].join('\n');

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
for (const file of results.flatMap((r) => r.outputFiles)) writeFileSync(file.path, file.contents);
// The byte order mark makes a browser read the names in it as UTF-8, whatever the server says.
writeFileSync(path.join(OUT, 'THIRD-PARTY-NOTICES.txt'), `\uFEFF${notices}`);
// The build record of the libraries: what each file exports, and what is in it with how many bytes.
writeFileSync(
  path.join(OUT, 'libraries.json'),
  `${JSON.stringify(Object.assign({}, ...results.map((r) => r.metafile.outputs)), null, 2)}\n`,
);
console.log(`${OUT}/: ${packages.map((p) => `${p.title} (${p.license})`).join(', ')}`);
