import * as K from '@commonplace-technologies/kernel';
import { readStep } from '@commonplace-technologies/kernel-step';
import { readStl } from '@commonplace-technologies/kernel-stl';
import { readDxf } from '@commonplace-technologies/kernel-dxf';
import { readIfc } from '@commonplace-technologies/kernel-ifc';
await K.loadKernel();
const vol = (m) => { const q = K.query(m); return q.counts().faceCount ? +q.massProperties().volume.toFixed(9) : 0; };
export const jobs = {
  step: async (b) => { const r = await readStep(b); return r.ok ? { bodies: r.bodies.length, placements: r.placements.length, names: r.placements.slice(0, 3).map((p) => p.name), keys: Object.keys(r.bodies[0]), pkeys: Object.keys(r.placements[0]), volumes: r.bodies.map((x) => vol(x.model ?? x.mesh)), ledger: r.ledger.map((l) => l.effect + ' ' + l.subject).slice(0, 6), savedBytes: r.bodies.reduce((n, x) => n + JSON.stringify(K.saveModel(x.model ?? x.mesh)).length, 0) } : r.error; },
  stl: async (b) => { const r = await readStl(b, { fit: false }); return r.ok ? { bodies: r.bodies.length, volumes: r.bodies.map((x) => vol(x.model ?? x.mesh)) } : r.error; },
  dxf: async (b) => { const r = await readDxf(b); return r.ok ? { entities: r.drawing.entities.length, layers: r.drawing.layers.length, units: r.drawing.units } : r.error; },
  ifc: async (b) => { const r = await readIfc(b); return r.ok ? { elements: r.elements.map((e) => e.ifcClass), volumes: r.elements.flatMap((e) => e.bodies.map((x) => vol(x.model))) } : r.error; },
};
if (typeof postMessage === 'function' && typeof process === 'undefined') {
  onmessage = async (e) => { const t = performance.now(); try { const out = await jobs[e.data.kind](e.data.bytes); postMessage({ kind: e.data.kind, ms: Math.round(performance.now() - t), out }); } catch (err) { postMessage({ kind: e.data.kind, error: String(err).slice(0, 400) }); } };
  postMessage('ready');
}
