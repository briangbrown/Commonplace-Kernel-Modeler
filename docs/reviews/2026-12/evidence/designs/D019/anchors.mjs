// Do corners, edge places, arc centers and faces keep their ids and give the right length after an edit?
// Run: node anchors.mjs     Lengths in meters.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel({ writer: 'annoprobe001' });
const must = (r, w) => { if (!r?.ok) throw new Error(`${w}: ${r?.error?.code} ${r?.error?.message}`); return r; };
const q = (m) => K.query(m), P = (p) => Array.isArray(p) ? p : [p.x, p.y, p.z], D = (a, b) => Math.hypot(...P(a).map((v, i) => v - P(b)[i]));
const vAt = (m, x, y, z) => q(m).vertexIds().find((id) => D(q(m).position(id), { x, y, z }) < 1e-9);
const eAt = (m, x, y, z) => q(m).edgeIds().find((id) => D(q(m).edgePointAt(id, 0.5), { x, y, z }) < 1e-9);
const fAt = (m, n0, c0) => { const n = P(n0), c = P(c0); return q(m).faceIds().find((id) => { const f = q(m).face(id); if (!f.normal) return false; const pr = q(m).projectToFace(id, c); return D(f.normal, n) < 1e-6 && pr && pr.distance < 1e-9 && q(m).classifyPointOnFace(id, c) === "inside"; }); };
async function box(m, x0, y0, w, d, h, z = 0) {
  const r = must(await K.draw.rectangle(m, { corners: [[x0, y0, z], [x0 + w, y0, z], [x0 + w, y0 + d, z], [x0, y0 + d, z]] }), 'rect');
  must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: h }), 'push'); }
