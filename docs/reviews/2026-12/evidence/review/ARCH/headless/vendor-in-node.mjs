// Does the committed vendor.js bundle load in plain Node (no DOM)?
const t0 = performance.now();
const V = await import(process.env.PLUMBLINE + '/vendor.js');
console.log('vendor.js imported in Node in', (performance.now() - t0).toFixed(0), 'ms; exports:', Object.keys(V).join(', '));
await V.K.loadKernel();
const m = new V.K.Model();
const r = await V.K.draw.cuboid(m, { base: { kind: 'rectangle', corners: [[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0]] }, height: 2.5 });
console.log('cuboid ok:', r.ok, 'volume', V.K.query(m).massProperties().volume, 'typeof document', typeof document);
console.log('KMatrix4 export present:', typeof V.KMatrix4, '| K exports', Object.keys(V.K).length, '| THREE exports', Object.keys(V.THREE).length);
