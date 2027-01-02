// Where the ground's edge is on the picture, for an eye at several heights that looks straight ahead.
// Run: node ground-horizon.mjs <dist of a built copy>. The true horizon is the middle row.
import { open } from './ground-site.mjs';

/** The rows of a picture where the color jumps, in a column without model or axes. */
async function jumps(src) {
    const image = new Image();
    image.src = `data:image/png;base64,${src}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    const g = canvas.getContext('2d');
    g.drawImage(image, 0, 0);
    const d = g.getImageData(Math.round(image.width * 0.8), 0, 1, image.height).data,
        rows = [];
    for (let y = 60; y < image.height - 1; y++)
        if ([0, 1, 2].reduce((sum, k) => sum + Math.abs(d[4 * y + k] - d[4 * y + 4 + k]), 0) > 8) rows.push(y + 1);
    return { rows, height: image.height };
}

const site = await open(process.argv[2]);
await site.plain.bringToFront();
for (const height of [-2, 1.7, 30, 300, 3000]) {
    const picture = await site.picture([-60, -60, height], -2, 0);
    const { rows, height: tall } = await site.plain.evaluate(jumps, picture.toString('base64'));
    console.log(`eye at ${height} m: the color jumps at row ${rows.join(', ') || 'none'} of ${tall}, middle ${tall / 2}`);
}
await site.close();
