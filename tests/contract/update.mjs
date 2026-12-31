// `npm run contract:update`: stores the kernel's names and refusal codes as the installed packages have them.
// Run it on purpose, after looking at each change that the contract suite named. It never runs in CI,
// where it would hide the change that the suite is there to show.
import fs from 'node:fs';

if (process.env.CI) {
    console.error('The stored lists of the kernel are not updated in CI: a person looks at each change first.');
    process.exit(1);
}
const { currentNames, failed, kernel, usedNames, uses } = await import('./installed.mjs');
const { names } = await import('./stored-names.mjs');
const { refusalCodes } = await import('./stored-codes.mjs');
const { nameChanges, UPDATE } = await import('./upgrade.mjs');
const { verbsAmong } = await import('./uses.mjs');

const currentCodes = Object.fromEntries(
    verbsAmong(uses, kernel.K).map((verb) => [verb, [...kernel.K.refusalCodes(verb)].sort()]),
);
const changes = nameChanges(names, currentNames, usedNames, failed);
for (const verb of new Set([...Object.keys(refusalCodes), ...Object.keys(currentCodes)])) {
    const had = refusalCodes[verb] ?? [],
        has = currentCodes[verb] ?? [];
    for (const code of had.filter((c) => !has.includes(c))) changes.push(`${verb} no longer refuses with ${code}.`);
    for (const code of has.filter((c) => !had.includes(c))) changes.push(`${verb} now refuses with ${code}.`);
}

const store = (file, what, name, value) =>
    fs.writeFileSync(
        new URL(file, import.meta.url),
        `// ${what}\n// \`${UPDATE}\` writes this file: do not edit it.\nexport const ${name} = ${JSON.stringify(value, null, 4)};\n`,
    );
store(
    './stored-names.mjs',
    'Every name that the kernel packages of the vendor bundle have, by entry. An entry that cannot be loaded has null.',
    'names',
    currentNames,
);
store(
    './stored-codes.mjs',
    'The codes that each verb the application commits with may refuse with.',
    'refusalCodes',
    currentCodes,
);
console.log(changes.length ? changes.join('\n') : 'Nothing changed.');
