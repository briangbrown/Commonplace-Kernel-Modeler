// unset NODE_OPTIONS; node hanging.mjs -- the one case where the kernel's own undo is known to differ: what it does to a chain of stored differences.
import * as L from './lib.mjs';
const { draw, loadKernel, Model, offset, query, saveModel, undo, validate } = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await loadKernel(); const model = new Model(), front = async (x0, z0, x1, z1) => (await draw.rectangle(model, { corners: [[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]] })).created.faces.at(-1), push = (f, d) => offset(model, { mode: 'push', faceIds: [f], distance: d });
const q = query(model), states = [], keep = () => states.push(saveModel(model).mesh);
const wall = await front(0, 0, 8, 4); await push(wall, -q.face(wall).normal[1]); const hole = await front(2, 1, 6, 3); keep(); await push(hole, -1); keep(); await front(4, 2, 7, 3); keep(); const before = states.at(-1);
await front(20, 0, 21, 1); keep(); const d = L.unpackDiffs(L.inflate(L.deflate(L.packDiffs([L.diff(before, states.at(-1))], 'both'))), 1)[0], older = L.diff(states.at(-3), before);
console.log('stored difference gives the records before:', L.same(L.apply(states.at(-1), d, true), before)); undo(model); const k = saveModel(model).mesh; console.log('the kernel’s undo gives them:', L.same(k, before) || `no, ${L.where(before, k).slice(0, 120)}`);
const x = L.diff(before, k); if (x) console.log('records that differ', Object.fromEntries(Object.entries(x).map(([n, t]) => [n, t.value ? 1 : t.changed.length + t.added.length + t.removed.length])), 'problems', validate(model).problems.length);
try { L.apply(k, older, true); console.log('the next older difference on the kernel’s result: accepted, equal', L.same(L.apply(k, older, true), states.at(-3))); } catch (e) { console.log('the next older difference on the kernel’s result: refused,', e.message); }
