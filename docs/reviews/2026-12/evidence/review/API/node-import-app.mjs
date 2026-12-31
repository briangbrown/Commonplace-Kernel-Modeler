// Can the application module be loaded without a browser?   node node-import-app.mjs
const t0 = performance.now();
try {
    const v = await import(process.env.PLUMBLINE + '/vendor.js');
    console.log('vendor.js imports in Node:', Object.keys(v).join(', '), `(${(performance.now() - t0).toFixed(0)} ms)`);
    const m = new v.THREE.Matrix4().makeTranslation(1, 2, 3);
    console.log('THREE.Matrix4 works without a DOM:', m.elements.slice(12, 15).join(','));
} catch (e) { console.log('vendor.js failed:', e.message); }
try {
    await import(process.env.PLUMBLINE + '/app.js');
    console.log('app.js imported');
} catch (e) {
    console.log('app.js failed:', e.constructor.name, '-', e.message);
    console.log(String(e.stack).split('\n').slice(0, 4).join('\n'));
}
