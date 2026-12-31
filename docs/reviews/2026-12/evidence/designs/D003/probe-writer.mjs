// What does loadKernel({ writer }) change? Ids with a named writer, and what a bad writer does.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
const arg = process.argv[2];
try {
  await K.loadKernel(arg === 'none' ? undefined : { writer: arg });
  const m = new K.Model();
  const r = await K.draw.rectangle(m, { corners: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]] });
  console.log(`writer ${arg}: ok=${r.ok} face id ${r.created.faces[0]} vertex id ${r.created.vertices[0]} model id ${m.id}`);
} catch (e) { console.log(`writer ${arg}: threw ${e.constructor.name}: ${String(e.message).slice(0, 160)}`); }
