// Render the kernel's view drawings (written by edge-cases.mjs) to PNG so they can be looked at.
// Run: node render-svg.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(process.env.PLUMBLINE + '/')('playwright');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1260, height: 891 } });
for (const name of ['sample-front-elevation', 'sample-iso']) {
    const svg = fs.readFileSync(`${HERE}/out/${name}.svg`, 'utf8');
    await page.setContent(`<body style="margin:0;background:#fff">${svg.replace('<svg ', '<svg style="width:1260px;height:891px" ')}</body>`);
    await page.screenshot({ path: `${HERE}/out/${name}.png` });
}
await browser.close();
console.log('ok');
