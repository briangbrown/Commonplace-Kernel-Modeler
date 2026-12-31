// Start-up and the sample building.
import { expect, test } from './app.mjs';

test('the sample building opens whole', async ({ app }) => {
    await app.open('?sample');
    const m = await app.model(),
        posts = m.groups.filter((g) => g.name === 'Post');
    expect(m, 'sample walls are one closed solid with no problems').toMatchObject({ solids: 1, open: 0 });
    expect(
        [posts.length, new Set(posts.map((p) => p.definition)).size],
        'porch has four posts sharing one definition',
    ).toEqual([4, 1]);
    expect(
        m.groups.map((g) => [g.name, g.solids, g.open]),
        'every group definition validates',
    ).toEqual(
        ['Roof', 'Floor', 'Porch deck', 'Post', 'Post', 'Post', 'Post', 'Porch roof'].map((name) => [name, 1, 0]),
    );
});
