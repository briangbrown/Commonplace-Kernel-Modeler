// Writer ana, then bob, then ana again in one process: what does the next draw do to a model that holds ana's ids?
import { K, rect } from './k.mjs';
const state = (m) => { const q = K.query(m); const b = q.bounds(); return { faces: q.faceIds().length, edges: q.edgeIds().length, vertices: q.vertexIds().length, maxX: b ? +(b.max[0] / 0.3048).toFixed(3) : null, ids: q.faceIds().join(',') }; };
const draw = async (m, x) => {
  const r = await K.draw.rectangle(m, { corners: rect(x, 0, x + 1, 1) });
  return { ok: r.ok, code: r.error?.code, notices: r.notices?.map((n) => n.code), created: r.ok ? [r.created.faces.length, r.created.halfEdges.length, r.created.vertices.length] : null, became: r.ok ? r.became.faces.map((f) => f.kind + ':' + f.face) : null };
};
const a = new K.Model();
await K.loadKernel({ writer: 'ana' });
console.log('ana: draw at 0   ', JSON.stringify(await draw(a, 0)), JSON.stringify(state(a)));
await K.loadKernel({ writer: 'bob' });
console.log('bob: draw at 2   ', JSON.stringify(await draw(a, 2)), JSON.stringify(state(a)));
await K.loadKernel({ writer: 'ana' });
console.log('ana again: at 4  ', JSON.stringify(await draw(a, 4)), JSON.stringify(state(a)));
console.log('ana again: at 6  ', JSON.stringify(await draw(a, 6)), JSON.stringify(state(a)));
console.log('validate', JSON.stringify(K.validate(a)));
const saved = K.saveModel(a);
const back = K.loadModel(saved, { tolerances: 'keep' });
console.log('save and load', back.ok === false ? JSON.stringify(back.error ?? back) : JSON.stringify(state(back.value ?? back.model ?? back)));
