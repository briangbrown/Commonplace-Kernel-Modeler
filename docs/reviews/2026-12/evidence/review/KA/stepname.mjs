// Does writeStep use a `name` on each placed model (the app passes one), and what do several bodies become? kernel-step 0.2.0, Node.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
const { writeStep } = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel-step/index.js');
await K.loadKernel();
const box = async (x) => { const m = new K.Model(); await K.draw.cuboid(m, { base: { kind: 'rectangle', corners: [[x, 0, 0], [x + 1, 0, 0], [x + 1, 1, 0], [x, 1, 0]] }, height: 1 }); return m; };
const a = await box(0), b = await box(0);
const r = writeStep([{ model: a, name: 'Kitchen-Wall-UNIQUE1' }, { model: b, name: 'Roof-UNIQUE2', matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 0, 0, 1] }], { name: 'plumbline-model' });
const t = r.text;
console.log('ok', r.ok, '| bytes', t.length, '| mentions UNIQUE1', t.includes('UNIQUE1'), '| UNIQUE2', t.includes('UNIQUE2'), '| mentions plumbline-model', t.includes('plumbline-model'));
const count = (re) => (t.match(re) || []).length;
console.log('MANIFOLD_SOLID_BREP', count(/MANIFOLD_SOLID_BREP/g), '| PRODUCT(', count(/=\s*PRODUCT\(/g), '| NEXT_ASSEMBLY_USAGE_OCCURRENCE', count(/NEXT_ASSEMBLY_USAGE_OCCURRENCE/g), '| ADVANCED_FACE', count(/ADVANCED_FACE/g));
console.log('units line:', (t.match(/SI_UNIT\([^)]*\)/g) || []).slice(0, 2).join(' '), '| schema:', (t.match(/FILE_SCHEMA\s*\(\(([^)]*)\)\)/) || [])[1]);
console.log('second box x range in the file (placed by matrix at x 5..6)?', /5\.0*E?\+?0*[,)]/.test(t) || t.includes('5.,') || t.includes('(5.'), '| ledger:', JSON.stringify(r.ledger).slice(0, 300));
