// Edge lineage arrives per half-edge. Can the adapter report it per edge (canonical id), including for removed edges?
import { K, P, rect, FT } from './k.mjs';
await K.loadKernel();
const m = new K.Model(), q = K.query(m);
let r = await K.draw.rectangle(m, { corners: rect(0, 0, 10, 10) });
const canon0 = new Set(q.edgeIds());
console.log('rectangle: created halfEdges', r.created.halfEdges.length, '| edges', q.edgeIds().length, '| each created half maps to an edge:', r.created.halfEdges.every((h) => canon0.has(q.edgeIdOf(h))), '| halves that are canonical ids:', r.created.halfEdges.filter((h) => canon0.has(h)).length);
// a line from the middle of one side to the middle of the opposite side: two edges split, the face split
r = await K.draw.line(m, { points: [P(5, 0, 0), P(5, 10, 0)] });
const canon1 = new Set(q.edgeIds());
console.log('divide: created', JSON.stringify({ v: r.created.vertices.length, h: r.created.halfEdges.length, f: r.created.faces.length }), 'removed', JSON.stringify({ v: r.removed.vertices.length, h: r.removed.halfEdges.length, f: r.removed.faces.length }));
console.log('divide: became.halfEdges', JSON.stringify(r.became.halfEdges.map((b) => ({ kind: b.kind, now: canon1.has(b.halfEdge) ? 'canonical' : (q.edgeIdOf(b.halfEdge) ? 'other half' : 'gone'), from: b.from.map((f) => canon0.has(f) ? 'canonical-before' : 'other-half-before') }))));
console.log('divide: became.faces', JSON.stringify(r.became.faces.map((b) => ({ kind: b.kind, from: b.from.length }))), '| became.bodies', r.became.bodies.length);
// erase the dividing edge: an edge removed
const div = q.edgeIds().find((e) => q.edge(e).faceIds.length === 2);
r = await K.erase(m, { entityIds: [div] });
console.log('erase divider: removed halfEdges', r.removed.halfEdges.length, '| of them canonical before:', r.removed.halfEdges.filter((h) => canon1.has(h)).length, '| became.halfEdges', JSON.stringify(r.became.halfEdges.map((b) => ({ kind: b.kind, from: b.from.length }))), '| became.faces', JSON.stringify(r.became.faces.map((b) => ({ kind: b.kind, from: b.from.length }))));
console.log('edges now', q.edgeIds().length, 'vertices', q.vertexIds().length);
