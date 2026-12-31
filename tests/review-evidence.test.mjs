// What is filed with the December 2026 review is frozen.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import test from 'node:test';

test('the founding brief is the owner\'s first message, byte for byte', () => {
    const brief = fs.readFileSync(new URL('../docs/reviews/2026-12/founding-brief.md', import.meta.url));
    assert.equal(brief.length, 9987);
    assert.equal(crypto.createHash('sha256').update(brief).digest('hex'), '566280674f9e66c213e69e359a574d86df5fa5f212053a5bce26971bc2ab8d67');
});
