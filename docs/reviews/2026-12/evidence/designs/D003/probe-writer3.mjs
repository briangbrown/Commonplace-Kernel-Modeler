// A writer named a second time in one process: what does the next draw do to a model that already holds that writer's ids?
import { K, rect } from './k.mjs';
const state = (m) => { const q = K.query(m); const b = q.bounds(); return { faces: q.faceIds().length, vertices: q.vertexIds().length, bounds: b ? JSON.stringify(b).slice(0, 120) : null }; };
const draw = async (m, x) => {
  const r = await K.draw.rectangle(m, { corners: rect(x, 0, x + 1, 1) });
  return { ok: r.ok, code: r.error?.code, notices: r.notices?.map((n) => n.code), created: r.ok ? [r.created.faces.length, r.created.vertices.length] : null, removed: r.ok ? [r.removed.faces.length, r.removed.vertices.length] : null, became: r.ok ? r.became.faces.map((f) => f.kind + ':' + f.face) : null };
};
const a = new K.Model();
await K.loadKernel({ writer: 'ana' });
console.log('draw 1', JSON.stringify(await draw(a, 0)), JSON.stringify(state(a)));
await K.loadKernel({ writer: 'ana' });
console.log('same writer named again');
console.log('draw 2', JSON.stringify(await draw(a, 4)), JSON.stringify(state(a)));
console.log('draw 3', JSON.stringify(await draw(a, 8)), JSON.stringify(state(a)));
console.log('undo', K.undo(a), JSON.stringify(state(a)));
console.log('validate', JSON.stringify(K.validate(a)));
const fresh = new K.Model();
console.log('draw in a new model', JSON.stringify(await draw(fresh, 0)), JSON.stringify(state(fresh)), K.query(fresh).faceIds());
