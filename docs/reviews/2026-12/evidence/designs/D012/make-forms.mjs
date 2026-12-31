// D012 probe, step 1: write the saved form of one definition at 402 and at 2,400 faces, as D011's archive entry holds it.
// Run: node make-forms.mjs
import fs from 'node:fs';
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel({ writer: 'probe' });
async function boxes(n) {
    const m = new K.Model({ history: new K.MeshHistory({ maxStackSize: 48 }) });
    for (let i = 0; i < n; i++) {
        const x = (i % 20) * 2, y = Math.floor(i / 20) * 2;
        const r = await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: [[x, y, 0], [x + 1, y, 0], [x + 1, y + 1, 0], [x, y + 1, 0]] }, height: 1 + (i % 7) * 0.1 });
        if (!r.ok) throw new Error(JSON.stringify(r.error));
    }
    return m;
}
for (const [n, name] of [[67, 'def402'], [400, 'def2400']]) {
    const s = K.saveModel(await boxes(n));
    const entry = { kernelFormat: s.formatVersion, mesh: s.mesh, faces: {}, edges: {} };
    fs.writeFileSync(new URL(`./site/${name}.json`, import.meta.url), JSON.stringify(entry));
    console.log(name, Object.keys(s.mesh.faces).length ?? s.mesh.faces.length, 'faces', fs.statSync(new URL(`./site/${name}.json`, import.meta.url)).size, 'bytes');
}