const len = (m, a, b) => { const p = q(m).position(a), r = q(m).position(b); return p && r ? +D(p, r).toFixed(9) : 'an id is gone'; };
const X = { x: 1, y: 0, z: 0 }, Z = { x: 0, y: 0, z: 1 }, YN = { x: 0, y: -1, z: 0 };
const out = [];
const row = (c, want, got) => out.push({ case: c, want, got, ok: JSON.stringify(want) === JSON.stringify(got) });
{ const m = new K.Model(); await box(m, 0, 0, 4, 3, 2);
  const a = vAt(m, 0, 0, 0), b = vAt(m, 4, 0, 0), front = eAt(m, 2, 0, 0), top = fAt(m, Z, { x: 1, y: 1, z: 2 });
  row('corner to corner as drawn', 4, len(m, a, b));
  must(await K.offset(m, { mode: 'push', faceIds: [fAt(m, X, { x: 4, y: 1, z: 1 })], distance: 1 }), 'push end');
  row('end wall pushed 1', 5, len(m, a, b));
  row('middle of the lengthened edge at t = 0.5', [2.5, 0, 0], P(q(m).edgePointAt(front, 0.5)).map((v) => +v.toFixed(9)));
  K.undo(m); row('undo', 4, len(m, a, b));
  K.redo(m); row('redo', 5, len(m, a, b));
  must(await K.offset(m, { mode: 'push', faceIds: [top], distance: 1 }), 'push top');
  row('point (1,1,2) on the top face, dropped on the pushed face', [1, 1, 3], q(m).face(top) ? P(q(m).projectToFace(top, [1, 1, 2]).point).map((v) => +v.toFixed(9)) : 'face id gone');
  const w = must(await K.draw.rectangle(m, { corners: [[1, 0, 1], [2, 0, 1], [2, 0, 2], [1, 0, 2]] }), 'win');
  const wf = fAt(m, YN, { x: 1.5, y: 0, z: 1.5 });
  const wa = vAt(m, 1, 0, 1);
  must(await K.offset(m, { mode: 'push', faceIds: [wf], distance: -3 }), 'cut');
  row('window cut through: wall corners', 5, len(m, a, b));
  row('window cut through: wall corner to window corner', +Math.hypot(1, 1).toFixed(9), len(m, a, wa));
  row('closed after the cut', true, q(m).bodies().every((x) => x.closed));
  const r = must(await K.draw.line(m, { points: [[2.5, 0, 0], [2.5, 0, 3]] }).catch((e) => ({ ok: false, error: e })), 'line');
  const e = q(m).edge(front);
  row('edge divided at its middle: old id still names', 'something', e ? `an edge of length ${q(m).edgeLength(front).toFixed(3)}` : 'nothing');
  out.at(-1).became = Object.entries(r.became ?? {}).flatMap(([k, l]) => Array.isArray(l) ? l.filter((x) => JSON.stringify(x).includes(front)).map((x) => `${k}: ${JSON.stringify(x)}`) : []);
  out.at(-1).at = q(m).edge(front) ? [0, 1].map((t) => P(q(m).edgePointAt(front, t))) : null; out.at(-1).keys = Object.keys(r.created ?? {}).concat(Object.keys(r.became ?? {}).map((k) => "became." + k)); out.at(-1).halves = q(m).edgeIds().filter((id) => [[1.25, 0, 0], [3.75, 0, 0]].some((c) => D(q(m).edgePointAt(id, 0.5), c) < 1e-9));
  row('corners after the divide', 5, len(m, a, b));
}
{ const m = new K.Model(); await box(m, 0, 0, 4, 3, 2); const o = new K.Model(); await box(o, 3, -1, 2, 2, 3);
  const a = vAt(m, 0, 0, 0), b = vAt(m, 4, 0, 0), c = vAt(m, 4, 3, 0);
  must(await K.unite(m, { other: o }), 'unite');
  row('union swallows one corner', 'an id is gone', len(m, a, b)); row('union: the corner outside it', 5, len(m, a, c)); }
{ const m = new K.Model(); await box(m, 0, 0, 4, 3, 2); const a = vAt(m, 0, 0, 0), b = vAt(m, 4, 0, 0);
  must(await K.transformEntities(m, { entityIds: [fAt(m, X, { x: 4, y: 1, z: 1 })], matrix: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, .5, 0, 0, 1] } }), 'move face');
  row('end face moved 0.5', 4.5, len(m, a, b));
  must(await K.transformEntities(m, { entityIds: [b], matrix: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, .5, 0, 0, 1] } }).catch((e) => ({ ok: false, error: { code: 'threw', message: e.message } })), 'move corner').ok;
  row('one corner moved 0.5', 5, len(m, a, b)); }
{ const m = new K.Model(); const r = must(await K.draw.circle(m, { center: [0, 0, 0], radius: 1, normal: [0, 0, 1] }).catch((e) => ({ ok: false, error: { message: e.message } })), 'circle');
  const rim = q(m).edgeIds()[0];
  must(await K.offset(m, { mode: 'push', faceIds: [r.created.faces[0]], distance: 2 }), 'push disc');
  const arcs = q(m).edgeIds().map((id) => [id, q(m).edgeCurve(id)]).filter(([, c]) => c?.kind === 'arc');
  row('disc pushed: arcs found', 2, arcs.length);
  row('drawn rim keeps its id, radius', 1, q(m).edge(rim) ? +q(m).edgeCurve(rim).radius.toFixed(9) : 'gone');
  const wall = q(m).faceIds().find((f) => !q(m).face(f).flat);
  must(await K.offset(m, { mode: 'push', faceIds: [wall], distance: 0.5 }), 'grow');
  row('round wall pushed 0.5: rim id, radius', 1.5, q(m).edge(rim) ? +q(m).edgeCurve(rim)?.radius?.toFixed(9) : 'gone');
  row('its center', [0, 0, 0], q(m).edge(rim) ? P(q(m).edgeCurve(rim).center).map((v) => Math.abs(+v.toFixed(9))) : 'gone'); }
console.log(JSON.stringify(out, null, 1).replace(/\n {2,}/g, ' '));
