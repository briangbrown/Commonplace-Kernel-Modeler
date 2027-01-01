// The promise of the privacy page (D008, ADR-0014). Whoever changes its words changes what users were promised.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const PAGE = 'docs/guide/explanation/privacy.md';
const PROMISE = `> **Your work stays on your device unless you choose to send it.**
>
> - Plumbline has no accounts, no analytics and no tracking.
> - Your documents are kept in this browser, not encrypted. Anyone who uses this browser profile can open them.
> - "Erase this browser's data" removes them.
> - The hosting service sees requests for the application's files, never your models.
> - A feature that sends anything stays off until you turn it on, and says where it sends.
`;

test('the privacy page makes the promise in one sentence and five facts, as the design words them', () => {
    for (const file of [PAGE, 'docs/designs/D008-security-privacy.md'])
        assert.deepEqual(
            read(file)
                .match(/^>.*\n/gm)
                ?.join(''),
            PROMISE,
            file,
        );
});

test('the application and the readme lead to the privacy page', () => {
    const address = `https://github.com/briangbrown/Commonplace-Kernel-Modeler/blob/main/${PAGE}`;
    assert.ok(read('index.html').includes(`<a id="privacy" href="${address}"`), 'index.html');
    assert.ok(read('README.md').includes(`](${PAGE})`), 'README.md');
});
