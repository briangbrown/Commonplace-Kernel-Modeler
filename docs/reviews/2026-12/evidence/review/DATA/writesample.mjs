// Write the sample building's file (as the app would) to sample-doc.json in this scratch folder.
import fs from 'node:fs';
import { sampleBuilding, serializeLikeApp } from './shapes.mjs';
const text = JSON.stringify(serializeLikeApp(await sampleBuilding()));
fs.writeFileSync(new URL('./sample-doc.json', import.meta.url), text);
console.log('wrote', text.length, 'chars; id tag', text.match(/z[0-9a-z]{7}_/)[0]);
