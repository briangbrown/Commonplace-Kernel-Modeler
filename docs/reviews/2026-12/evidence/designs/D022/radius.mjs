// Can the radius of a drawn circle be changed with a public verb? Three places a circle is met.
const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js');
await K.loadKernel();
const mass = (m) => m.query.massProperties?.() ?? null;
const q = (m) => m.query ?? K.query(m);
const scale = (c, s, z = 1) => ({ elements: [s, 0, 0, 0, 0, s, 0, 0, 0, 0, z, 0, c[0] * (1 - s), c[1] * (1 - s), 0, 1] });
const report = (name, m, r, want) => {
  const Q = q(m); const arcs = Q.edgeIds().map((e) => Q.edgeCurve(e)).filter((c) => c?.kind === 'arc').map((c) => +c.radius.toFixed(4));
  const mp = Q.massProperties(); console.log(name, '|', r.ok === false ? `refused ${r.error?.code}: ${r.error?.message}` : 'accepted', '| radii', [...new Set(arcs)].join(','), '| area', mp?.area?.toFixed(4), 'volume', mp?.volume?.toFixed(4), 'want', want, '| problems', K.validate?.(m)?.length ?? K.validate?.(m)?.problems?.length);
};
const wallOf = (Q) => Q.faceIds().find((f) => !Q.face(f).flat);
{ // a disc
  const m = new K.Model(); await K.draw.circle(m, { center: [3, 1, 0], radius: 1, normal: [0, 0, 1] }); const Q = q(m);
  report('disc, scale its face 1.5 in plane', m, await K.transformEntities(m, { entityIds: Q.faceIds(), matrix: scale([3, 1], 1.5) }, { bend: 'fold' }), (Math.PI * 2.25).toFixed(4));
}
{ // a disc drawn on a wall's face
  const m = new K.Model(); const r = await K.draw.rectangle(m, { corners: [[0, 0, 0], [6, 0, 0], [6, 4, 0], [0, 4, 0]] }); const host = r.created.faces[0];
  const c = await K.draw.circle(m, { center: [3, 2, 0], radius: 1, normal: [0, 0, 1], hostFaceId: host }); 
  report('disc on a face, scale it 1.5', m, await K.transformEntities(m, { entityIds: [c.created.faces.find((f) => f !== host) ?? c.created.faces[0]], matrix: scale([3, 2], 1.5) }, { bend: 'fold' }), 'radius 1.5');
}
const cyl = async () => { const m = new K.Model(); const r = await K.draw.circle(m, { center: [3, 1, 0], radius: 1, normal: [0, 0, 1] }); const p = await K.offset(m, { mode: 'push', faceIds: r.created.faces, distance: 2 }); if (p.ok === false) console.log(p.error); return m; };
{ const m = await cyl(); report('cylinder', m, {}, (2 * Math.PI).toFixed(4)); const Q = q(m);
  report('cylinder, push its wall 0.5', m, await K.offset(m, { mode: 'push', faceIds: [wallOf(Q)], distance: 0.5 }), (2 * Math.PI * 2.25).toFixed(4)); }
{ const m = await cyl(); const Q = q(m); report('cylinder, scale all faces 1.5 in plan', m, await K.transformEntities(m, { entityIds: Q.faceIds(), matrix: scale([3, 1], 1.5) }, { bend: 'fold' }), (2 * Math.PI * 2.25).toFixed(4)); }
{ const m = await cyl(); const Q = q(m); const rim = Q.edgeIds().find((e) => Q.edgeCurve(e)?.kind === 'arc'); report('cylinder, scale one rim 1.5', m, await K.transformEntities(m, { entityIds: [rim], matrix: scale([3, 1], 1.5) }, { bend: 'fold' }), 'a cone, not a radius change'); }
{ // a round hole through a slab
  const m = new K.Model(); const r = await K.draw.rectangle(m, { corners: [[0, 0, 0], [6, 0, 0], [6, 4, 0], [0, 4, 0]] }); await K.offset(m, { mode: 'push', faceIds: r.created.faces, distance: 1 });
  const Q = q(m); const top = Q.faceIds().find((f) => { const F = Q.face(f); return F.flat && Q.massProperties({ faceIds: [f] })?.area > 23 && F.outline.every((v) => (Q.position?.(v) ?? Q.vertex(v)?.position ?? Q.vertex(v))[2] > 0.5); });
  const c = await K.draw.circle(m, { center: [3, 2, 1], radius: 1, normal: [0, 0, 1], hostFaceId: top }); const d = c.created.faces.find((f) => Q.massProperties({ faceIds: [f] })?.area < 4);
  const p = await K.offset(m, { mode: 'push', faceIds: [d], distance: -1 }); report('hole through a slab', m, p, (24 - Math.PI).toFixed(4));
  report('hole, push its wall by -0.5 (wider)', m, await K.offset(m, { mode: 'push', faceIds: [wallOf(q(m))], distance: -0.5 }), (24 - Math.PI * 2.25).toFixed(4));
}
